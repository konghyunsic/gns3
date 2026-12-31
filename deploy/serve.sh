#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8080}"

if [[ ! "${PORT}" =~ ^[1-9][0-9]*$ ]] || (( 10#${PORT} < 1 || 10#${PORT} > 65535 )); then
    echo "[ERROR] PORT는 앞자리 0 없는 1~65535 사이의 정수여야 합니다: ${PORT}" >&2
    exit 1
fi

PYTHON_BIN=""
for candidate in python3.12 python3; do
    if command -v "${candidate}" >/dev/null 2>&1; then
        PYTHON_BIN="${candidate}"
        break
    fi
done

if [[ -z "${PYTHON_BIN}" ]]; then
    echo "[ERROR] python3를 찾을 수 없습니다. 먼저 python3를 설치해 주세요." >&2
    exit 1
fi

echo "=========================================================="
echo " GNS3 실습 홈페이지 실행"
echo " - 웹 루트 : ${SITE_ROOT}"
echo " - 접속 URL: http://${HOST}:${PORT}/"
echo " - 실습 URL: http://${HOST}:${PORT}/labs/rocky-image/"
echo " - 종료    : Ctrl + C"
echo "=========================================================="

exec "${PYTHON_BIN}" -m http.server "${PORT}" --bind "${HOST}" --directory "${SITE_ROOT}"
