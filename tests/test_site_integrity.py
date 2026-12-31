from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import unittest


REPO_ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "index.html",
    "README.md",
    "assets/styles.css",
    "assets/hub.js",
    "labs/rocky-image/index.html",
    "labs/rocky-image/lab.css",
    "labs/rocky-image/templates.mjs",
    "labs/rocky-image/app.mjs",
]

SKIP_PREFIXES = ("http://", "https://", "#", "mailto:", "data:", "javascript:")

SECRET_PATTERNS = [
    re.compile(r"BEGIN (?:OPENSSH|RSA|EC|DSA) PRIVATE KEY"),
    re.compile(r"ghp_" + r"[A-Za-z0-9]{20,}"),
    re.compile(r"github_pat_" + r"[A-Za-z0-9_]{20,}"),
    re.compile(re.escape("asd" + "123!@")),
]


class LinkCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.refs: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name in ("href", "src") and value:
                self.refs.append(value)


class SiteIntegrityTests(unittest.TestCase):
    def test_required_files_exist(self) -> None:
        for rel in REQUIRED_FILES:
            path = REPO_ROOT / rel
            self.assertTrue(path.is_file(), f"Missing required file: {rel}")

    def test_local_links_and_assets_resolve(self) -> None:
        html_files = [
            p
            for p in REPO_ROOT.rglob("*.html")
            if ".superpowers" not in p.parts and ".git" not in p.parts
        ]
        self.assertGreaterEqual(len(html_files), 2, "Expected hub and lab HTML files")

        for html_file in html_files:
            parser = LinkCollector()
            parser.feed(html_file.read_text(encoding="utf-8"))
            for ref in parser.refs:
                if ref.startswith(SKIP_PREFIXES):
                    continue
                clean_ref = ref.split("#", 1)[0].split("?", 1)[0]
                if not clean_ref:
                    continue
                target = (html_file.parent / clean_ref).resolve()
                if target.is_dir():
                    target = target / "index.html"
                self.assertTrue(
                    target.is_file(),
                    f"Broken local reference '{ref}' in {html_file.relative_to(REPO_ROOT)} -> {target}",
                )

    def test_no_secrets_or_hardcoded_pdf_password(self) -> None:
        shipped_exts = {".html", ".css", ".js", ".mjs", ".md"}
        for path in REPO_ROOT.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(REPO_ROOT)
            if ".git" in rel.parts or ".superpowers" in rel.parts:
                continue
            if len(rel.parts) >= 2 and rel.parts[0] == "docs" and rel.parts[1] == "superpowers":
                continue
            if path.suffix not in shipped_exts:
                continue
            content = path.read_text(encoding="utf-8")
            for pattern in SECRET_PATTERNS:
                self.assertIsNone(
                    pattern.search(content),
                    f"Sensitive pattern {pattern.pattern!r} matched in {rel}",
                )

    def test_node_unit_and_contract_tests_pass(self) -> None:
        test_files = sorted(str(p) for p in (REPO_ROOT / "tests").glob("*.test.mjs"))
        self.assertGreaterEqual(len(test_files), 2)
        result = subprocess.run(
            ["node", "--test", *test_files],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(
            result.returncode,
            0,
            f"Node tests failed:\nSTDOUT:\n{result.stdout}\nSTDERR:\n{result.stderr}",
        )


if __name__ == "__main__":
    unittest.main()
