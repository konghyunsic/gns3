#!/usr/bin/env python3
"""Generate customized GNS3 Rocky Linux 10 shell scripts from labs/rocky-image/templates.mjs."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys

REPO_ROOT = Path(__file__).resolve().parent.parent
TEMPLATES_MJS = REPO_ROOT / "labs" / "rocky-image" / "templates.mjs"

NODE_RUNNER = r"""
const { normalizeConfig, buildScripts } = await import(process.argv[1]);
const raw = JSON.parse(process.argv[2]);
const { config, errors } = normalizeConfig(raw);
if (Object.keys(errors).length > 0) {
  console.error(JSON.stringify({ ok: false, errors }, null, 2));
  process.exit(2);
}
const scripts = buildScripts(config);
console.log(JSON.stringify({ ok: true, config, scripts }));
"""


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="GNS3 Rocky Linux 10 실습용 완성 스크립트 3종을 환경에 맞게 생성합니다."
    )
    parser.add_argument("--out-dir", type=Path, default=REPO_ROOT / "tools" / "scripts", help="생성 스크립트 출력 디렉터리")
    parser.add_argument("--target-ip", dest="targetIp", help="대상 Rocky 서버 IPv4 (기본: 172.16.0.12)")
    parser.add_argument("--prefix-len", dest="prefixLen", help="CIDR 프리픽스 1~32 (기본: 24)")
    parser.add_argument("--gateway", dest="gateway", help="게이트웨이 IPv4 (기본: 172.16.0.1)")
    parser.add_argument("--dns1", dest="dns1", help="기본 DNS IPv4 (기본: 8.8.8.8)")
    parser.add_argument("--dns2", dest="dns2", help="보조 DNS IPv4 (비우려면 '' 전달, 기본: 1.1.1.1)")
    parser.add_argument("--vm-user", dest="vmUser", help="실습 계정명 (기본: rocky)")
    parser.add_argument("--img-path", dest="imgPath", help="QCOW2 이미지 절대 경로")
    parser.add_argument("--iso-path", dest="isoPath", help="seed.iso 출력 절대 경로")
    parser.add_argument("--key-path", dest="keyPath", help="SSH 개인키 절대 경로")
    parser.add_argument("--key-name", dest="keyName", help="포털 배포용 개인키 파일명")
    parser.add_argument("--web-port", dest="webPort", help="SSH 키 배포 웹 포털 포트 (기본: 8080)")
    return parser.parse_args(argv)


def generate_scripts(raw_config: dict[str, str], out_dir: Path) -> list[Path]:
    node_bin = shutil.which("node")
    if node_bin is None:
        raise ValueError(
            "Node.js(node)를 찾을 수 없습니다. Node.js 18 이상을 설치한 뒤 다시 실행해 주세요."
        )

    try:
        result = subprocess.run(
            [
                node_bin,
                "--input-type=module",
                "-e",
                NODE_RUNNER,
                TEMPLATES_MJS.as_uri(),
                json.dumps(raw_config),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
    except FileNotFoundError as exc:
        raise ValueError(
            "Node.js(node)를 실행할 수 없습니다. Node.js 18 이상을 설치한 뒤 다시 실행해 주세요."
        ) from exc
    if result.returncode != 0:
        msg = result.stderr.strip() or result.stdout.strip() or "Failed to generate scripts"
        raise ValueError(msg)

    payload = json.loads(result.stdout)
    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for filename, content in payload["scripts"].items():
        target = out_dir / filename
        target.write_text(content, encoding="utf-8")
        target.chmod(0o755)
        written.append(target)
    return written


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    config_keys = (
        "targetIp",
        "prefixLen",
        "gateway",
        "dns1",
        "dns2",
        "vmUser",
        "imgPath",
        "isoPath",
        "keyPath",
        "keyName",
        "webPort",
    )
    raw = {key: getattr(args, key) for key in config_keys if getattr(args, key) is not None}
    try:
        written = generate_scripts(raw, args.out_dir)
    except ValueError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 2

    for path in written:
        print(f"[OK] Generated {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
