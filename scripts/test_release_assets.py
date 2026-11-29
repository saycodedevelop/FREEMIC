"""A release must contain verified APK, application EXE and installer EXE together."""
import hashlib
import tempfile
import unittest
from pathlib import Path
from release_assets import required_assets, verify_release


class ReleaseAssetsTest(unittest.TestCase):
    def stage(self, directory):
        names = required_assets("0.4.1")
        lines = []
        for name in names:
            data = f"build output: {name}".encode()
            (directory / name).write_bytes(data)
            lines.append(f"{hashlib.sha256(data).hexdigest()}  {name}\n")
        (directory / "SHA256SUMS.txt").write_text(lines[0], encoding="utf-8")
        (directory / "SHA256SUMS.windows.txt").write_text("".join(lines[1:]), encoding="utf-8")
        return names

    def test_combines_all_three_verified_assets(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            names = self.stage(directory)
            self.assertEqual(names, verify_release(directory, "0.4.1"))
            manifest = (directory / "SHA256SUMS.txt").read_text()
            for name in names:
                self.assertIn(f"  {name}\n", manifest)
            self.assertEqual(3, len(manifest.splitlines()))

    def test_missing_or_corrupt_exe_prevents_release(self):
        for mode in ("missing", "corrupt", "empty"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as temp:
                directory = Path(temp)
                names = self.stage(directory)
                original = (directory / "SHA256SUMS.txt").read_bytes()
                exe = directory / names[1]
                if mode == "missing":
                    exe.unlink()
                else:
                    exe.write_bytes(b"wrong build" if mode == "corrupt" else b"")
                with self.assertRaises((OSError, ValueError)):
                    verify_release(directory, "0.4.1")
                self.assertEqual(original, (directory / "SHA256SUMS.txt").read_bytes())

    def test_missing_duplicate_wrong_version_and_path_entries_fail(self):
        for mode in ("missing", "duplicate", "wrong-version", "path"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as temp:
                directory = Path(temp)
                self.stage(directory)
                manifest = directory / "SHA256SUMS.windows.txt"
                lines = manifest.read_text().splitlines(keepends=True)
                if mode == "missing":
                    lines.pop()
                elif mode == "duplicate":
                    lines.append(lines[0])
                elif mode == "wrong-version":
                    lines[0] = lines[0].replace("0.4.1", "0.4.0")
                else:
                    lines[0] = lines[0].replace("KaraokeLink-", "../KaraokeLink-")
                manifest.write_text("".join(lines))
                with self.assertRaises(ValueError):
                    verify_release(directory, "0.4.1")

    def test_rejects_noncanonical_version(self):
        for version in ("latest", "v0.4.1", " 0.4.1", "../0.4.1"):
            with self.subTest(version=version), self.assertRaises(ValueError):
                required_assets(version)


if __name__ == "__main__":
    unittest.main()
