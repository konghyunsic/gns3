# 임의의 리눅스 서버에 `git clone`으로 배포·구동하기 (`deploy/`)

이 저장소는 별도 빌드나 DB 없이 정적 웹 파일로 구성되어 있어, **Rocky Linux 9/10**, **Ubuntu 22.04/24.04** 등 어떤 리눅스 서버에서도 `git clone` 직후 바로 웹 서비스로 구동할 수 있습니다.

---

## 방법 1. Python 내장 웹서버로 즉시 실행 (테스트·임시 수업 서버)

```bash
git clone https://github.com/konghyunsic/gns3.git
cd gns3
PORT=8080 ./deploy/serve.sh
```

브라우저에서 `http://<서버IP>:8080/` 또는 `http://<서버IP>:8080/labs/rocky-image/`로 접속합니다.

---

## 방법 2. Nginx 정식 웹서버 자동 배포 (운영·수업용 권장)

`deploy/install-nginx.sh`는 Rocky Linux(`dnf`, `firewalld`, SELinux)와 Ubuntu(`apt-get`, `ufw`)를 모두 자동 감지해 설정합니다.
`.git/`, `tests/`, `docs/`, `deploy/`, `textbook/`, `tools/` 경로는 외부에서 `404`로 차단하고, `.mjs` ES 모듈에 `application/javascript` MIME 타입을 명시합니다.

```bash
# 1. 원하는 경로에 저장소 클론
sudo git clone https://github.com/konghyunsic/gns3.git /opt/gns3-web
cd /opt/gns3-web

# 2. (선택) 생성될 Nginx 설정 미리보기 (시스템 변경 없음)
./deploy/install-nginx.sh --port 80 --server-name _ --dry-run

# 3. 실제 Nginx 설치 및 배포
sudo ./deploy/install-nginx.sh --port 80 --server-name _

# 4. 동작 및 보안 차단 확인
curl -I http://127.0.0.1/
curl -I http://127.0.0.1/labs/rocky-image/
curl -I http://127.0.0.1/.git/HEAD        # 404 반환 확인
curl -I http://127.0.0.1/tests/           # 404 반환 확인
```

> **참고**: 포트 80이 이미 다른 사이트에서 사용 중이라면 `--port 8088`처럼 다른 포트를 지정해 충돌 없이 띄울 수 있습니다.

---

## 방법 3. `systemd` 경량 상시 서비스 (Nginx 없이 백그라운드 유지)

```bash
sudo git clone https://github.com/konghyunsic/gns3.git /opt/gns3-web
sed \
  -e 's|__SITE_ROOT__|/opt/gns3-web|g' \
  -e 's|__PORT__|8080|g' \
  -e 's|__HOST__|0.0.0.0|g' \
  /opt/gns3-web/deploy/gns3-web.service.template | sudo tee /etc/systemd/system/gns3-web.service > /dev/null

sudo systemctl daemon-reload
sudo systemctl enable --now gns3-web.service
sudo systemctl status gns3-web.service
```

---

## GitHub 최신 변경 사항 서버 반영 (`git pull`)

```bash
cd /opt/gns3-web
sudo git pull --ff-only origin main
```

정적 HTML/CSS/JS 구조이므로 `git pull` 즉시 새 페이지와 실습 모듈이 반영됩니다.

---

[← 메인 README로 돌아가기](../README.md)
