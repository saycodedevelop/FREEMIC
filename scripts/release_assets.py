"""Verify APK and Windows build manifests before publishing one combined release."""
import argparse
import hashlib
import re
from pathlib import Path
from release_version import parse


def required_assets(version):
    parts = parse(version)
    if parts is None or version != ".".join(map(str, parts)):
        raise ValueError("Expected a canonical semantic release version")
    return (
        f"KaraokeLink-{version}.apk",
        f"KaraokeLink-{version}-windows-x64.exe",
        f"KaraokeLink-{version}-windows-x64-setup.exe",
    )


def verify_release(directory, version):
    directory = Path(directory)
    expected = required_assets(version)
    recorded = {}
    for name in ("SHA256SUMS.txt", "SHA256SUMS.windows.txt"):
        for line in (directory / name).read_text(encoding="utf-8-sig").splitlines():
            if not line:
                continue
            match = re.fullmatch(r"([0-9a-fA-F]{64})  ([^/\\]+)", line)
            if not match:
                raise ValueError(f"Invalid checksum entry in {name}")
            digest, filename = match.groups()
            if filename not in expected or filename in recorded:
                raise ValueError(f"Unexpected or duplicate release asset: {filename}")
            recorded[filename] = digest.lower()
    if set(recorded) != set(expected):
        raise ValueError("Missing APK or Windows checksum entries")
    for filename in expected:
        path = directory / filename
        if path.stat().st_size == 0:
            raise ValueError(f"Empty release asset: {filename}")
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != recorded[filename]:
            raise ValueError(f"SHA-256 mismatch: {filename}")
    combined = "".join(f"{recorded[name]}  {name}\n" for name in expected)
    (directory / "SHA256SUMS.txt").write_text(combined, encoding="utf-8")
    return expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("version")
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    try:
        assets = verify_release(args.directory, args.version)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print("Verified release assets: " + ", ".join(assets))


if __name__ == "__main__":
    main()
