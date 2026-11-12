# Private starter recordings

The owner explicitly authorized copying recordings from their library to this private repository for a friends-only site, then asked for a small varied set rather than the whole library. These eight160kbps MP3 copies total approximately41.9MiB. No recording is claimed to be public domain or freely redistributable. Keep the repository and hosted app private. Original Umbrel recordings were not edited or removed.

The manifest records each track's id, title/artist, duration, size and SHA256. All files are below7MiB, so regular Git suffices for this set. The files are outside client/public and are served only through the backend's library routes, behind the production club session gate. Deploy from the private GitHub checkout; do not use public raw-media or GitHub Pages links.

Charts are original automatically generated beginner drafts based on energy onsets; they are playable and editable, not expert-reviewed reference charts. `scripts/build-starter-charts.py` regenerates them from copied audio. This does not supply isolated instrument stems for Bandle/Layered.

Provenance: copies staged by the Umbrel MCP copy tool, read via the owner's existing SMB mount, transcoded with FFmpeg to separate MP3 outputs. `scripts/import-starter-audio.py --source-dir <staged-copies-directory>` imports without overwriting inputs. The staging directory remains on Umbrel for recovery; no automatic cleanup/deletion has been performed.
