# 🖥️ GNS3 수업 교재 · 인터랙티브 실습 홈페이지 & 자동화 도구 (`konghyunsic/gns3`)

학생과 강사가 **GNS3 VM 토폴로지 구성 → Rocky Linux 10 클라우드 이미지 커스터마이징(`virt-customize`) → `cloud-init`(`seed.iso`) → SSH 인증키 배포 웹 포털**까지 브라우저에서 직접 파라미터를 바꾸고 스크립트를 내려받으며 실습할 수 있도록 만든 독립 배포형 GNS3 교육 저장소입니다.

> **저장소 구성 특징 (`konghyunsic/network` 동일 패턴)**
> - **홈페이지 & 인터랙티브 실습 앱 ([`index.html`](index.html), [`labs/`](labs/README.md))**: 임의의 리눅스 서버에 `git clone`만 하면 빌드 없이 바로 서비스할 수 있습니다.
> - **수업 교재 ([`textbook/`](textbook/01_gns3_rocky10_image_setup.md))**: 학습 목표, 권장 사양·토폴로지, 3가지 방식 핵심 요약, 연습문제와 접이식(`<details>`) 정답 해설을 제공합니다.
> - **자동화 스크립트 & CLI ([`tools/`](tools/README.md))**: GNS3 VM에서 바로 실행하는 3종 완성 Bash 스크립트와 커스텀 파라미터 생성기(`generate_scripts.py`)를 제공합니다.
> - **임의 서버 배포 키트 ([`deploy/`](deploy/README.md))**: Rocky Linux / Ubuntu 서버에서 Python · Nginx · `systemd`로 즉시 서비스하는 스크립트와 템플릿을 제공합니다.

- **GitHub Pages 라이브 주소**: https://konghyunsic.github.io/gns3/
- **저장소 주소**: https://github.com/konghyunsic/gns3

---

## 빠른 시작 (임의의 서버에 `git clone` 후 바로 동작)

```bash
# 1. 저장소 복제
git clone https://github.com/konghyunsic/gns3.git
cd gns3

# 2-A. 가장 빠른 실행 (Python 내장 웹서버, 기본 8080 포트)
# 브라우저: http://<서버IP>:8080/  (홈페이지)
#          http://<서버IP>:8080/labs/rocky-image/  (Rocky 10 실습)
./deploy/serve.sh

# 2-B. Nginx 정식 웹서버 원클릭 배포 (Rocky Linux / Ubuntu 자동 감지)
sudo ./deploy/install-nginx.sh --port 80 --server-name _

# 3. CLI로 내 IP 대역에 맞는 GNS3 스크립트 3종 생성
python3 tools/generate_scripts.py --target-ip 172.16.0.20 --out-dir ./my-scripts

# 4. 전체 무결성 · 링크 · Bash 문법(bash -n) · DOM 계약 · 보안 검증 실행
python3 -m unittest discover -s tests -v
```

---

## 전체 커리큘럼 및 저장소 맵

| 구분 | 주제 | 교재 | 인터랙티브 실습 | 실행 스크립트 / 도구 |
|---|---|---|---|---|
| **01장** | GNS3 Rocky Linux 10 클라우드 이미지 커스터마이징 & SSH 키 배포 | [01장 교재 보기](textbook/01_gns3_rocky10_image_setup.md) | [`labs/rocky-image/`](labs/rocky-image/index.html) | [`setup_rocky_image.sh`](tools/scripts/setup_rocky_image.sh) · [`create_seed_iso.sh`](tools/scripts/create_seed_iso.sh) · [`deploy_ssh_key_portal.sh`](tools/scripts/deploy_ssh_key_portal.sh) |

---

## 디렉터리 구조

```text
gns3/
├── index.html                  # GNS3 실습 홈페이지 (허브 + 필터 + git clone 배포 가이드)
├── assets/                     # 공용 스타일시트(styles.css) 및 모듈 레지스트리(hub.js)
├── labs/
│   ├── index.html              # 실습 포털 목록
│   └── rocky-image/            # Rocky Linux 10 인터랙티브 실습 앱 + templates.mjs
├── textbook/                   # Markdown 수업 교재 및 접이식 연습문제 해설
├── tools/
│   ├── generate_scripts.py     # 커스텀 파라미터 기반 3종 .sh 스크립트 CLI 생성기
│   └── scripts/                # GNS3 VM 즉시 실행용 기본 Bash 스크립트 3종
├── deploy/                     # 임의의 리눅스 서버 git clone 배포 키트 (serve.sh, install-nginx.sh, 템플릿)
└── tests/                      # Node 단위/DOM 테스트 + Python 무결성·보안·bash -n 스위트
```

---

## 새 GNS3 실습 모듈 추가 방법

1. `textbook/`에 새 챕터 Markdown 문서를 추가합니다.
2. `labs/<new-module>/` 아래 인터랙티브 실습 페이지를 추가하고 `assets/hub.js`의 `LAB_MODULES`에 등록합니다.
3. `python3 -m unittest discover -s tests -v` 통과 후 커밋·푸시하면, 운영 서버에서는 `git pull --ff-only`만으로 즉시 반영됩니다.
