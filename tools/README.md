# GNS3 자동화 스크립트 및 CLI 생성 도구 (`tools/`)

GNS3 VM 터미널에서 바로 실행할 수 있는 Rocky Linux 10 이미지 커스터마이징·`seed.iso` 빌드·SSH 키 배포 웹 포털 스크립트와 CLI 생성기를 제공합니다.

## 수록 파일

| 파일 | 역할 | 실행 예시 |
|---|---|---|
| [`scripts/setup_rocky_image.sh`](scripts/setup_rocky_image.sh) | 방법 1: `virt-customize` QCOW2 직접 수정 완성 스크립트 | `sudo ./tools/scripts/setup_rocky_image.sh` |
| [`scripts/create_seed_iso.sh`](scripts/create_seed_iso.sh) | 방법 2: `cloud-init` `seed.iso` 자동 빌드 스크립트 | `sudo ./tools/scripts/create_seed_iso.sh` |
| [`scripts/deploy_ssh_key_portal.sh`](scripts/deploy_ssh_key_portal.sh) | 방법 3: SSH 인증키 배포 웹 포털 통합 구축 스크립트 | `sudo ./tools/scripts/deploy_ssh_key_portal.sh` |
| [`generate_scripts.py`](generate_scripts.py) | 커스텀 IP·게이트웨이·계정·포트로 위 3종 스크립트를 재생성하는 CLI | `python3 tools/generate_scripts.py --target-ip 172.16.0.20 --out-dir ./out` |

## 기본 스크립트 문법 검사

```bash
for f in tools/scripts/*.sh; do bash -n "$f" && echo "[OK] $f"; done
```

## 커스텀 파라미터로 스크립트 생성하기

Node.js가 설치되어 있으면 `labs/rocky-image/templates.mjs` 엔진을 직접 호출해 웹 UI와 100% 동일한 검증·출력으로 스크립트를 생성합니다.

```bash
python3 tools/generate_scripts.py \
  --target-ip 172.16.0.25 \
  --prefix-len 24 \
  --gateway 172.16.0.1 \
  --vm-user rocky \
  --web-port 8080 \
  --out-dir ./generated-scripts
```

---

[← 메인 README로 돌아가기](../README.md)
