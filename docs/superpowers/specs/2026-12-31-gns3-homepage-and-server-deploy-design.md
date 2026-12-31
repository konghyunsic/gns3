# GNS3 홈페이지 강화 및 임의 서버 `git clone` 배포 키트 설계

- **작성일**: 2026-12-31
- **저장소**: `https://github.com/konghyunsic/gns3` (로컬 `/root/projects/gns3`, 기존 UBI EDU 서버 수정 없음)
- **참고 구조**: `https://github.com/konghyunsic/network` (`textbook/`, `tools/`, `labs/`, `README.md`, `tests/`)

## 목표
1. **임의 서버 독립 서비스 구조 (`git clone` 즉시 구동)**:
   - 어떤 리눅스 서버(Rocky Linux / Ubuntu)에서도 `git clone https://github.com/konghyunsic/gns3.git`만으로 홈페이지·실습 앱·교재·스크립트를 즉시 서비스할 수 있도록 `deploy/` 배포 키트(`serve.sh`, `install-nginx.sh`, Nginx vhost 템플릿, systemd 유닛 템플릿, `deploy/README.md`)를 제공한다.
   - Nginx 템플릿은 `.git/`, `tests/`, `docs/`, `deploy/` 경로를 외부에서 `404`로 차단한다.
2. **홈페이지 형태 완성 (`index.html` + `labs/index.html`)**:
   - 루트 `index.html`을 과정 소개·카테고리 필터/진행률 기반 실습 포털·저장소 구성·`git clone` 서버 배포 가이드를 갖춘 풀 홈페이지로 구성한다.
   - `labs/index.html`과 `labs/README.md`를 추가해 저장소 루트 웹서버(`python3 -m http.server 8080`, `./deploy/serve.sh`, Nginx 루트) 기준 `/`(홈페이지)과 `/labs/`(실습 목록 포털) 모두 `assets/`를 공유하며 일관되게 동작하도록 한다. (루트 `index.html`이 없는 `konghyunsic/network`와 달리 루트가 곧 홈페이지이므로 루트 서빙을 표준으로 한다.)
3. **교재(`textbook/`) 및 실행 도구(`tools/`) 통합**:
   - `textbook/01_gns3_rocky10_image_setup.md`: 학습 목표, 권장 사양/토폴로지, 3가지 방식 상세 명령, 자주 하는 실수, `<details>` 접이식 연습문제 해설.
   - `tools/scripts/`: `templates.mjs`와 동기화된 실행 가능 스크립트 3종(`setup_rocky_image.sh`, `create_seed_iso.sh`, `deploy_ssh_key_portal.sh`)과 `tools/generate_scripts.py`(CLI 커스터마이저).
4. **자동 무결성·문법 검증**:
   - 모든 `.sh` 파일(`tools/scripts/*.sh`, `deploy/*.sh`) `bash -n` 통과, `deploy/install-nginx.sh --dry-run` 검증, `textbook/*.md` `<details>` 태그 균형 검증, `tools/scripts/`와 `templates.mjs` 동기화 검증, 링크/민감정보 검사.
