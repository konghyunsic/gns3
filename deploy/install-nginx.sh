#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TEMPLATE_PATH="${SCRIPT_DIR}/nginx-gns3.conf.template"

SITE_ROOT="${DEFAULT_ROOT}"
PORT="80"
SERVER_NAME="_"
CONF_NAME="gns3-lab.conf"
DRY_RUN="0"

usage() {
    cat <<'EOF'
사용법: sudo ./deploy/install-nginx.sh [옵션]

임의의 Rocky Linux / Ubuntu 서버에 git clone한 GNS3 실습 홈페이지를 Nginx로 배포합니다.

옵션:
  --port <1-65535>          수신 포트 (기본값: 80)
  --server-name <도메인|_>  Nginx server_name (기본값: _)
  --site-root <경로>        저장소 루트 경로 (기본값: 스크립트 상위 폴더)
  --conf-name <파일명.conf> Nginx 설정 파일명 (기본값: gns3-lab.conf)
  --dry-run                 시스템 파일을 수정하지 않고 생성될 Nginx 설정만 출력
  -h, --help                도움말 표시
EOF
}

require_value() {
    if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "[ERROR] ${1} 옵션에는 값이 필요합니다." >&2
        usage >&2
        exit 1
    fi
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --port)
            require_value "$@"
            PORT="$2"
            shift 2
            ;;
        --server-name)
            require_value "$@"
            SERVER_NAME="$2"
            shift 2
            ;;
        --site-root)
            require_value "$@"
            SITE_ROOT="$2"
            shift 2
            ;;
        --conf-name)
            require_value "$@"
            CONF_NAME="$2"
            shift 2
            ;;
        --dry-run)
            DRY_RUN="1"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "[ERROR] 알 수 없는 옵션: $1" >&2
            usage >&2
            exit 1
            ;;
    esac
done

if [[ ! "${PORT}" =~ ^[1-9][0-9]*$ ]] || (( 10#${PORT} < 1 || 10#${PORT} > 65535 )); then
    echo "[ERROR] --port는 앞자리 0 없는 1~65535 사이의 정수여야 합니다: ${PORT}" >&2
    exit 1
fi

if [[ ! "${SERVER_NAME}" =~ ^[A-Za-z0-9._-]+$ ]]; then
    echo "[ERROR] --server-name 형식이 올바르지 않습니다: ${SERVER_NAME}" >&2
    exit 1
fi

if [[ ! "${CONF_NAME}" =~ ^[A-Za-z0-9._-]+\.conf$ ]] || [[ "${CONF_NAME}" == *".."* ]]; then
    echo "[ERROR] --conf-name은 .conf로 끝나는 안전한 파일명이어야 합니다: ${CONF_NAME}" >&2
    exit 1
fi

if [[ ! -d "${SITE_ROOT}" || ! -f "${SITE_ROOT}/index.html" ]]; then
    echo "[ERROR] 지정한 --site-root에 index.html이 없습니다: ${SITE_ROOT}" >&2
    exit 1
fi

if [[ ! -f "${TEMPLATE_PATH}" ]]; then
    echo "[ERROR] Nginx 템플릿을 찾을 수 없습니다: ${TEMPLATE_PATH}" >&2
    exit 1
fi

SITE_ROOT="$(cd "${SITE_ROOT}" && pwd)"

if [[ ! "${SITE_ROOT}" =~ ^/[A-Za-z0-9._/-]+$ ]]; then
    echo "[ERROR] --site-root는 공백·특수문자 없는 절대 경로(/...)여야 합니다: ${SITE_ROOT}" >&2
    exit 1
fi

RENDERED_CONF="$(
    sed \
        -e "s|__PORT__|${PORT}|g" \
        -e "s|__SERVER_NAME__|${SERVER_NAME}|g" \
        -e "s|__SITE_ROOT__|${SITE_ROOT}|g" \
        "${TEMPLATE_PATH}"
)"

if [[ "${DRY_RUN}" == "1" ]]; then
    echo "# [DRY-RUN] Site root: ${SITE_ROOT}"
    echo "# [DRY-RUN] Config name: ${CONF_NAME}"
    printf '%s\n' "${RENDERED_CONF}"
    exit 0
fi

if [[ "$(id -u)" -ne 0 ]]; then
    echo "[ERROR] Nginx 배포는 root 권한(sudo)으로 실행해야 합니다." >&2
    exit 1
fi

# 1. Nginx 설치 확인
if ! command -v nginx >/dev/null 2>&1; then
    echo "[1/5] nginx 설치 중..."
    if command -v dnf >/dev/null 2>&1; then
        dnf install -y nginx
    elif command -v apt-get >/dev/null 2>&1; then
        apt-get update && apt-get install -y nginx
    else
        echo "[ERROR] 지원하지 않는 패키지 관리자입니다. nginx를 수동 설치해 주세요." >&2
        exit 1
    fi
else
    echo "[1/5] 기존 nginx 확인 완료"
fi

# 2. Nginx 설정 파일 배치 (Rocky/RHEL vs Ubuntu/Debian 자동 분기 + 롤백 대비)
echo "[2/5] Nginx 가상호스트 설정 작성 중..."
BACKUP_CONF=""
ENABLED_LINK=""
REMOVED_DEFAULT_TARGET=""

if [[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]]; then
    TARGET_CONF="/etc/nginx/sites-available/${CONF_NAME}"
    ENABLED_LINK="/etc/nginx/sites-enabled/${CONF_NAME}"
    if [[ -f "${TARGET_CONF}" ]]; then
        BACKUP_CONF="${TARGET_CONF}.bak.$(date +%Y%m%d%H%M%S)"
        cp "${TARGET_CONF}" "${BACKUP_CONF}"
    fi
    printf '%s\n' "${RENDERED_CONF}" > "${TARGET_CONF}"
    ln -sfn "${TARGET_CONF}" "${ENABLED_LINK}"
    if [[ "${PORT}" == "80" && "${SERVER_NAME}" == "_" && -L /etc/nginx/sites-enabled/default ]]; then
        REMOVED_DEFAULT_TARGET="$(readlink /etc/nginx/sites-enabled/default)"
        rm -f /etc/nginx/sites-enabled/default
    fi
else
    TARGET_CONF="/etc/nginx/conf.d/${CONF_NAME}"
    if [[ -f "${TARGET_CONF}" ]]; then
        BACKUP_CONF="${TARGET_CONF}.bak.$(date +%Y%m%d%H%M%S)"
        cp "${TARGET_CONF}" "${BACKUP_CONF}"
    fi
    printf '%s\n' "${RENDERED_CONF}" > "${TARGET_CONF}"
    if [[ "${PORT}" == "80" && "${SERVER_NAME}" == "_" && -f /etc/nginx/conf.d/default.conf ]]; then
        echo "[WARN] /etc/nginx/conf.d/default.conf가 존재합니다. 포트 80 기본 페이지가 충돌하면 --port 8080 또는 default.conf 비활성화를 고려하세요." >&2
    fi
fi

rollback_nginx_conf() {
    echo "[ERROR] nginx -t 검증 실패로 설정을 원복합니다." >&2
    if [[ -n "${BACKUP_CONF}" && -f "${BACKUP_CONF}" ]]; then
        mv -f "${BACKUP_CONF}" "${TARGET_CONF}"
    else
        rm -f "${TARGET_CONF}"
        if [[ -n "${ENABLED_LINK}" ]]; then
            rm -f "${ENABLED_LINK}"
        fi
    fi
    if [[ -n "${REMOVED_DEFAULT_TARGET}" ]]; then
        ln -sfn "${REMOVED_DEFAULT_TARGET}" /etc/nginx/sites-enabled/default
    fi
}

# 3. 저장소 내부 읽기 권한 및 SELinux 컨텍스트 적용 (상위 디렉터리 권한은 변경하지 않음)
echo "[3/5] 파일 권한 및 SELinux 컨텍스트 점검 중..."
chmod a+rx "${SITE_ROOT}"
chmod -R a+rX "${SITE_ROOT}/assets" "${SITE_ROOT}/labs" "${SITE_ROOT}/index.html"

WEB_USER=""
for candidate in nginx www-data; do
    if id "${candidate}" >/dev/null 2>&1; then
        WEB_USER="${candidate}"
        break
    fi
done
if [[ -n "${WEB_USER}" ]]; then
    if ! su -s /bin/sh "${WEB_USER}" -c "test -r '${SITE_ROOT}/index.html'" 2>/dev/null; then
        echo "[WARN] ${WEB_USER} 계정이 ${SITE_ROOT}/index.html에 접근할 수 없습니다. /root 또는 개인 홈 디렉터리 대신 /opt/gns3-web 같은 공용 경로에 클론해 주세요." >&2
    fi
fi

if command -v getenforce >/dev/null 2>&1 && [[ "$(getenforce)" != "Disabled" ]]; then
    if command -v chcon >/dev/null 2>&1; then
        chcon -Rt httpd_sys_content_t "${SITE_ROOT}" || true
    fi
    if [[ "${PORT}" != "80" && "${PORT}" != "443" ]] && command -v semanage >/dev/null 2>&1; then
        semanage port -a -t http_port_t -p tcp "${PORT}" 2>/dev/null || semanage port -m -t http_port_t -p tcp "${PORT}" 2>/dev/null || true
    fi
fi

# 4. 방화벽 포트 허용 (firewalld / ufw)
echo "[4/5] 방화벽 포트(${PORT}/tcp) 점검 중..."
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
    firewall-cmd --permanent --add-port="${PORT}/tcp" >/dev/null
    firewall-cmd --reload >/dev/null
elif command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    ufw allow "${PORT}/tcp" >/dev/null
fi

# 5. 설정 검증 및 Nginx 재시작
echo "[5/5] nginx 설정 검증 및 서비스 반영 중..."
if ! nginx -t; then
    rollback_nginx_conf
    exit 1
fi
systemctl enable --now nginx
systemctl reload nginx

HOST_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
HOST_IP="${HOST_IP:-127.0.0.1}"

echo "=========================================================="
echo " GNS3 실습 홈페이지 Nginx 배포 완료!"
echo " - 설정 파일  : ${TARGET_CONF}"
echo " - 웹 루트    : ${SITE_ROOT}"
echo " - 홈페이지   : http://${HOST_IP}:${PORT}/"
echo " - Rocky 실습 : http://${HOST_IP}:${PORT}/labs/rocky-image/"
echo " - 향후 갱신  : cd ${SITE_ROOT} && sudo git pull --ff-only"
echo "=========================================================="
