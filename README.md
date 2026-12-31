# GNS3 인터랙티브 실습 허브 (`konghyunsic/gns3`)

GNS3 VM 환경에서 리눅스 클라우드 이미지 커스터마이징과 SSH 공개키 전용 접속 환경을 브라우저에서 바로 따라 할 수 있도록 만든 정적 웹 실습 허브 저장소입니다.

- **GitHub Pages 라이브 주소**: https://konghyunsic.github.io/gns3/
- **저장소 주소**: https://github.com/konghyunsic/gns3

---

## 수록 실습 모듈

| 모듈 | 경로 | 주요 내용 | 원본 교안 |
|---|---|---|---|
| **GNS3 Rocky Linux 10 이미지 설정 & SSH 키 배포** | [`labs/rocky-image/`](labs/rocky-image/index.html) | VMware/QEMU 권장 사양(`-cpu host`), `Cloud ↔ Ethernet Hub ↔ Rocky Linux 10` 토폴로지(GNS3 VM 필수), 방법 1(`virt-customize` + `setup_rocky_image.sh`), 방법 2(`cloud-init` `seed.iso` + `create_seed_iso.sh`), 방법 3(SSH 인증키 배포 웹 포털 `deploy_ssh_key_portal.sh`), 키 전용 접속 검증 및 트러블슈팅 | `GNS3 Rocky 이미지 설정.pdf` |

---

## 주요 기능

- **실시간 환경 파라미터 커스터마이저**: IP/CIDR, 게이트웨이, DNS, 계정명, QCOW2/ISO 경로, SSH 키 경로·파일명, 웹 포털 포트를 바꾸면 모든 단계별 명령과 3종 완성 스크립트가 즉시 갱신됩니다.
- **입력값 안전 검증**: 잘못된 IPv4/CIDR/포트 또는 셸 메타문자 입력 시 경고를 표시하고 안전한 기본값으로 폴백해 깨진 스크립트 생성을 방지합니다.
- **원클릭 복사 & `.sh` 파일 다운로드**: 모든 명령 블록 복사 버튼과 3종 완성 스크립트(`setup_rocky_image.sh`, `create_seed_iso.sh`, `deploy_ssh_key_portal.sh`) 즉시 다운로드 기능을 제공합니다.
- **SVG 토폴로지 & 진행 체크리스트**: GNS3 VM 서버 지정 규칙을 시각화하고, 8단계 완료 상태를 브라우저 `localStorage`에 저장합니다.

---

## 로컬 실행 및 자동 테스트

```bash
# 1. 로컬 정적 웹 서버로 열기 (브라우저: http://localhost:8080/)
python3.12 -m http.server 8080

# 2. Node 단위 테스트 + 생성 Bash 스크립트 문법(bash -n) + DOM 계약 테스트
node --test tests/*.test.mjs

# 3. 전체 무결성·링크·민감정보·Node 통합 테스트 실행
python3.12 -m unittest discover -s tests -v
```

---

## 새 GNS3 실습 모듈 추가 방법

1. `labs/<new-module>/` 디렉터리에 새 실습 페이지를 추가합니다.
2. `assets/hub.js`의 `LAB_MODULES` 배열에 모듈 메타데이터(`id`, `title`, `summary`, `href`, `storageKey`, `totalSteps`, `sourcePdf`, `tags`)를 등록합니다.
3. `python3.12 -m unittest discover -s tests -v`로 링크·문법·보안 검사를 통과한 뒤 커밋·푸시합니다.
