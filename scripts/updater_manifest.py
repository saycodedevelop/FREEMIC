"""Write latest.json, the Tauri v2 static update manifest for the Windows installer.

The PC app (tauri-plugin-updater) reads it from
https://github.com/saycodedevelop/FREEMIC/releases/latest/download/latest.json, downloads the
setup EXE named in it and verifies that file against the minisign signature it carries.
"""
import argparse
import base64
import binascii
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from release_assets import required_assets
from release_notes import read_changes

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = "https://github.com/saycodedevelop/FREEMIC"
PLATFORM = "windows-x86_64"
NOTES_LIMIT = 1200


def installer_name(version):
    return required_assets(version)[2]


def read_signature(path):
    """The .sig written by `tauri build` (base64 of the minisign signature file), as text."""
    signature = path.read_text(encoding="utf-8-sig").strip()
    try:
        decoded = base64.b64decode(signature, validate=True).decode("utf-8")
    except (binascii.Error, UnicodeDecodeError) as error:
        raise ValueError(f"Invalid updater signature: {path.name}") from error
    lines = decoded.splitlines()
    if len(lines) < 4 or not lines[0].startswith("untrusted comment:") or not lines[2].startswith("trusted comment:"):
        raise ValueError(f"Invalid updater signature: {path.name}")
    return signature


def short_notes(version, changelog):
    """First group of the English Unreleased changes as plain text, plus a link line."""
    latest = read_changes(changelog)["en"].partition("\n\n")[0]
    notes = []
    length = 0
    for line in latest.splitlines():
        line = re.sub(r"\s+", " ", line).strip()
        if not line:
            continue
        if notes and length + len(line) > NOTES_LIMIT:
            notes.append("- …")
            break
        notes.append(line)
        length += len(line) + 1
    notes.append(f"Full release notes: {REPOSITORY}/releases/tag/v{version}")
    return "\n".join(notes)


def build_manifest(version, directory, changelog, now=None):
    directory = Path(directory)
    installer = installer_name(version)
    if (directory / installer).stat().st_size == 0:
        raise ValueError(f"Empty release asset: {installer}")
    signature = read_signature(directory / f"{installer}.sig")
    moment = (now or datetime.now(timezone.utc)).astimezone(timezone.utc).replace(microsecond=0)
    return {
        "version": version,
        "notes": short_notes(version, changelog),
        "pub_date": moment.isoformat().replace("+00:00", "Z"),
        "platforms": {
            PLATFORM: {
                "signature": signature,
                "url": f"{REPOSITORY}/releases/download/v{version}/{installer}",
            }
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    parser.add_argument("directory", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--changelog", type=Path, default=ROOT / "CHANGELOG.md")
    args = parser.parse_args()
    try:
        changelog = args.changelog.read_text(encoding="utf-8-sig")
        manifest = build_manifest(args.version, args.directory, changelog)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    args.output.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {args.output} for {manifest['platforms'][PLATFORM]['url']}")


if __name__ == "__main__":
    main()
