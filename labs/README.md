# GNS3 인터랙티브 웹 실습 앱 (`labs/`)

브라우저에서 추가 설치 없이 GNS3 VM 환경 구성, Rocky Linux 10 이미지 커스터마이징, `cloud-init` `seed.iso` 빌드, SSH 인증키 배포 웹 포털 구축을 따라 할 수 있는 정적 웹 실습 앱 모음입니다.

## 통합 포털

- 루트 홈페이지: [`index.html`](../index.html)
- 실습 목록 포털: [`labs/index.html`](index.html)

## 수록 실습 앱

| 폴더 | 주제 | 바로 열기 | 단위 테스트 |
|---|---|---|---|
| `rocky-image/` | GNS3 Rocky Linux 10 이미지 설정 & SSH 키 배포 | [`labs/rocky-image/index.html`](rocky-image/index.html) | `node --test tests/*.test.mjs` |

## 로컬에서 실행하기

```bash
# 저장소 루트에서 실행 (권장 — 홈페이지 및 labs/ 모두 서빙)
python3 -m http.server 8080
# 브라우저 접속:
#   http://localhost:8080/                    (홈페이지)
#   http://localhost:8080/labs/               (실습 목록 포털)
#   http://localhost:8080/labs/rocky-image/   (Rocky Linux 10 실습)
```

---

[← 메인 README로 돌아가기](../README.md)
