import os
import io
import stat
import struct
import shutil
import tempfile
import unittest
import zipfile
import wave
from pathlib import Path

from audit_stems import (
    ArchiveRejected,
    ROLES,
    audit_staging,
    extract_private,
    folder_role_inventory,
    move_missing_parts,
    role_for_filename,
    _supported_audio,
    validate_archive,
)


def audio_bytes(kind="mp3"):
    return {
        "mp3": b"ID3\x04\x00\x00\x00\x00\x00\x00sample",
        "wav": b"RIFF\x00\x00\x00\x00WAVEfmt ",
        "ogg": b"OggS" + bytes(12),
        "mp4": bytes(4) + b"ftypM4A " + bytes(8),
        "bad": b"MZ\x00not audio",
    }[kind]


def complete_folder():
    return {
        "Stems/Example - Band/Example - Band.mp3": audio_bytes(),
        "Stems/Example - Band/Example_Band_drums.mp3": audio_bytes(),
        "Stems/Example - Band/Example_Band_bass.mp3": audio_bytes(),
        "Stems/Example - Band/Example_Band_guitar.mp3": audio_bytes(),
        "Stems/Example - Band/Example_Band_piano.mp3": audio_bytes(),
        "Stems/Example - Band/Example_Band_other.mp3": audio_bytes(),
        "Stems/Example - Band/Example_Band_vocals.mp3": audio_bytes(),
    }


def impulse_wav(seconds=12.25, sample_rate=8000, impulse_at=1.25):
    frame_count = int(seconds * sample_rate)
    values = [0] * frame_count
    values[int(impulse_at * sample_rate)] = 12000
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(sample_rate)
        audio.writeframes(struct.pack(f"<{frame_count}h", *values))
    return buffer.getvalue()


class ArchiveAuditTests(unittest.TestCase):
    def create_zip(self, path, files):
        with zipfile.ZipFile(path, "w") as archive:
            for name, data in files.items():
                archive.writestr(name, data)

    def test_role_suffix_accepts_clear_case_and_separator_variants(self):
        self.assertEqual(role_for_filename("Song_VOCALS.MP3"), "vocals")
        self.assertEqual(role_for_filename("Song bass.mp3"), "bass")
        self.assertEqual(role_for_filename("Song-DRUM.mp3"), "drums")
        self.assertEqual(role_for_filename("Song.guitar.wav"), "guitar")
        self.assertIsNone(role_for_filename("Song - The Band.mp3"))

    def test_missing_role_inventory_is_explicit(self):
        files = [Path(f"Song_{role}.mp3") for role in ("drums", "bass", "guitar", "piano", "other")]
        inventory = folder_role_inventory(files)
        self.assertEqual(inventory["missingRoles"], ["vocals"])
        self.assertEqual(inventory["duplicateRoles"], [])

    def test_duplicate_role_is_reported(self):
        files = [Path(f"Song_{role}.mp3") for role in ("drums", "drums", "bass", "guitar", "piano", "other", "vocals")]
        inventory = folder_role_inventory(files)
        self.assertEqual(inventory["duplicateRoles"], ["drums"])

    def test_safe_extract_preserves_only_audio_and_private_permissions(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive_path = root / "safe.zip"
            stage = root / "stage"
            files = complete_folder()
            files["__MACOSX/._Example"] = b"AppleDouble metadata"
            self.create_zip(archive_path, files)
            with zipfile.ZipFile(archive_path) as archive:
                summary = validate_archive(archive)
            self.assertEqual(summary["payloadFiles"], 7)
            self.assertEqual(summary["metadataFilesSkipped"], 1)
            extract_private(archive_path, stage)
            track = stage / "Stems/Example - Band/Example - Band.mp3"
            self.assertTrue(track.is_file())
            self.assertFalse((stage / "__MACOSX/._Example").exists())
            self.assertEqual(stat.S_IMODE(track.stat().st_mode), 0o600)
            with self.assertRaises(ArchiveRejected):
                extract_private(archive_path, stage)

    def test_rejects_path_traversal_before_writing(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            archive_path = root / "traversal.zip"
            self.create_zip(archive_path, {"Stems/../escape.mp3": audio_bytes()})
            with zipfile.ZipFile(archive_path) as archive:
                with self.assertRaises(ArchiveRejected):
                    validate_archive(archive)
            self.assertFalse((root / "stage").exists())

    def test_rejects_case_insensitive_path_collision(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive_path = Path(temporary) / "collision.zip"
            self.create_zip(
                archive_path,
                {
                    "Stems/Song/A.mp3": audio_bytes(),
                    "Stems/song/a.mp3": audio_bytes(),
                },
            )
            with zipfile.ZipFile(archive_path) as archive:
                with self.assertRaises(ArchiveRejected):
                    validate_archive(archive)

    def test_rejects_symlink(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive_path = Path(temporary) / "link.zip"
            info = zipfile.ZipInfo("Stems/Song/link.mp3")
            info.external_attr = (stat.S_IFLNK | 0o777) << 16
            with zipfile.ZipFile(archive_path, "w") as archive:
                archive.writestr(info, "../../private")
            with zipfile.ZipFile(archive_path) as archive:
                with self.assertRaises(ArchiveRejected):
                    validate_archive(archive)

    def test_rejects_non_audio_payload(self):
        with tempfile.TemporaryDirectory() as temporary:
            archive_path = Path(temporary) / "unexpected.zip"
            self.create_zip(archive_path, {"Stems/Song/readme.txt": audio_bytes("bad")})
            with zipfile.ZipFile(archive_path) as archive:
                with self.assertRaises(ArchiveRejected):
                    validate_archive(archive)

    def test_moves_incomplete_folder_only_inside_staging(self):
        with tempfile.TemporaryDirectory() as temporary:
            stage = Path(temporary)
            stems = stage / "Stems"
            missing = stage / "Missing parts"
            (stems / "Song").mkdir(parents=True)
            (stems / "Song/file.mp3").write_bytes(audio_bytes())
            move_missing_parts(stems, missing, ["Song"])
            self.assertFalse((stems / "Song").exists())
            self.assertTrue((missing / "Song/file.mp3").is_file())
            with self.assertRaises(ArchiveRejected):
                move_missing_parts(stems, missing, ["../escape"])

    @unittest.skipUnless(shutil.which("ffprobe") and shutil.which("ffmpeg"), "FFmpeg is required")
    def test_full_audit_builds_private_manifests_and_keeps_original_from_incomplete_folder(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            stage = root / "stage"
            stems_root = stage / "Stems"
            song = stems_root / "Song - Artist"
            incomplete = stems_root / "Incomplete - Artist"
            song.mkdir(parents=True)
            incomplete.mkdir(parents=True)
            sample = impulse_wav()
            (song / "Song - Artist.wav").write_bytes(sample)
            for role in ROLES:
                (song / f"Song_{role}.wav").write_bytes(sample)
            (incomplete / "Incomplete - Artist.wav").write_bytes(sample)
            for role in ROLES[:-1]:
                (incomplete / f"Incomplete_{role}.wav").write_bytes(sample)

            existing_manifest = root / "existing.json"
            existing_manifest.write_text(
                '{"tracks":[{"id":"existing-song","name":"Song","artist":"Artist","sha256":"old-hash"}]}',
                encoding="utf-8",
            )
            report = audit_staging(
                stage,
                root / "report.json",
                existing_manifest=existing_manifest,
                workers=2,
            )
            archive_manifest = __import__("json").loads(
                (stage / "archive-manifest.json").read_text(encoding="utf-8")
            )
            bandle_manifest = __import__("json").loads(
                (stage / "bandle-manifest.json").read_text(encoding="utf-8")
            )

            self.assertEqual(report["filesDecoded"], 13)
            self.assertEqual(report["bandleReadyFolders"], 1)
            self.assertEqual(report["missingPartsFolders"], 1)
            self.assertEqual(report["validOriginalTracks"], 2)
            self.assertEqual(report["archiveTracksAfterDeduplication"], 1)
            self.assertEqual(report["deduplicatedTracks"][0]["duplicateOf"], "existing-song")
            self.assertTrue((stage / "Missing parts/Incomplete - Artist").is_dir())
            self.assertTrue(
                (stage / "Missing parts/Incomplete - Artist/Incomplete - Artist.wav").is_file()
            )
            self.assertEqual(len(archive_manifest["tracks"]), 1)
            self.assertTrue(archive_manifest["tracks"][0]["file"].startswith("Missing parts/"), archive_manifest["tracks"][0]["file"])
            self.assertEqual(len(bandle_manifest["tracks"]), 1)
            track = bandle_manifest["tracks"][0]
            self.assertEqual(list(track["roles"]), list(ROLES))
            self.assertEqual(
                {role["sampleRate"] for role in track["roles"].values()}, {8000}
            )
            self.assertEqual(
                {role["duration"] for role in track["roles"].values()}, {12.25}
            )
            self.assertEqual(track["timeline"]["durationSpreadSeconds"], 0)

    def test_non_suffix_role_word_is_recorded_as_ambiguous(self):
        files = [Path("Song_vocals_alt.mp3"), Path("Song_DRUMS.mp3")]
        inventory = folder_role_inventory(files)
        self.assertEqual(inventory["roles"]["drums"], ["Song_DRUMS.mp3"])
        self.assertEqual(inventory["ambiguousRoleFiles"], ["Song_vocals_alt.mp3"])

    def test_content_codec_accepts_extensionless_titles_containing_periods(self):
        self.assertTrue(_supported_audio(Path("Track. Live Version - Artist"), {"codec_name": "mp3"}))
        self.assertTrue(_supported_audio(Path("Track.opus"), {"codec_name": "opus"}))
        self.assertFalse(_supported_audio(Path("Track.m4a"), {"codec_name": "aac"}))


if __name__ == "__main__":
    unittest.main()
