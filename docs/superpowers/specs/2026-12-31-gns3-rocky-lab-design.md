# GNS3 Rocky Linux 10 실습 웹 허브 설계 문서

- **작성일**: 2026-12-31
- **대상 저장소**: `https://github.com/konghyunsic/gns3` (로컬 경로: `/root/projects/gns3`)
- **원본 자료**: `/root/pdf/gns3/GNS3 Rocky 이미지 설정.pdf` (15페이지)

---

## 1. 의도 및 목표 (Intent & Goals)

### 의도
수업 중 학생들이 PDF 교안에서 긴 명령어와 셸 스크립트를 직접 복사하다 발생하는 줄바꿈 깨짐·우측 잘림·IP/경로 수정 실수를 없애고, 브라우저에서 자기 실습 환경 값을 입력해 바로 복사·다운로드하며 단계별로 따라 할 수 있는 정적 웹 실습 페이지를 GitHub에 공개·배포한다.

### 목표 (Goals)
1. **확장 가능한 GNS3 실습 허브**: 루트 `index.html`을 GNS3 실습 허브로 구성해 추후 `/root/pdf/gns3/*.pdf`에 새 실습 자료가 추가되면 모듈 카드로 확장할 수 있게 한다.
2. **원본 PDF 100% 복원 및 구조화**: `GNS3 Rocky 이미지 설정.pdf`의 권장 사양·토폴로지·방법 1(`virt-customize`)·방법 2(`seed.iso`)·방법 3(SSH 키 배포 웹 포털)·접속 검증 명령어를 누락이나 잘린 줄 없이 모두 제공한다.
3. **실시간 파라미터 치환 & 스크립트 다운로드**: 대상 IP/CIDR, 게이트웨이, DNS, 계정명, QCOW2/ISO 경로, SSH 키 경로·이름, 웹 포털 포트, 임시 실습 비밀번호를 입력하면 모든 명령어와 3종 완성 스크립트(`setup_rocky_image.sh`, `create_seed_iso.sh`, `deploy_ssh_key_portal.sh`)가 즉시 갱신되고 원클릭 복사 및 `.sh` 다운로드를 지원한다.
4. **시각적 토폴로지 & 실습 진행 관리**: `Cloud ↔ Ethernet Hub ↔ Rocky Linux 10` 연결 구조와 **모든 노드 GNS3 VM 선택** 핵심 규칙을 SVG 다이어그램으로 시각화하고, 단계별 체크리스트 진행 상태를 `localStorage`에 저장한다.
5. **무결성·문법·보안 자동 검증**: 생성되는 모든 Bash 스크립트는 `bash -n`으로 문법을 검증하고, 링크/자산 무결성과 공개 저장소 민감정보 검사를 자동화한다.

### 비목표 (Non-Goals)
- 백엔드 서버, DB, 사용자 로그인, 실제 GNS3 API 원격 제어 기능은 구현하지 않는다.
- 별도 프론트엔드 빌드 도구(Webpack/Vite/React 등)를 도입하지 않고 순수 HTML/CSS/ES Modules로 구성해 GitHub Pages와 `python3 -m http.server`에서 즉시 동작하게 한다.

### 반목표 (Anti-Goals)
- PDF의 우측이 잘린 명령어가 그대로 노출되어 실행 시 문법 오류가 나는 상태.
- 사용자가 입력한 특수문자/잘못된 IP가 생성 스크립트에 검증 없이 들어가 셸 구문을 깨뜨리는 상태.
- 실제 개인키, API 토큰, 실운영 비밀번호 등 민감정보가 공개 저장소에 커밋되는 상태.

---

## 2. 제약 조건 (Constraints)

- **저장소**: 공개 GitHub 저장소 `https://github.com/konghyunsic/gns3` (`main` 브랜치), GitHub Pages 배포 대상.
- **런타임/호환성**: 빌드 없이 최신 Chromium/Firefox/Edge/Safari 브라우저에서 동작하는 순수 HTML5 + CSS3 + ES Modules (`.mjs`).
- **테스트 호환성**: 기존 `konghyunsic` 저장소 규칙과 호환되도록 `node --test tests/*.test.mjs` 및 `python3.12 -m unittest discover -s tests -v` 모두 통과해야 한다.
- **보안 규칙**: 공개 저장소이므로 기본 비밀번호 실습 예시는 교육용 임시 기본값(`RockyLab!2026`)으로 표시하고 실무에서는 SSH 키 전용 인증을 권장함을 명시한다.

---

## 3. 접근 방식 비교 (Approaches)

| 접근 방식 | 구성 | 장점 | 단점 |
|---|---|---|---|
| **A. 새 저장소 `konghyunsic/gns3` 독립 허브 + GitHub Pages (채택)** | 루트 허브 `index.html` + `labs/rocky-image/` 모듈 + 순수 ES 모듈 스크립트 생성기 + 자동 테스트 | GNS3 실습 자료 증가 시 확장 용이, URL 하나로 학생 즉시 접속, 테스트·배포 독립 관리 | 기존 `network` 포털과 저장소가 분리됨 |
| B. 기존 `konghyunsic/network`의 `labs/` 하위에 추가 | `network/labs/gns3-rocky/` 추가 | 기존 네트워크 포털에 바로 통합 | GNS3 인프라/VM 이미지 주제가 네트워크 이론 교재와 섞이고, 사용자가 요청한 독립 `gns3` 저장소 구조와 다름 |
| C. 단일 정적 Markdown/HTML 문서만 업로드 | `README.md` 또는 단일 정적 HTML | 구현이 가장 단순 | 학생별 IP/경로 커스터마이징·스크립트 다운로드·단계 체크·구문 검증 불가 |

**채택 이유**: 사용자가 `https://github.com/konghyunsic/gns3` 진행을 명시적으로 승인했으며, 방식 A가 향후 `/root/pdf/gns3/*.pdf` 확장성과 수업 현장 활용성(복사·다운로드·진행 체크·GitHub Pages 즉시 접속)을 모두 충족한다.

---

## 4. 결정 사항 및 파일 구조

### 사용자 확정 사항
- 대상 저장소: `https://github.com/konghyunsic/gns3` (Public, GitHub Pages 배포).
- 허브 구조 + 첫 모듈 「GNS3 Rocky Linux 10 이미지 설정 & SSH 키 배포」.
- 실시간 파라미터 커스터마이저, 원클릭 복사 & `.sh` 다운로드, SVG 토폴로지, 3가지 방법 비교/탭, 체크리스트, 검증/트러블슈팅 포함.

### 구현자(빌더) 결정 사항
- **디렉터리 구조**:
  - `index.html`, `assets/styles.css`, `assets/hub.js` (허브)
  - `labs/rocky-image/index.html`, `labs/rocky-image/lab.css`, `labs/rocky-image/templates.mjs`, `labs/rocky-image/app.mjs` (실습 모듈)
  - `tests/templates.test.mjs`, `tests/test_site_integrity.py` (자동 검증)
  - `README.md`, `.gitignore`
- **입력 검증 및 치환 규칙**: 파라미터는 `normalizeConfig()`로 검증하며 IPv4/CIDR/포트/계정명/경로/키이름 형식을 점검하고, 셸 메타문자(`` ` ``, `$(`, `;`, `|`, `&`, 개행, 따옴표)가 포함된 입력은 경고와 함께 안전한 기본값으로 폴백해 깨진 스크립트 생성을 방지한다.
- **시각 디자인**: 기존 `konghyunsic/network` 실습 포털과 결을 맞춘 고대비 라이트 톤 기반 + 코드 블록은 다크 터미널 스타일로 가독성을 높인다.
