#!/bin/bash
set -e

# ==========================================
# 1. 사용자 환경 설정 (172.16.0.12 기준)
# ==========================================
IMG_PATH="/opt/gns3/images/QEMU/Rocky-10-GenericCloud-Base.latest.x86_64.qcow2"
KEY_PATH="/root/.ssh/id_ed25519"

VM_USER="rocky"
STATIC_IP="172.16.0.12/24"
GATEWAY="172.16.0.1"
DNS="8.8.8.8;1.1.1.1;"

# ==========================================
# 2. SSH 키 생성 (기존 키가 없을 경우에만 생성)
# ==========================================
if [ ! -f "${KEY_PATH}" ]; then
    echo "[1/4] SSH 키 생성 중: ${KEY_PATH}"
    mkdir -p "$(dirname "${KEY_PATH}")"
    ssh-keygen -t ed25519 -N "" -f "${KEY_PATH}"
else
    echo "[1/4] 기존 SSH 키 사용: ${KEY_PATH}"
fi

# ==========================================
# 3. QCOW2 이미지 커스터마이징
# ==========================================
echo "[2/4] Rocky 이미지 설정 적용 중..."
sudo virt-customize -a "${IMG_PATH}" \
    --run-command "useradd -m -G wheel ${VM_USER} || true" \
    --run-command "echo '${VM_USER} ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/90-${VM_USER} && chmod 0440 /etc/sudoers.d/90-${VM_USER}" \
    --ssh-inject "${VM_USER}:file:${KEY_PATH}.pub" \
    --ssh-inject "root:file:${KEY_PATH}.pub" \
    --run-command "systemctl enable sshd" \
    --run-command 'printf "PermitRootLogin prohibit-password\nPasswordAuthentication no\nPubkeyAuthentication yes\n" > /etc/ssh/sshd_config.d/99-custom.conf' \
    --run-command 'mkdir -p /etc/cloud/cloud.cfg.d && echo "network: {config: disabled}" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg' \
    --run-command "cat << 'NETEOF' > /etc/NetworkManager/system-connections/static-eth0.nmconnection
[connection]
id=static-eth0
type=ethernet
autoconnect=true

[ipv4]
method=manual
address1=${STATIC_IP},${GATEWAY}
dns=${DNS}

[ipv6]
method=disabled
NETEOF
chmod 600 /etc/NetworkManager/system-connections/static-eth0.nmconnection" \
    --selinux-relabel

# ==========================================
# 4. GNS3용 md5sum 체크섬 갱신
# ==========================================
echo "[3/4] md5sum 체크섬 갱신 중..."
md5sum "${IMG_PATH}" | awk '{print $1}' > "${IMG_PATH}.md5sum"

echo "[4/4] 완료! 접속 명령어: ssh -i ${KEY_PATH} ${VM_USER}@172.16.0.12"
