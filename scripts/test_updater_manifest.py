"""latest.json must point the PC updater at the exact uploaded setup EXE and its signature."""
import base64
import json
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from updater_manifest import NOTES_LIMIT, PLATFORM, ROOT, build_manifest, installer_name, short_notes

CHANGELOG = """# Changelog

## [Unreleased]

### [th] ไทย

- ไทย

### [en] English

- PC: in-app updates for the installed version.
- Second change in the first group.

- Older change that stays out of the update notes.

### [zh-CN] 简体中文

- 中文

### [vi] Tiếng Việt

- Việt

### [id] Bahasa Indonesia

- Indonesia
"""


def signature(name):
    text = (
        "untrusted comment: signature from tauri secret key\n"
        "RUTLpLaOLTFkd0test\n"
        f"trusted comment: timestamp:1767225600\tfile:{name}\n"
        "globalsignaturetest\n"
    )
    return base64.b64encode(text.encode()).decode()


class UpdaterManifestTest(unittest.TestCase):
    def stage(self, directory, version="0.5.2", sig=None):
        installer = installer_name(version)
        (directory / installer).write_bytes(b"MZ installer")
        (directory / f"{installer}.sig").write_text(sig if sig is not None else signature("KaraokeLink Desktop_0.5.2_x64-setup.exe"), encoding="utf-8")
        return installer

    def test_manifest_matches_the_uploaded_installer_and_signature(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            installer = self.stage(directory)
            now = datetime(2026, 12, 1, 8, 30, 15, 123456, tzinfo=timezone(timedelta(hours=7)))
            manifest = build_manifest("0.5.2", directory, CHANGELOG, now=now)
        self.assertEqual("KaraokeLink-0.5.2-windows-x64-setup.exe", installer)
        self.assertEqual({"version", "notes", "pub_date", "platforms"}, set(manifest))
        self.assertEqual("0.5.2", manifest["version"])
        self.assertEqual("2026-12-01T01:30:15Z", manifest["pub_date"])
        self.assertEqual([PLATFORM], list(manifest["platforms"]))
        platform = manifest["platforms"][PLATFORM]
        self.assertEqual(
            "https://github.com/saycodedevelop/FREEMIC/releases/download/v0.5.2/KaraokeLink-0.5.2-windows-x64-setup.exe",
            platform["url"],
        )
        self.assertEqual(signature("KaraokeLink Desktop_0.5.2_x64-setup.exe"), platform["signature"])
        self.assertIn("in-app updates", manifest["notes"])
        self.assertIn("Second change", manifest["notes"])
        self.assertNotIn("Older change", manifest["notes"])
        self.assertTrue(manifest["notes"].endswith("https://github.com/saycodedevelop/FREEMIC/releases/tag/v0.5.2"))

    def test_missing_empty_or_invalid_signature_or_installer_fails(self):
        for mode in ("no-sig", "empty-sig", "not-base64", "not-minisign", "no-installer", "empty-installer"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as temp:
                directory = Path(temp)
                installer = self.stage(directory)
                sig = directory / f"{installer}.sig"
                if mode == "no-sig":
                    sig.unlink()
                elif mode == "empty-sig":
                    sig.write_text("")
                elif mode == "not-base64":
                    sig.write_text("not base64 !")
                elif mode == "not-minisign":
                    sig.write_text(base64.b64encode(b"hello\nworld\n").decode())
                elif mode == "no-installer":
                    (directory / installer).unlink()
                else:
                    (directory / installer).write_bytes(b"")
                with self.assertRaises((OSError, ValueError)):
                    build_manifest("0.5.2", directory, CHANGELOG)

    def test_rejects_noncanonical_versions(self):
        for version in ("latest", "v0.5.2", "0.5", "../0.5.2"):
            with self.subTest(version=version), self.assertRaises(ValueError):
                installer_name(version)

    def test_notes_are_short_plain_text_from_the_real_changelog(self):
        changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8-sig")
        notes = short_notes("0.5.2", changelog)
        self.assertLessEqual(len(notes), NOTES_LIMIT + 200)
        self.assertTrue(notes.startswith("- "))
        for markup in ("](", "`", "<", "**"):
            self.assertNotIn(markup, notes)
        long = CHANGELOG.replace("- Second change in the first group.", "\n".join(f"- Change {i} " + "x" * 100 for i in range(40)))
        capped = short_notes("0.5.2", long)
        self.assertIn("- …", capped)
        self.assertLessEqual(len(capped), NOTES_LIMIT + 200)

    def test_command_line_writes_utf8_json(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            self.stage(directory)
            changelog = directory / "CHANGELOG.md"
            changelog.write_text(CHANGELOG, encoding="utf-8")
            output = directory / "latest.json"
            subprocess.run(
                [sys.executable, str(ROOT / "scripts/updater_manifest.py"), "0.5.2", str(directory), "--output", str(output), "--changelog", str(changelog)],
                check=True, capture_output=True,
            )
            manifest = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual("0.5.2", manifest["version"])
            failed = subprocess.run(
                [sys.executable, str(ROOT / "scripts/updater_manifest.py"), "0.5.3", str(directory), "--output", str(output), "--changelog", str(changelog)],
                capture_output=True,
            )
            self.assertNotEqual(0, failed.returncode)


if __name__ == "__main__":
    unittest.main()
