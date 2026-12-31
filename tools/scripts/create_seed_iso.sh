#!/bin/bash
set -e

# ==========================================
# 1. 사용자 환경 설정 (172.16.0.12 기준)
# ==========================================
ISO_PATH="/opt/gns3/images/QEMU/seed.iso"
KEY_PATH="/root/.ssh/id_ed25519"

VM_USER="rocky"
STATIC_IP="172.16.0.12/24"
GATEWAY="172.16.0.1"
DNS1="8.8.8.8"
DNS2="1.1.1.1"

# ==========================================
# 2. 필수 패키지 및 SSH 키 확인/생성
# ==========================================
if ! command -v cloud-localds &> /dev/null; then
    echo "[1/4] cloud-image-utils 설치 중..."
    sudo apt-get update && sudo apt-get install -y cloud-image-utils
fi

if [ ! -f "${KEY_PATH}" ]; then
    echo "[1/4] SSH 키 생성 중: ${KEY_PATH}"
    mkdir -p "$(dirname "${KEY_PATH}")"
    ssh-keygen -t ed25519 -N "" -f "${KEY_PATH}"
else
    echo "[1/4] 기존 SSH 키 사용: ${KEY_PATH}"
fi

PUB_KEY=$(cat "${KEY_PATH}.pub")

# ==========================================
# 3. cloud-init 설정 파일 작성 (user-data, meta-data, network-config)
# ==========================================
echo "[2/4] cloud-init 설정 파일 생성 중..."
WORK_DIR=$(mktemp -d)
cd "${WORK_DIR}"

cat << EOF_META > meta-data
instance-id: rocky-gns3-01
local-hostname: rocky10
EOF_META

cat << EOF_USER > user-data
#cloud-config
users:
  - name: ${VM_USER}
    groups: wheel
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    lock_passwd: true
    ssh_authorized_keys:
      - ${PUB_KEY}
  - name: root
    lock_passwd: true
    ssh_authorized_keys:
      - ${PUB_KEY}

ssh_pwauth: false
disable_root: false

write_files:
  - path: /etc/ssh/sshd_config.d/99-custom.conf
    permissions: '0644'
    content: |
      PermitRootLogin prohibit-password
      PasswordAuthentication no
      PubkeyAuthentication yes

runcmd:
  - systemctl enable --now sshd
  - systemctl reload sshd || systemctl restart sshd
EOF_USER

cat << EOF_NET > network-config
version: 2
ethernets:
  eth0:
    match:
      name: "e*"
    dhcp4: false
    addresses:
      - ${STATIC_IP}
    routes:
      - to: default
        via: ${GATEWAY}
    nameservers:
      addresses:
        - ${DNS1}
        - ${DNS2}
EOF_NET

# ==========================================
# 4. seed.iso 빌드 및 GNS3 md5sum 갱신
# ==========================================
echo "[3/4] seed.iso 생성 중: ${ISO_PATH}"
sudo cloud-localds -v --network-config=network-config "${ISO_PATH}" user-data meta-data
sudo md5sum "${ISO_PATH}" | awk '{print $1}' > "${ISO_PATH}.md5sum"

rm -rf "${WORK_DIR}"
echo "[4/4] 완료! GNS3 CD/DVD에 ${ISO_PATH} 를 연결한 뒤 부팅하세요."
