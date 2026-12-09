#!/usr/bin/env python3
"""Safely stage and audit user-supplied Bandle stem archives.

The archive is data only. This tool never executes archive contents. It rejects
unsafe paths, special files, encrypted entries, non-audio payloads and
case/Unicode collisions before writing a private working copy.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import unicodedata
import zipfile
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath

MAX_ENTRIES = 50_000
MAX_MEMBER_BYTES = 128 * 1024 * 1024
MAX_TOTAL_BYTES = 64 * 1024 * 1024 * 1024
COPY_CHUNK_BYTES = 1024 * 1024
DECODE_TIMEOUT_SECONDS = 3600
TIMELINE_TOLERANCE_SECONDS = 0.03
EXCERPT_SECONDS = 12

ROLES = ("drums", "bass", "guitar", "piano", "other", "vocals")
_ROLE_SUFFIXES = {
    "drums": re.compile(r"(?:^|[\s._-])drums?$", re.IGNORECASE),
    "bass": re.compile(r"(?:^|[\s._-])bass$", re.IGNORECASE),
    "guitar": re.compile(r"(?:^|[\s._-])guitars?$", re.IGNORECASE),
    "piano": re.compile(r"(?:^|[\s._-])piano$", re.IGNORECASE),
    "other": re.compile(r"(?:^|[\s._-])other$", re.IGNORECASE),
    "vocals": re.compile(r"(?:^|[\s._-])vocals?$", re.IGNORECASE),
}


class ArchiveRejected(ValueError):
    """The archive is unsafe or contains data outside the supported scope."""


def role_for_filename(filename: str) -> str | None:
    """Recognize one clear role suffix, accepting case and separator changes."""
    stem = Path(filename).stem
    matches = [role for role, pattern in _ROLE_SUFFIXES.items() if pattern.search(stem)]
    return matches[0] if len(matches) == 1 else None


def is_apple_metadata(name: str) -> bool:
    parts = name.rstrip("/").split("/")
    return (
        parts[0] == "__MACOSX"
        or any(part.startswith("._") for part in parts)
        or any(part == ".DS_Store" for part in parts)
    )


def _safe_parts(name: str, is_dir: bool) -> tuple[str, ...]:
    if not name or "\\" in name or "\x00" in name or name.startswith("/"):
        raise ArchiveRejected(f"Unsafe archive path: {name!r}")
    raw = name[:-1] if is_dir and name.endswith("/") else name
    parts = tuple(raw.split("/"))
    if not parts or any(part in ("", ".", "..") for part in parts):
        raise ArchiveRejected(f"Unsafe path component: {name!r}")
    for part in parts:
        if unicodedata.normalize("NFC", part) != part:
            raise ArchiveRejected(f"Non-normalized Unicode path: {name!r}")
        if part.endswith((".", " ")):
            raise ArchiveRejected(f"Unsafe trailing dot or space: {name!r}")
        if len(part.encode("utf-8")) > 240:
            raise ArchiveRejected(f"Path component is too long: {name!r}")
        if any(ord(char) < 32 or ord(char) == 127 for char in part):
            raise ArchiveRejected(f"Control character in path: {name!r}")
    return parts


def _audio_signature(sample: bytes) -> str | None:
    if sample.startswith((b"RIFF", b"RF64")):
        return "wav"
    if sample.startswith(b"OggS"):
        return "ogg"
    if sample.startswith(b"ID3") or (
        len(sample) > 1 and sample[0] == 0xFF and sample[1] & 0xE0 == 0xE0
    ):
        return "mp3"
    if len(sample) > 8 and sample[4:8] == b"ftyp":
        return "mp4"
    if sample.startswith(b"fLaC"):
        return "flac"
    return None


def validate_archive(archive: zipfile.ZipFile) -> dict:
    """Validate all paths/types before extraction and return a compact inventory."""
    infos = archive.infolist()
    if len(infos) > MAX_ENTRIES:
        raise ArchiveRejected(f"Archive has too many entries: {len(infos)}")

    seen_exact: set[str] = set()
    seen_filesystem: dict[str, str] = {}
    payload_files = []
    metadata_files = 0
    directories = 0
    total_size = 0
    signatures: Counter[str] = Counter()

    for info in infos:
        name = info.filename
        parts = _safe_parts(name, info.is_dir())
        if name in seen_exact:
            raise ArchiveRejected(f"Duplicate archive entry: {name!r}")
        seen_exact.add(name)

        filesystem_name = "/".join(parts).casefold()
        previous = seen_filesystem.get(filesystem_name)
        if previous is not None and previous != name:
            raise ArchiveRejected(
                f"Case/Unicode path collision between {previous!r} and {name!r}"
            )
        seen_filesystem[filesystem_name] = name

        mode = (info.external_attr >> 16) & 0xFFFF
        file_kind = stat.S_IFMT(mode)
        if stat.S_ISLNK(mode):
            raise ArchiveRejected(f"Symbolic link is not allowed: {name!r}")
        allowed_kinds = {0, stat.S_IFREG, stat.S_IFDIR}
        if file_kind not in allowed_kinds:
            raise ArchiveRejected(f"Special file is not allowed: {name!r}")
        if info.flag_bits & 0x1:
            raise ArchiveRejected(f"Encrypted archive entry is not allowed: {name!r}")

        if info.is_dir():
            directories += 1
            continue
        if file_kind == stat.S_IFDIR:
            raise ArchiveRejected(f"File/directory type mismatch: {name!r}")
        if info.file_size > MAX_MEMBER_BYTES:
            raise ArchiveRejected(f"Archive member exceeds size limit: {name!r}")
        total_size += info.file_size
        if total_size > MAX_TOTAL_BYTES:
            raise ArchiveRejected("Archive exceeds the 64 GiB extraction limit")

        if is_apple_metadata(name):
            metadata_files += 1
            continue

        if len(parts) != 3 or parts[0] != "Stems":
            raise ArchiveRejected(f"Unexpected archive layout: {name!r}")
        if not parts[1] or not parts[2]:
            raise ArchiveRejected(f"Missing song folder or filename: {name!r}")

        with archive.open(info) as stream:
            signature = _audio_signature(stream.read(32))
        if signature not in {"mp3", "wav", "ogg", "mp4"}:
            raise ArchiveRejected(f"Unexpected file type in {name!r}")
        signatures[signature] += 1
        payload_files.append(info)

    roots = {name.split("/", 1)[0] for name in seen_exact if name.rstrip("/")}
    unexpected_roots = roots - {"Stems", "__MACOSX"}
    if unexpected_roots:
        raise ArchiveRejected(f"Unexpected top-level paths: {sorted(unexpected_roots)!r}")

    return {
        "entries": len(infos),
        "directories": directories,
        "payloadFiles": len(payload_files),
        "metadataFilesSkipped": metadata_files,
        "payloadBytes": sum(info.file_size for info in payload_files),
        "signatureCounts": dict(sorted(signatures.items())),
        "payload": payload_files,
    }


def extract_private(archive_path: Path, destination: Path) -> dict:
    """Extract to a new private directory; ZIP CRC is checked while streaming."""
    archive_path = Path(archive_path)
    destination = Path(destination)
    if destination.exists():
        raise ArchiveRejected(f"Refusing to reuse existing staging path: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)

    created = False
    try:
        with zipfile.ZipFile(archive_path) as archive:
            inventory = validate_archive(archive)
            destination.mkdir(mode=0o700)
            created = True
            (destination / "Stems").mkdir(mode=0o700)
            for info in inventory["payload"]:
                relative = PurePosixPath(info.filename)
                target = destination.joinpath(*relative.parts)
                target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                with archive.open(info) as source, target.open("xb") as output:
                    shutil.copyfileobj(source, output, COPY_CHUNK_BYTES)
                os.chmod(target, 0o600)
        inventory.pop("payload")
        inventory["stagingDirectory"] = str(destination)
        return inventory
    except Exception:
        if created:
            shutil.rmtree(destination, ignore_errors=True)
        raise


def staged_folders(stems_root: Path) -> dict[str, list[Path]]:
    """Return direct regular files grouped by song folder."""
    result: dict[str, list[Path]] = {}
    for folder in sorted(Path(stems_root).iterdir(), key=lambda path: path.name.casefold()):
        if not folder.is_dir() or folder.is_symlink():
            raise ArchiveRejected(f"Unexpected entry under Stems: {folder.name!r}")
        files = []
        for path in folder.iterdir():
            if path.is_symlink() or not path.is_file():
                raise ArchiveRejected(f"Unexpected entry in {folder.name!r}: {path.name!r}")
            files.append(path)
        result[folder.name] = sorted(files, key=lambda path: path.name.casefold())
    return result


def folder_role_inventory(files: list[Path]) -> dict:
    roles: dict[str, list[str]] = defaultdict(list)
    non_roles = []
    ambiguous_roles = []
    for path in files:
        role = role_for_filename(path.name)
        if role:
            roles[role].append(path.name)
        elif _role_tokens(path.name):
            ambiguous_roles.append(path.name)
        else:
            non_roles.append(path.name)
    return {
        "roles": {role: roles.get(role, []) for role in ROLES},
        "trackFiles": non_roles,
        "ambiguousRoleFiles": ambiguous_roles,
        "missingRoles": [role for role in ROLES if not roles.get(role)],
        "duplicateRoles": [role for role in ROLES if len(roles.get(role, [])) > 1],
    }


def move_missing_parts(stems_root: Path, missing_parts_root: Path, folder_names: list[str]) -> None:
    """Move only named working-copy folders, refusing collisions and traversal."""
    stems_root = Path(stems_root)
    missing_parts_root = Path(missing_parts_root)
    missing_parts_root.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name in folder_names:
        if Path(name).name != name or name in ("", ".", ".."):
            raise ArchiveRejected(f"Unsafe song folder name: {name!r}")
        source = stems_root / name
        destination = missing_parts_root / name
        if source.is_symlink() or not source.is_dir():
            raise ArchiveRejected(f"Missing working-copy folder: {name!r}")
        if destination.exists():
            raise ArchiveRejected(f"Missing-parts destination already exists: {name!r}")
        source.rename(destination)


def _role_tokens(filename: str) -> list[str]:
    stem = Path(filename).stem.casefold()
    tokens = re.findall(r"[a-z]+|\d+", stem)
    aliases = {
        "drum": "drums",
        "drums": "drums",
        "bass": "bass",
        "guitar": "guitar",
        "guitars": "guitar",
        "piano": "piano",
        "other": "other",
        "vocal": "vocals",
        "vocals": "vocals",
    }
    candidates = set()
    if tokens and tokens[-1] in aliases:
        candidates.add(aliases[tokens[-1]])
    if len(tokens) > 1 and tokens[-2] in aliases and (
        tokens[-1].isdigit() or tokens[-1] in {"alt", "copy", "mix", "stem", "version"}
    ):
        candidates.add(aliases[tokens[-2]])
    return sorted(candidates)


def _supported_audio(path: Path, stream: dict) -> bool:
    """Accept requested codecs from the stream, including extensionless titles."""
    codec = stream.get("codec_name", "")
    if codec == "mp3":
        return True
    if codec == "opus":
        return True
    if codec.startswith("pcm_"):
        return True
    return False


def _probe_and_decode(path: Path) -> dict:
    """Probe metadata and decode the complete audio stream without modifying it."""
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name,sample_rate,channels,duration,start_time:format=duration,start_time,format_name:format_tags=title,artist,album,date,year,genre",
            "-of",
            "json",
            str(path),
        ],
        check=False,
        capture_output=True,
        text=True,
        timeout=120,
    )
    if probe.returncode:
        return {"readable": False, "error": probe.stderr.strip()[-1000:] or "ffprobe failed"}
    try:
        data = json.loads(probe.stdout)
        stream = data.get("streams", [])[0]
        duration = float(stream.get("duration") or data.get("format", {}).get("duration"))
        start_time = float(
            stream.get("start_time") or data.get("format", {}).get("start_time") or 0
        )
        sample_rate = int(stream["sample_rate"])
        channels = int(stream["channels"])
    except (ValueError, TypeError, KeyError, IndexError):
        return {"readable": False, "error": "missing audio stream timing metadata"}

    decoded = subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-hide_banner",
            "-v",
            "error",
            "-xerror",
            "-i",
            str(path),
            "-map",
            "0:a:0",
            "-f",
            "null",
            "-",
        ],
        check=False,
        capture_output=True,
        text=True,
        timeout=DECODE_TIMEOUT_SECONDS,
    )
    if decoded.returncode:
        return {
            "readable": False,
            "error": decoded.stderr.strip()[-1000:] or "ffmpeg decode failed",
            "codec": stream.get("codec_name"),
            "sampleRate": sample_rate,
            "channels": channels,
            "duration": duration,
            "startTime": start_time,
        }

    tags = {str(k).casefold(): str(v).strip() for k, v in data.get("format", {}).get("tags", {}).items()}
    return {
        "readable": True,
        "supported": _supported_audio(path, stream),
        "codec": stream.get("codec_name"),
        "sampleRate": sample_rate,
        "channels": channels,
        "duration": duration,
        "startTime": start_time,
        "format": data.get("format", {}).get("format_name", ""),
        "tags": tags,
    }


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(COPY_CHUNK_BYTES), b""):
            digest.update(block)
    return digest.hexdigest()


def _song_metadata(folder_name: str, probe: dict) -> tuple[str, str, int | None, list[str]]:
    tags = probe.get("tags", {})
    title = tags.get("title")
    artist = tags.get("artist")
    if not title or not artist:
        match = re.match(r"^(.*?)\s+-\s+(.+)$", folder_name)
        if match:
            title = title or match.group(1).strip()
            artist = artist or match.group(2).strip()
    title = title or folder_name
    artist = artist or "Unknown artist"
    year_value = tags.get("date") or tags.get("year")
    year_match = re.search(r"(?:19|20)\d{2}", year_value or "")
    year = int(year_match.group()) if year_match else None
    raw_genre = tags.get("genre", "")
    genres = sorted({part.strip() for part in re.split(r"[;,/|]", raw_genre) if part.strip()})
    return title, artist, year, genres


def _normalized(value: str) -> str:
    return "".join(char.casefold() for char in value if char.isalnum())


def audit_staging(
    staging: Path,
    report_path: Path,
    existing_manifest: Path | None = None,
    existing_metadata: Path | None = None,
    workers: int = 8,
) -> dict:
    """Decode every staged audio file, classify sets, and write private manifests."""
    staging = Path(staging)
    stems_root = staging / "Stems"
    folders = staged_folders(stems_root)
    file_paths = [path for files in folders.values() for path in files]
    probes: dict[Path, dict] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(_probe_and_decode, path): path for path in file_paths}
        for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
            path = futures[future]
            try:
                probes[path] = future.result()
            except Exception as error:  # include a failed file without losing the full audit
                probes[path] = {"readable": False, "error": str(error)[:1000]}
            if index % 250 == 0 or index == len(file_paths):
                print(f"Decoded {index}/{len(file_paths)} audio files", flush=True)

    folder_results = []
    raw_tracks = []
    excluded_from_bandle = []
    for folder_name, files in folders.items():
        roles: dict[str, list[Path]] = {role: [] for role in ROLES}
        role_errors: dict[str, list[dict]] = defaultdict(list)
        role_ambiguous = []
        track_files = []
        for path in files:
            role = role_for_filename(path.name)
            if role:
                roles[role].append(path)
            elif _role_tokens(path.name):
                role_ambiguous.append(path)
            else:
                track_files.append(path)

        for path in files:
            probe = probes[path]
            role = role_for_filename(path.name)
            if role and (not probe.get("readable") or not probe.get("supported")):
                role_errors[role].append({"file": path.name, "error": probe.get("error") or "unsupported audio codec or extension"})

        valid_tracks = []
        invalid_track_files = []
        for path in track_files:
            probe = probes[path]
            if probe.get("readable") and probe.get("supported"):
                title, artist, year, genres = _song_metadata(folder_name, probe)
                digest = _sha256(path)
                valid_tracks.append(
                    {
                        "id": "arc-" + digest[:24],
                        "name": title,
                        "artist": artist,
                        "file": path.relative_to(staging).as_posix(),
                        "duration": probe["duration"],
                        "bytes": path.stat().st_size,
                        "sha256": digest,
                        "codec": probe["codec"],
                        "contentType": "audio/mpeg" if probe["codec"] == "mp3" else "audio/ogg" if probe["codec"] == "opus" else "audio/wav",
                        "sampleRate": probe["sampleRate"],
                        "channels": probe["channels"],
                        "year": year,
                        "genres": genres,
                        "cleanVerified": False,
                        "hit": False,
                        "difficulty": 3,
                        "metadataSource": "embedded tags" if probe.get("tags") else "folder name; year and genre unknown",
                        "folder": folder_name,
                        "probe": probe,
                    }
                )
            else:
                invalid_track_files.append(
                    {"file": path.name, "error": probe.get("error") or "unsupported audio codec or extension"}
                )
        raw_tracks.extend(valid_tracks)

        missing_roles = [role for role in ROLES if not roles[role]]
        duplicate_roles = [role for role in ROLES if len(roles[role]) > 1]
        ambiguous_role_files = [
            {"file": path.name, "roleCandidates": _role_tokens(path.name)}
            for path in role_ambiguous
        ]
        invalid_roles = [role for role in ROLES if role_errors.get(role)]
        timeline_issues = []
        role_media = {}
        for role in ROLES:
            if len(roles[role]) != 1:
                continue
            path = roles[role][0]
            probe = probes[path]
            if not probe.get("readable") or not probe.get("supported"):
                continue
            role_media[role] = {"file": path.relative_to(staging).as_posix(), **{k: probe[k] for k in ("codec", "sampleRate", "channels", "duration", "startTime")}}

        if len(role_media) == len(ROLES):
            durations = [item["duration"] for item in role_media.values()]
            starts = [item["startTime"] for item in role_media.values()]
            sample_rates = {item["sampleRate"] for item in role_media.values()}
            channels = {item["channels"] for item in role_media.values()}
            if max(durations) - min(durations) > TIMELINE_TOLERANCE_SECONDS:
                timeline_issues.append("stem durations differ by more than 30 ms")
            if max(starts) - min(starts) > TIMELINE_TOLERANCE_SECONDS:
                timeline_issues.append("stem stream start times differ by more than 30 ms")
            if len(sample_rates) != 1:
                timeline_issues.append("stem sample rates differ")
            if len(channels) != 1:
                timeline_issues.append("stem channel counts differ")
            if min(durations) < EXCERPT_SECONDS:
                timeline_issues.append("one or more stems are shorter than the fixed 12-second excerpt")
        else:
            timeline_issues.append("not all six stems are readable with timing metadata")

        reasons = []
        if missing_roles:
            reasons.extend(f"missing {role}" for role in missing_roles)
        if duplicate_roles:
            reasons.extend(f"duplicate {role}" for role in duplicate_roles)
        if invalid_roles:
            reasons.extend(f"invalid {role}" for role in invalid_roles)
        if ambiguous_role_files:
            reasons.append("ambiguous role filenames")
        if len(valid_tracks) != 1:
            reasons.append("expected exactly one supported original track" if not valid_tracks else "multiple supported original tracks")
        if invalid_track_files:
            reasons.append("invalid original-track files")
        reasons.extend(timeline_issues)
        bandle_ready = not reasons

        chosen_track = valid_tracks[0] if len(valid_tracks) == 1 else None
        if chosen_track:
            chosen_track["folder"] = folder_name
            chosen_track["bandleReady"] = bandle_ready
        if bandle_ready:
            bandle_track = {k: v for k, v in chosen_track.items() if k not in {"probe", "folder", "bandleReady", "genres", "cleanVerified", "hit", "difficulty", "metadataSource", "bytes", "sha256", "codec", "contentType", "sampleRate", "channels", "year"}}
            bandle_track["roles"] = {
                role: role_media[role]["file"] for role in ROLES
            }
            bandle_track["timeline"] = {
                "durationSeconds": min(item["duration"] for item in role_media.values()),
                "startTimeSpreadSeconds": round(max(item["startTime"] for item in role_media.values()) - min(item["startTime"] for item in role_media.values()), 6),
                "durationSpreadSeconds": round(max(item["duration"] for item in role_media.values()) - min(item["duration"] for item in role_media.values()), 6),
                "sampleRate": next(iter({item["sampleRate"] for item in role_media.values()})),
                "channels": next(iter({item["channels"] for item in role_media.values()})),
                "toleranceSeconds": TIMELINE_TOLERANCE_SECONDS,
            }
            bandle_track["roles"] = {
                role: {
                    "file": role_media[role]["file"],
                    "codec": role_media[role]["codec"],
                    "sampleRate": role_media[role]["sampleRate"],
                    "channels": role_media[role]["channels"],
                    "duration": role_media[role]["duration"],
                    "startTime": role_media[role]["startTime"],
                }
                for role in ROLES
            }
            bandle_track["timeline"] = bandle_track.pop("timeline")
            folder_results.append({"folder": folder_name, "bandleReady": True, "track": chosen_track["id"], "reasons": [], "timeline": bandle_track["timeline"]})
            chosen_track["bandle"] = bandle_track
        else:
            folder_results.append({"folder": folder_name, "bandleReady": False, "reasons": reasons})
            excluded_from_bandle.append({
                "folder": folder_name,
                "missingRoles": missing_roles,
                "duplicateRoles": duplicate_roles,
                "invalidRoles": invalid_roles,
                "invalidRoleFiles": [item for role in ROLES for item in role_errors.get(role, [])],
                "ambiguousRoleFiles": ambiguous_role_files,
                "invalidTrackFiles": invalid_track_files,
                "validTrackFiles": [track["file"].split("/", 2)[-1] for track in valid_tracks],
                "reasons": reasons,
            })

    existing = []
    if existing_manifest and Path(existing_manifest).is_file():
        manifest = json.loads(Path(existing_manifest).read_text(encoding="utf-8"))
        metadata_by_id = {}
        if existing_metadata and Path(existing_metadata).is_file():
            metadata = json.loads(Path(existing_metadata).read_text(encoding="utf-8"))
            metadata_by_id = {item["id"]: item for item in metadata.get("tracks", [])}
        for track in manifest.get("tracks", []):
            existing.append({**track, **metadata_by_id.get(track["id"], {})})

    existing_hashes = {track.get("sha256"): track for track in existing if track.get("sha256")}
    existing_names = {
        (_normalized(track.get("name", "")), _normalized(track.get("artist", ""))): track
        for track in existing
        if track.get("name") and track.get("artist")
    }
    archive_seen_hashes = {}
    archive_seen_names = {}
    archive_tracks = []
    deduplicated = []
    for track in raw_tracks:
        if track["sha256"] in existing_hashes:
            deduplicated.append({"archiveId": track["id"], "name": track["name"], "artist": track["artist"], "duplicateOf": existing_hashes[track["sha256"]]["id"], "reason": "matching sha256; existing recording retained"})
            continue
        normalized_pair = (_normalized(track["name"]), _normalized(track["artist"]))
        if normalized_pair in existing_names:
            duplicate = existing_names[normalized_pair]
            deduplicated.append({"archiveId": track["id"], "name": track["name"], "artist": track["artist"], "duplicateOf": duplicate["id"], "reason": "matching title and artist; existing recording retained"})
            continue
        if track["sha256"] in archive_seen_hashes:
            deduplicated.append({"archiveId": track["id"], "name": track["name"], "artist": track["artist"], "duplicateOf": archive_seen_hashes[track["sha256"]]["id"], "reason": "duplicate archive sha256"})
            continue
        if normalized_pair in archive_seen_names:
            duplicate = archive_seen_names[normalized_pair]
            deduplicated.append({"archiveId": track["id"], "name": track["name"], "artist": track["artist"], "duplicateOf": duplicate["id"], "reason": "duplicate archive title and artist"})
            continue
        archive_seen_hashes[track["sha256"]] = track
        archive_seen_names[normalized_pair] = track
        archive_tracks.append(track)

    missing_folder_names = [item["folder"] for item in folder_results if not item["bandleReady"]]
    missing_parts = staging / "Missing parts"
    move_missing_parts(stems_root, missing_parts, missing_folder_names)
    path_lookup = {item["folder"]: item["bandleReady"] for item in folder_results}
    for track in raw_tracks:
        if not path_lookup[track["folder"]]:
            track["file"] = "Missing parts/" + track["file"].split("/", 2)[-1]
            if "bandle" in track:
                track["bandle"]["roles"] = {
                    role: {**entry, "file": "Missing parts/" + entry["file"].split("/", 2)[-1]}
                    for role, entry in track["bandle"]["roles"].items()
                }

    # Update every retained archive record with its final private staged path.
    clean_archive_tracks = [
        {key: value for key, value in track.items() if key not in {"probe", "folder", "bandleReady", "bandle"}}
        for track in archive_tracks
    ]
    bandle_tracks = []
    for track in raw_tracks:
        if "bandle" not in track:
            continue
        bandle = track["bandle"]
        if not path_lookup[track["folder"]]:
            continue
        bandle["roles"] = {
            role: {**entry, "file": entry["file"]}
            for role, entry in bandle["roles"].items()
        }
        bandle_tracks.append(bandle)

    (staging / "archive-manifest.json").write_text(
        json.dumps({"version": 1, "tracks": clean_archive_tracks}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (staging / "bandle-manifest.json").write_text(
        json.dumps({"version": 1, "excerptSeconds": EXCERPT_SECONDS, "roles": list(ROLES), "tracks": bandle_tracks}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (staging / "Missing parts").mkdir(mode=0o700, exist_ok=True)
    report = {
        "stagingDirectory": str(staging),
        "filesDecoded": len(file_paths),
        "decodableFiles": sum(bool(value.get("readable")) for value in probes.values()),
        "unsupportedFiles": [
            {"file": path.relative_to(staging).as_posix(), "codec": value.get("codec"), "error": value.get("error")}
            for path, value in probes.items()
            if not value.get("readable") or not value.get("supported")
        ],
        "folders": len(folder_results),
        "bandleReadyFolders": sum(item["bandleReady"] for item in folder_results),
        "missingPartsFolders": len(missing_folder_names),
        "validOriginalTracks": len(raw_tracks),
        "archiveTracksAfterDeduplication": len(clean_archive_tracks),
        "deduplicatedTracks": deduplicated,
        "fixedExcerptSeconds": EXCERPT_SECONDS,
        "timelineToleranceSeconds": TIMELINE_TOLERANCE_SECONDS,
        "missingParts": excluded_from_bandle,
        "folderResults": folder_results,
    }
    Path(report_path).parent.mkdir(parents=True, exist_ok=True)
    Path(report_path).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command")
    extract_parser = subparsers.add_parser("extract", help="validate and safely extract an archive")
    extract_parser.add_argument("archive", type=Path)
    extract_parser.add_argument("staging", type=Path)
    extract_parser.add_argument("--report", type=Path)
    audit_parser = subparsers.add_parser("audit", help="fully decode staged audio and build manifests")
    audit_parser.add_argument("staging", type=Path)
    audit_parser.add_argument("--report", type=Path, required=True)
    audit_parser.add_argument("--existing-manifest", type=Path)
    audit_parser.add_argument("--existing-metadata", type=Path)
    audit_parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    command = args.command or "extract"
    if command == "audit":
        result = audit_staging(
            args.staging,
            args.report,
            args.existing_manifest,
            args.existing_metadata,
            args.workers,
        )
    else:
        result = extract_private(args.archive, args.staging)
        if args.report:
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            result = {key: value for key, value in result.items() if key != "payload"}
    output = json.dumps(result, ensure_ascii=False, indent=2)
    print(output)


if __name__ == "__main__":
    main()
