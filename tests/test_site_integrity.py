from __future__ import annotations

from html.parser import HTMLParser
from pathlib import Path
import os
import re
import subprocess
import sys
import tempfile
import unittest


REPO_ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "index.html",
    "README.md",
    "assets/styles.css",
    "assets/hub.js",
    "labs/index.html",
    "labs/README.md",
    "labs/rocky-image/index.html",
    "labs/rocky-image/lab.css",
    "labs/rocky-image/templates.mjs",
    "labs/rocky-image/app.mjs",
    "textbook/01_gns3_rocky10_image_setup.md",
    "tools/README.md",
    "tools/generate_scripts.py",
    "tools/scripts/setup_rocky_image.sh",
    "tools/scripts/create_seed_iso.sh",
    "tools/scripts/deploy_ssh_key_portal.sh",
    "deploy/README.md",
    "deploy/serve.sh",
    "deploy/install-nginx.sh",
    "deploy/nginx-gns3.conf.template",
    "deploy/gns3-web.service.template",
]

SKIP_PREFIXES = ("http://", "https://", "#", "mailto:", "data:", "javascript:")

SECRET_PATTERNS = [
    re.compile(r"BEGIN (?:OPENSSH|RSA|EC|DSA) PRIVATE KEY"),
    re.compile(r"ghp_" + r"[A-Za-z0-9]{20,}"),
    re.compile(r"github_pat_" + r"[A-Za-z0-9_]{20,}"),
    re.compile(re.escape("asd" + "123!@")),
]


class LinkAndIdCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.refs: list[str] = []
        self.ids: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name in ("href", "src") and value:
                self.refs.append(value)
            elif name == "id" and value:
                self.ids.add(value)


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
        self.assertGreaterEqual(len(html_files), 3, "Expected root hub, labs portal, and lab HTML files")

        for html_file in html_files:
            parser = LinkAndIdCollector()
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

    def test_markdown_local_links_and_html_anchors_resolve(self) -> None:
        md_files = sorted((REPO_ROOT / "textbook").glob("*.md"))
        self.assertGreaterEqual(len(md_files), 1)
        link_re = re.compile(r"\[[^\]]+\]\(([^)]+)\)")

        for md_file in md_files:
            text = md_file.read_text(encoding="utf-8")
            for raw_ref in link_re.findall(text):
                if raw_ref.startswith(SKIP_PREFIXES):
                    continue
                path_part, _, fragment = raw_ref.partition("#")
                target = (md_file.parent / path_part).resolve()
                if target.is_dir():
                    target = target / "index.html"
                self.assertTrue(
                    target.is_file(),
                    f"Broken Markdown link '{raw_ref}' in {md_file.relative_to(REPO_ROOT)}",
                )
                if fragment and target.suffix == ".html":
                    parser = LinkAndIdCollector()
                    parser.feed(target.read_text(encoding="utf-8"))
                    self.assertIn(
                        fragment,
                        parser.ids,
                        f"Missing anchor #{fragment} in {target.relative_to(REPO_ROOT)} referenced by {md_file.name}",
                    )

    def test_no_secrets_or_hardcoded_pdf_password(self) -> None:
        shipped_exts = {".html", ".css", ".js", ".mjs", ".md", ".sh", ".py", ".template"}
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

    def test_all_shell_scripts_pass_bash_n(self) -> None:
        scripts = sorted(
            p
            for p in REPO_ROOT.rglob("*.sh")
            if ".git" not in p.parts and ".superpowers" not in p.parts
        )
        self.assertGreaterEqual(len(scripts), 5)
        for script in scripts:
            res = subprocess.run(
                ["bash", "-n", str(script)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(
                res.returncode,
                0,
                f"bash -n failed for {script.relative_to(REPO_ROOT)}:\n{res.stderr}",
            )

    def test_textbook_details_tags_balanced(self) -> None:
        chapters = sorted((REPO_ROOT / "textbook").glob("*.md"))
        self.assertGreaterEqual(len(chapters), 1)
        for chapter in chapters:
            text = chapter.read_text(encoding="utf-8")
            opens = len(re.findall(r"<details>", text))
            closes = len(re.findall(r"</details>", text))
            self.assertGreaterEqual(opens, 1, f"Expected collapsible answers in {chapter.name}")
            self.assertEqual(opens, closes, f"Unbalanced <details> tags in {chapter.name}")

    def test_tools_scripts_in_sync_with_templates_and_handles_missing_node(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            res = subprocess.run(
                [sys.executable, str(REPO_ROOT / "tools" / "generate_scripts.py"), "--out-dir", tmpdir],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(res.returncode, 0, res.stderr)
            for name in ("setup_rocky_image.sh", "create_seed_iso.sh", "deploy_ssh_key_portal.sh"):
                generated = (Path(tmpdir) / name).read_text(encoding="utf-8")
                committed = (REPO_ROOT / "tools" / "scripts" / name).read_text(encoding="utf-8")
                self.assertEqual(generated, committed, f"tools/scripts/{name} drifted from templates.mjs")

            bad = subprocess.run(
                [
                    sys.executable,
                    str(REPO_ROOT / "tools" / "generate_scripts.py"),
                    "--target-ip",
                    "999.0.0.1",
                    "--out-dir",
                    tmpdir,
                ],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(bad.returncode, 0, "Expected invalid target-ip to fail")

            no_node_env = dict(os.environ)
            no_node_env["PATH"] = "/nonexistent"
            missing_node = subprocess.run(
                [sys.executable, str(REPO_ROOT / "tools" / "generate_scripts.py"), "--out-dir", tmpdir],
                cwd=REPO_ROOT,
                env=no_node_env,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(missing_node.returncode, 0)
            self.assertIn("[ERROR]", missing_node.stderr)
            self.assertNotIn("Traceback", missing_node.stderr)

    def test_deploy_scripts_dry_run_and_validation(self) -> None:
        installer = str(REPO_ROOT / "deploy" / "install-nginx.sh")
        ok = subprocess.run(
            [installer, "--port", "8088", "--server-name", "gns3.local", "--dry-run"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertIn("listen 8088;", ok.stdout)
        self.assertIn("server_name gns3.local;", ok.stdout)
        self.assertIn("location ~ /\\.", ok.stdout)
        self.assertIn("default_type application/javascript;", ok.stdout)
        # Blocked dirs regex must handle both /tests and /tests/ and appear before \.mjs$
        block_idx = ok.stdout.find("(?:tests|docs|deploy|textbook|tools)(?:/|$)")
        mjs_idx = ok.stdout.find("location ~* \\.mjs$")
        self.assertNotEqual(block_idx, -1, "Expected unified non-web directory 404 block without trailing-slash bypass")
        self.assertLess(block_idx, mjs_idx, "Non-web directory 404 block must precede .mjs location")

        for bad_args in (
            ["--port", "70000", "--dry-run"],
            ["--port", "099999", "--dry-run"],
            ["--port", "080", "--dry-run"],
            ["--port"],
            ["--server-name", "bad;name", "--dry-run"],
            ["--conf-name", "../evil.conf", "--dry-run"],
        ):
            res = subprocess.run(
                [installer, *bad_args],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(res.returncode, 0, f"Expected failure for {bad_args}")
            self.assertIn("[ERROR]", res.stderr, f"Expected clear [ERROR] message for {bad_args}")

        # Reject unsafe --site-root paths containing spaces or Nginx/sed metacharacters
        with tempfile.TemporaryDirectory() as tmpdir:
            bad_root = Path(tmpdir) / "bad dir;name"
            bad_root.mkdir()
            (bad_root / "index.html").write_text("<h1>test</h1>", encoding="utf-8")
            bad_site = subprocess.run(
                [installer, "--site-root", str(bad_root), "--dry-run"],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(bad_site.returncode, 0, "Expected unsafe --site-root to fail")
            self.assertIn("[ERROR]", bad_site.stderr)

        for bad_port in ("70000", "0808", "099999"):
            serve_env = dict(os.environ)
            serve_env["PORT"] = bad_port
            bad_serve = subprocess.run(
                [str(REPO_ROOT / "deploy" / "serve.sh")],
                cwd=REPO_ROOT,
                env=serve_env,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(bad_serve.returncode, 0, f"Expected serve.sh to reject PORT={bad_port}")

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
