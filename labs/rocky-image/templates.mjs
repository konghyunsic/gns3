export const DEFAULT_CONFIG = Object.freeze({
  imgPath: '/opt/gns3/images/QEMU/Rocky-10-GenericCloud-Base.latest.x86_64.qcow2',
  isoPath: '/opt/gns3/images/QEMU/seed.iso',
  keyPath: '/root/.ssh/id_ed25519',
  keyName: 'rocky_root_id_ed25519',
  vmUser: 'rocky',
  targetIp: '172.16.0.12',
  prefixLen: '24',
  gateway: '172.16.0.1',
  dns1: '8.8.8.8',
  dns2: '1.1.1.1',
  webPort: '8080',
  labPassword: 'RockyLab!2026',
});

export const CHECKLIST_ITEMS = Object.freeze([
  {
    id: 'env-spec',
    phase: '1단계 · 환경 준비',
    label: 'VMware(GNS3 VM RAM 4096MB+) 및 QEMU Rocky 10(RAM 2048MB+, vCPU 2+, -cpu host) 사양 확인',
  },
  {
    id: 'topology-gns3vm',
    phase: '1단계 · 토폴로지',
    label: 'Cloud · Ethernet Hub · Rocky Linux 10 모든 노드를 Local Server가 아닌 GNS3 VM으로 생성·연결',
  },
  {
    id: 'method-exec',
    phase: '2단계 · 이미지/ISO 준비',
    label: '방법 1(virt-customize) · 방법 2(seed.iso) · 방법 3(SSH 키 포털) 중 선택한 스크립트 실행',
  },
  {
    id: 'md5-refresh',
    phase: '2단계 · 체크섬/마운트',
    label: '.md5sum 갱신 확인 및(seed.iso 방식의 경우) Rocky 템플릿/노드 CD/DVD에 seed.iso 연결',
  },
  {
    id: 'node-redeploy',
    phase: '3단계 · 노드 부팅',
    label: 'GNS3 캔버스에 Rocky 노드를 새로 배치하여 부팅(최초 cloud-init 적용 10~20초 대기)',
  },
  {
    id: 'verify-pw-blocked',
    phase: '4단계 · 보안 검증',
    label: 'ssh -o PubkeyAuthentication=no 로 rocky/root 비밀번호 접속 차단(Permission denied) 확인',
  },
  {
    id: 'verify-key-login',
    phase: '4단계 · 접속 검증',
    label: 'chmod 600 권한 설정 후 SSH 개인키로 rocky 및 root 계정 정상 로그인 확인',
  },
  {
    id: 'portal-stop',
    phase: '5단계 · 마무리',
    label: '(포털 사용 시) 개인키 배포 완료 후 sudo /opt/ssh_key_portal/stop_portal.sh 로 웹서버 종료',
  },
]);

const ABS_PATH_RE = /^\/[A-Za-z0-9._/-]+$/;
const USER_RE = /^[a-z_][a-z0-9_-]{0,31}$/;
const KEY_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SAFE_PASS_RE = /^[!-~]{4,64}$/;
const FORBIDDEN_PASS_CHARS = /['"`$\\;|&<>]/;

function isValidIpv4(value) {
  if (typeof value !== 'string') return false;
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (part.length > 1 && part.startsWith('0')) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

function isValidIntRange(value, min, max) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return false;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max;
}

function isValidAbsPath(value) {
  if (typeof value !== 'string') return false;
  if (!ABS_PATH_RE.test(value)) return false;
  if (value.includes('..')) return false;
  return true;
}

export function normalizeConfig(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const config = { ...DEFAULT_CONFIG };
  const errors = {};

  const read = (key) =>
    input[key] === undefined || input[key] === null
      ? DEFAULT_CONFIG[key]
      : String(input[key]).trim();

  const imgPath = read('imgPath');
  if (isValidAbsPath(imgPath)) {
    config.imgPath = imgPath;
  } else {
    errors.imgPath = 'QCOW2 경로는 공백·특수문자 없는 절대 경로(/...)여야 합니다. 기본값으로 대체했습니다.';
  }

  const isoPath = read('isoPath');
  if (isValidAbsPath(isoPath)) {
    config.isoPath = isoPath;
  } else {
    errors.isoPath = 'seed.iso 경로는 공백·특수문자 없는 절대 경로(/...)여야 합니다. 기본값으로 대체했습니다.';
  }

  const rawKeyPath = read('keyPath');
  const strippedKeyPath = rawKeyPath.endsWith('.pub')
    ? rawKeyPath.slice(0, -4)
    : rawKeyPath;
  if (isValidAbsPath(strippedKeyPath)) {
    config.keyPath = strippedKeyPath;
  } else {
    errors.keyPath = 'SSH 개인키 경로는 공백·특수문자 없는 절대 경로(/...)여야 합니다. 기본값으로 대체했습니다.';
  }

  const keyName = read('keyName');
  if (KEY_NAME_RE.test(keyName) && !keyName.includes('..')) {
    config.keyName = keyName;
  } else {
    errors.keyName = '배포 키 파일명은 영문·숫자로 시작하며 연속 점(..) 없이 영문·숫자·._- 만 사용할 수 있습니다. 기본값으로 대체했습니다.';
  }

  const vmUser = read('vmUser');
  if (USER_RE.test(vmUser)) {
    config.vmUser = vmUser;
  } else {
    errors.vmUser = '계정명은 소문자/밑줄로 시작하는 리눅스 계정 규칙(a-z, 0-9, _, -)을 따라야 합니다. 기본값으로 대체했습니다.';
  }

  const targetIp = read('targetIp');
  if (isValidIpv4(targetIp)) {
    config.targetIp = targetIp;
  } else {
    errors.targetIp = '대상 서버 IP는 올바른 IPv4 형식(예: 172.16.0.12)이어야 합니다. 기본값으로 대체했습니다.';
  }

  const prefixLen = read('prefixLen');
  if (isValidIntRange(prefixLen, 1, 32)) {
    config.prefixLen = String(Number(prefixLen));
  } else {
    errors.prefixLen = '프리픽스(CIDR)는 1~32 사이의 정수여야 합니다. 기본값(24)으로 대체했습니다.';
  }

  const gateway = read('gateway');
  if (isValidIpv4(gateway)) {
    config.gateway = gateway;
  } else {
    errors.gateway = '게이트웨이는 올바른 IPv4 형식(예: 172.16.0.1)이어야 합니다. 기본값으로 대체했습니다.';
  }

  const dns1 = read('dns1');
  if (isValidIpv4(dns1)) {
    config.dns1 = dns1;
  } else {
    errors.dns1 = '기본 DNS는 올바른 IPv4 형식(예: 8.8.8.8)이어야 합니다. 기본값으로 대체했습니다.';
  }

  const dns2 = read('dns2');
  if (dns2 === '') {
    config.dns2 = '';
  } else if (isValidIpv4(dns2)) {
    config.dns2 = dns2;
  } else {
    errors.dns2 = '보조 DNS는 비워 두거나 올바른 IPv4 형식(예: 1.1.1.1)이어야 합니다. 기본값으로 대체했습니다.';
  }

  const webPort = read('webPort');
  if (isValidIntRange(webPort, 1, 65535)) {
    config.webPort = String(Number(webPort));
  } else {
    errors.webPort = '웹 포털 포트는 1~65535 사이의 정수여야 합니다. 기본값(8080)으로 대체했습니다.';
  }

  const labPassword = read('labPassword');
  if (SAFE_PASS_RE.test(labPassword) && !FORBIDDEN_PASS_CHARS.test(labPassword)) {
    config.labPassword = labPassword;
  } else {
    errors.labPassword = '임시 비밀번호는 4~64자 영문·숫자·안전 특수문자만 가능하며 따옴표(\', "), $, `, ;, |, & 등은 사용할 수 없습니다. 기본값으로 대체했습니다.';
  }

  return { config, errors };
}

function formatNmDns(config) {
  return config.dns2 ? `${config.dns1};${config.dns2};` : `${config.dns1};`;
}

export function buildSnippets(rawConfig) {
  const { config: c } = normalizeConfig(rawConfig);
  const cidr = `${c.targetIp}/${c.prefixLen}`;
  const nmDns = formatNmDns(c);

  return {
    m1_install: `sudo apt update && sudo apt install -y libguestfs-tools`,

    m1_basic_pw: `# 원본 이미지에 root 및 ${c.vmUser} 임시 비밀번호 설정 (격리 실습 전용)
sudo virt-customize -a ${c.imgPath} \\
  --root-password 'password:${c.labPassword}' \\
  --run-command 'useradd -m -G wheel ${c.vmUser} || true' \\
  --password '${c.vmUser}:password:${c.labPassword}'`,

    m1_md5sum: `md5sum ${c.imgPath} | awk '{print $1}' > ${c.imgPath}.md5sum`,

    m1_sudo_pw_ssh: `sudo virt-customize -a ${c.imgPath} \\
  --root-password 'password:${c.labPassword}' \\
  --run-command 'useradd -m -G wheel ${c.vmUser} || true' \\
  --password '${c.vmUser}:password:${c.labPassword}' \\
  --run-command 'echo "${c.vmUser} ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/90-${c.vmUser} && chmod 0440 /etc/sudoers.d/90-${c.vmUser}' \\
  --run-command 'printf "PermitRootLogin yes\\nPasswordAuthentication yes\\n" > /etc/ssh/sshd_config.d/99-custom.conf' \\
  --selinux-relabel`,

    m1_keygen: `ssh-keygen -t ed25519 -N "" -f ${c.keyPath}`,

    m1_key_only: `sudo virt-customize -a ${c.imgPath} \\
  --run-command 'useradd -m -G wheel ${c.vmUser} || true' \\
  --run-command 'echo "${c.vmUser} ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/90-${c.vmUser} && chmod 0440 /etc/sudoers.d/90-${c.vmUser}' \\
  --ssh-inject ${c.vmUser}:file:${c.keyPath}.pub \\
  --ssh-inject root:file:${c.keyPath}.pub \\
  --run-command 'systemctl enable sshd' \\
  --run-command 'printf "PermitRootLogin prohibit-password\\nPasswordAuthentication no\\nPubkeyAuthentication yes\\n" > /etc/ssh/sshd_config.d/99-custom.conf' \\
  --selinux-relabel`,

    m1_ssh_connect: `ssh -i ${c.keyPath} ${c.vmUser}@${c.targetIp}`,

    m1_dhcp: `sudo virt-customize -a ${c.imgPath} \\
  --run-command 'cat << "EOF" > /etc/NetworkManager/system-connections/dhcp-eth0.nmconnection
[connection]
id=dhcp-eth0
type=ethernet
autoconnect=true

[ipv4]
method=auto

[ipv6]
method=disabled
EOF
chmod 600 /etc/NetworkManager/system-connections/dhcp-eth0.nmconnection' \\
  --selinux-relabel`,

    m1_static: `sudo virt-customize -a ${c.imgPath} \\
  --run-command 'cat << "EOF" > /etc/NetworkManager/system-connections/static-eth0.nmconnection
[connection]
id=static-eth0
type=ethernet
autoconnect=true

[ipv4]
method=manual
address1=${cidr},${c.gateway}
dns=${nmDns}

[ipv6]
method=disabled
EOF
chmod 600 /etc/NetworkManager/system-connections/static-eth0.nmconnection' \\
  --selinux-relabel`,

    m1_disable_cloud_net: `--run-command 'mkdir -p /etc/cloud/cloud.cfg.d && echo "network: {config: disabled}" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg'`,

    m2_basic_pw: `touch meta-data
cat << 'EOF' > user-data
#cloud-config
users:
  - name: ${c.vmUser}
    sudo: ALL=(ALL) NOPASSWD:ALL
    lock_passwd: false
    plain_text_passwd: '${c.labPassword}'
ssh_pwauth: true
EOF

cloud-localds seed.iso user-data meta-data`,

    m2_ssh_connect: `ssh -i ${c.keyPath} ${c.vmUser}@${c.targetIp}`,

    m3_run_portal: `chmod +x deploy_ssh_key_portal.sh
sudo ./deploy_ssh_key_portal.sh`,

    m3_live_apply: `curl -fsSL http://<GNS3_VM_IP>:${c.webPort}/apply_ssh_key_from_web.sh | sudo bash`,

    m3_stop_portal: `sudo /opt/ssh_key_portal/stop_portal.sh`,

    verify_block: `# 1) 인증키 없이 접속 시도 → Permission denied (publickey) 출력되면 정상 차단
ssh -o PubkeyAuthentication=no ${c.vmUser}@${c.targetIp}
ssh -o PubkeyAuthentication=no root@${c.targetIp}`,

    verify_allow: `# 2) 다운로드한 인증키로 접속 시도 → 두 계정 모두 정상 로그인
chmod 600 ${c.keyName}
ssh -i ./${c.keyName} ${c.vmUser}@${c.targetIp}
ssh -i ./${c.keyName} root@${c.targetIp}`,
  };
}

function buildSetupRockyScript(c) {
  const cidr = `${c.targetIp}/${c.prefixLen}`;
  const nmDns = formatNmDns(c);

  return `#!/bin/bash
set -e

# ==========================================
# 1. 사용자 환경 설정 (${c.targetIp} 기준)
# ==========================================
IMG_PATH="${c.imgPath}"
KEY_PATH="${c.keyPath}"

VM_USER="${c.vmUser}"
STATIC_IP="${cidr}"
GATEWAY="${c.gateway}"
DNS="${nmDns}"

# ==========================================
# 2. SSH 키 생성 (기존 키가 없을 경우에만 생성)
# ==========================================
if [ ! -f "\${KEY_PATH}" ]; then
    echo "[1/4] SSH 키 생성 중: \${KEY_PATH}"
    mkdir -p "$(dirname "\${KEY_PATH}")"
    ssh-keygen -t ed25519 -N "" -f "\${KEY_PATH}"
else
    echo "[1/4] 기존 SSH 키 사용: \${KEY_PATH}"
fi

# ==========================================
# 3. QCOW2 이미지 커스터마이징
# ==========================================
echo "[2/4] Rocky 이미지 설정 적용 중..."
sudo virt-customize -a "\${IMG_PATH}" \\
    --run-command "useradd -m -G wheel \${VM_USER} || true" \\
    --run-command "echo '\${VM_USER} ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/90-\${VM_USER} && chmod 0440 /etc/sudoers.d/90-\${VM_USER}" \\
    --ssh-inject "\${VM_USER}:file:\${KEY_PATH}.pub" \\
    --ssh-inject "root:file:\${KEY_PATH}.pub" \\
    --run-command "systemctl enable sshd" \\
    --run-command 'printf "PermitRootLogin prohibit-password\\nPasswordAuthentication no\\nPubkeyAuthentication yes\\n" > /etc/ssh/sshd_config.d/99-custom.conf' \\
    --run-command 'mkdir -p /etc/cloud/cloud.cfg.d && echo "network: {config: disabled}" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg' \\
    --run-command "cat << 'NETEOF' > /etc/NetworkManager/system-connections/static-eth0.nmconnection
[connection]
id=static-eth0
type=ethernet
autoconnect=true

[ipv4]
method=manual
address1=\${STATIC_IP},\${GATEWAY}
dns=\${DNS}

[ipv6]
method=disabled
NETEOF
chmod 600 /etc/NetworkManager/system-connections/static-eth0.nmconnection" \\
    --selinux-relabel

# ==========================================
# 4. GNS3용 md5sum 체크섬 갱신
# ==========================================
echo "[3/4] md5sum 체크섬 갱신 중..."
md5sum "\${IMG_PATH}" | awk '{print $1}' > "\${IMG_PATH}.md5sum"

echo "[4/4] 완료! 접속 명령어: ssh -i \${KEY_PATH} \${VM_USER}@${c.targetIp}"
`;
}

function buildCreateSeedIsoScript(c) {
  const cidr = `${c.targetIp}/${c.prefixLen}`;
  const dns2VarLine = c.dns2 ? `\nDNS2="${c.dns2}"` : '';
  const dns2YamlLine = c.dns2 ? `\n        - \${DNS2}` : '';

  return `#!/bin/bash
set -e

# ==========================================
# 1. 사용자 환경 설정 (${c.targetIp} 기준)
# ==========================================
ISO_PATH="${c.isoPath}"
KEY_PATH="${c.keyPath}"

VM_USER="${c.vmUser}"
STATIC_IP="${cidr}"
GATEWAY="${c.gateway}"
DNS1="${c.dns1}"${dns2VarLine}

# ==========================================
# 2. 필수 패키지 및 SSH 키 확인/생성
# ==========================================
if ! command -v cloud-localds &> /dev/null; then
    echo "[1/4] cloud-image-utils 설치 중..."
    sudo apt-get update && sudo apt-get install -y cloud-image-utils
fi

if [ ! -f "\${KEY_PATH}" ]; then
    echo "[1/4] SSH 키 생성 중: \${KEY_PATH}"
    mkdir -p "$(dirname "\${KEY_PATH}")"
    ssh-keygen -t ed25519 -N "" -f "\${KEY_PATH}"
else
    echo "[1/4] 기존 SSH 키 사용: \${KEY_PATH}"
fi

PUB_KEY=$(cat "\${KEY_PATH}.pub")

# ==========================================
# 3. cloud-init 설정 파일 작성 (user-data, meta-data, network-config)
# ==========================================
echo "[2/4] cloud-init 설정 파일 생성 중..."
WORK_DIR=$(mktemp -d)
cd "\${WORK_DIR}"

cat << EOF_META > meta-data
instance-id: rocky-gns3-01
local-hostname: rocky10
EOF_META

cat << EOF_USER > user-data
#cloud-config
users:
  - name: \${VM_USER}
    groups: wheel
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    lock_passwd: true
    ssh_authorized_keys:
      - \${PUB_KEY}
  - name: root
    lock_passwd: true
    ssh_authorized_keys:
      - \${PUB_KEY}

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
      - \${STATIC_IP}
    routes:
      - to: default
        via: \${GATEWAY}
    nameservers:
      addresses:
        - \${DNS1}${dns2YamlLine}
EOF_NET

# ==========================================
# 4. seed.iso 빌드 및 GNS3 md5sum 갱신
# ==========================================
echo "[3/4] seed.iso 생성 중: \${ISO_PATH}"
sudo cloud-localds -v --network-config=network-config "\${ISO_PATH}" user-data meta-data
sudo md5sum "\${ISO_PATH}" | awk '{print $1}' > "\${ISO_PATH}.md5sum"

rm -rf "\${WORK_DIR}"
echo "[4/4] 완료! GNS3 CD/DVD에 \${ISO_PATH} 를 연결한 뒤 부팅하세요."
`;
}

function buildDeployPortalScript(c) {
  const dns2VarLine = c.dns2 ? `\nDNS2="${c.dns2}"` : '';
  const dns2YamlLine = c.dns2 ? `\n        - \${DNS2}` : '';

  return `#!/bin/bash
set -e

# ==========================================================
# 1. 환경 변수 설정
# ==========================================================
PORTAL_DIR="/opt/ssh_key_portal"
KEY_DIR="\${PORTAL_DIR}/keys"
WEB_DIR="\${PORTAL_DIR}/www"
PID_FILE="\${PORTAL_DIR}/server.pid"

ISO_PATH="${c.isoPath}"
KEY_NAME="${c.keyName}"
WEB_PORT="${c.webPort}"

VM_USER="${c.vmUser}"
TARGET_IP="${c.targetIp}"
STATIC_IP="\${TARGET_IP}/${c.prefixLen}"
GATEWAY="${c.gateway}"
DNS1="${c.dns1}"${dns2VarLine}

HOST_IP=$(hostname -I | awk '{print $1}')
HOST_IP=\${HOST_IP:-"127.0.0.1"}

# ==========================================================
# 2. 필수 패키지 및 디렉터리 준비
# ==========================================================
echo "[1/6] 필수 패키지 및 작업 디렉터리 확인 중..."
if ! command -v cloud-localds &> /dev/null; then
    sudo apt-get update && sudo apt-get install -y cloud-image-utils
fi

if ! command -v python3 &> /dev/null; then
    sudo apt-get update && sudo apt-get install -y python3
fi

sudo mkdir -p "\${KEY_DIR}" "\${WEB_DIR}" "$(dirname "\${ISO_PATH}")"
sudo chmod 700 "\${KEY_DIR}"

# ==========================================================
# 3. SSH 인증키 쌍 생성 (기존 키가 없으면 새로 생성)
# ==========================================================
if [ ! -f "\${KEY_DIR}/\${KEY_NAME}" ]; then
    echo "[2/6] SSH ed25519 키 쌍 생성 중..."
    sudo ssh-keygen -t ed25519 -N "" -C "gns3-rocky-root-only" -f "\${KEY_DIR}/\${KEY_NAME}"
else
    echo "[2/6] 기존 SSH 키 사용: \${KEY_DIR}/\${KEY_NAME}"
fi

PUB_KEY=$(sudo cat "\${KEY_DIR}/\${KEY_NAME}.pub")

# 웹 배포용 디렉터리에 키 복사 (웹서버 읽기 권한 부여)
sudo cp "\${KEY_DIR}/\${KEY_NAME}" "\${WEB_DIR}/\${KEY_NAME}"
sudo cp "\${KEY_DIR}/\${KEY_NAME}.pub" "\${WEB_DIR}/\${KEY_NAME}.pub"
sudo chmod 644 "\${WEB_DIR}/\${KEY_NAME}" "\${WEB_DIR}/\${KEY_NAME}.pub"

# ==========================================================
# 4. GNS3 Rocky Linux 10용 cloud-init seed.iso 생성
#    (root, ${c.vmUser} 계정 모두 해당 키로만 접속 허용)
# ==========================================================
echo "[3/6] cloud-init seed.iso 생성 중..."
WORK_DIR=$(mktemp -d)
cd "\${WORK_DIR}"

cat << EOF_META > meta-data
instance-id: rocky-gns3-keyonly-01
local-hostname: rocky10
EOF_META

cat << EOF_USER > user-data
#cloud-config
users:
  - name: \${VM_USER}
    groups: wheel
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    lock_passwd: true
    ssh_authorized_keys:
      - \${PUB_KEY}
  - name: root
    lock_passwd: true
    ssh_authorized_keys:
      - \${PUB_KEY}

ssh_pwauth: false
disable_root: false

write_files:
  - path: /etc/ssh/sshd_config.d/99-key-only.conf
    permissions: '0644'
    content: |
      PermitRootLogin prohibit-password
      PasswordAuthentication no
      KbdInteractiveAuthentication no
      ChallengeResponseAuthentication no
      PubkeyAuthentication yes
      AuthorizedKeysFile .ssh/authorized_keys

runcmd:
  - systemctl enable --now sshd
  - sshd -t && (systemctl reload sshd || systemctl restart sshd)
EOF_USER

cat << EOF_NET > network-config
version: 2
ethernets:
  eth0:
    match:
      name: "e*"
    dhcp4: false
    addresses:
      - \${STATIC_IP}
    routes:
      - to: default
        via: \${GATEWAY}
    nameservers:
      addresses:
        - \${DNS1}${dns2YamlLine}
EOF_NET

sudo cloud-localds -v --network-config=network-config "\${ISO_PATH}" user-data meta-data
sudo md5sum "\${ISO_PATH}" | awk '{print $1}' | sudo tee "\${ISO_PATH}.md5sum" > /dev/null
rm -rf "\${WORK_DIR}"

# ==========================================================
# 5. 이미 실행 중인 Rocky 서버용 키 다운로드 및 적용 스크립트 생성
# ==========================================================
echo "[4/6] 라이브 Rocky 서버 적용 스크립트 생성 중..."
sudo tee "\${WEB_DIR}/apply_ssh_key_from_web.sh" > /dev/null << EOF_APPLY
#!/bin/bash
set -e

KEY_URL="http://\${HOST_IP}:\${WEB_PORT}/\${KEY_NAME}.pub"
VM_USER="\${VM_USER}"

echo "[1/4] 웹페이지에서 공개키 다운로드 중: \\\${KEY_URL}"
PUB_KEY=\\\$(curl -fsSL "\\\${KEY_URL}")
if [ -z "\\\${PUB_KEY}" ]; then
    echo "오류: 공개키를 다운로드하지 못했습니다."
    exit 1
fi

echo "[2/4] \\\${VM_USER} 및 root 계정 authorized_keys 설정 중..."
if ! id "\\\${VM_USER}" &>/dev/null; then
    useradd -m -G wheel -s /bin/bash "\\\${VM_USER}"
fi
echo "\\\${VM_USER} ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-\\\${VM_USER}"
chmod 0440 "/etc/sudoers.d/90-\\\${VM_USER}"

# root 계정 키 적용 (기존 키 덮어쓰기하여 해당 키로만 접속 허용)
mkdir -p /root/.ssh
chmod 700 /root/.ssh
printf "%s\\n" "\\\${PUB_KEY}" > /root/.ssh/authorized_keys
chmod 600 /root/.ssh/authorized_keys
chown -R root:root /root/.ssh

# \${VM_USER} 계정 키 적용 (기존 키 덮어쓰기하여 해당 키로만 접속 허용)
mkdir -p "/home/\\\${VM_USER}/.ssh"
chmod 700 "/home/\\\${VM_USER}/.ssh"
printf "%s\\n" "\\\${PUB_KEY}" > "/home/\\\${VM_USER}/.ssh/authorized_keys"
chmod 600 "/home/\\\${VM_USER}/.ssh/authorized_keys"
chown -R "\\\${VM_USER}:\\\${VM_USER}" "/home/\\\${VM_USER}/.ssh"

# SELinux 컨텍스트 복구 (Rocky Linux 필수)
if command -v restorecon &>/dev/null; then
    restorecon -Rv /root/.ssh "/home/\\\${VM_USER}/.ssh" >/dev/null 2>&1 || true
fi

echo "[3/4] SSH 키 전용 접속 정책 적용 중 (비밀번호 로그인 차단)..."
mkdir -p /etc/ssh/sshd_config.d
cat << 'SSHCONF' > /etc/ssh/sshd_config.d/99-key-only.conf
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PubkeyAuthentication yes
AuthorizedKeysFile .ssh/authorized_keys
SSHCONF
chmod 644 /etc/ssh/sshd_config.d/99-key-only.conf

echo "[4/4] SSH 설정 검증 및 서비스 재시작..."
sshd -t
systemctl enable --now sshd
systemctl reload sshd || systemctl restart sshd

echo "완료! 이제 다운로드한 인증키로만 root 및 \\\${VM_USER} 계정 접속이 가능합니다."
EOF_APPLY
sudo chmod 644 "\${WEB_DIR}/apply_ssh_key_from_web.sh"

# ==========================================================
# 6. 글래스모피즘/뉴모피즘 SSH 키 배포 웹페이지 생성
# ==========================================================
echo "[5/6] SSH 인증키 배포 웹페이지 생성 중..."
sudo tee "\${WEB_DIR}/index.html" > /dev/null << EOF_HTML
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Rocky Linux 10 SSH 인증키 배포 포털</title>
  <style>
    :root {
      --bg-grad: linear-gradient(135deg, #e0eafc 0%, #cfdef3 50%, #e2ebf0 100%);
      --glass-bg: rgba(255, 255, 255, 0.58);
      --glass-border: rgba(255, 255, 255, 0.85);
      --neu-shadow: 12px 12px 28px rgba(163, 177, 198, 0.45), -12px -12px 28px rgba(255, 255, 255, 0.85);
      --neu-inset: inset 4px 4px 10px rgba(163, 177, 198, 0.35), inset -4px -4px 10px rgba(255, 255, 255, 0.9);
      --primary-grad: linear-gradient(135deg, #2563eb 0%, #0d9488 100%);
      --secondary-grad: linear-gradient(135deg, #475569 0%, #1e293b 100%);
      --text-main: #1e293b;
      --text-sub: #475569;
      --accent: #0f766e;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg-grad);
      color: var(--text-main);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 16px;
      position: relative;
      overflow-x: hidden;
    }

    body::before, body::after {
      content: "";
      position: fixed;
      border-radius: 50%;
      filter: blur(80px);
      z-index: 0;
      opacity: 0.55;
    }

    body::before {
      width: 380px; height: 380px;
      background: linear-gradient(135deg, #60a5fa, #34d399);
      top: -90px; left: -90px;
    }

    body::after {
      width: 420px; height: 420px;
      background: linear-gradient(135deg, #818cf8, #2dd4bf);
      bottom: -120px; right: -100px;
    }

    .container {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 860px;
      background: var(--glass-bg);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1.5px solid var(--glass-border);
      border-radius: 28px;
      box-shadow: var(--neu-shadow);
      padding: 36px;
    }

    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 16px;
      margin-bottom: 28px;
    }

    .title-group h1 {
      font-size: 1.75rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      background: var(--primary-grad);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 6px;
    }

    .title-group p { font-size: 0.95rem; color: var(--text-sub); }

    .badge {
      padding: 8px 16px;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--accent);
      background: rgba(255, 255, 255, 0.72);
      box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.35), -4px -4px 10px rgba(255, 255, 255, 0.9);
      border: 1px solid rgba(13, 148, 136, 0.2);
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      margin-bottom: 28px;
    }

    .info-card {
      background: rgba(255, 255, 255, 0.65);
      border-radius: 18px;
      padding: 16px 18px;
      border: 1px solid var(--glass-border);
      box-shadow: 6px 6px 16px rgba(163, 177, 198, 0.28), -6px -6px 16px rgba(255, 255, 255, 0.8);
    }

    .info-card span {
      display: block;
      font-size: 0.78rem;
      color: var(--text-sub);
      margin-bottom: 4px;
      font-weight: 600;
    }

    .info-card strong { font-size: 1.02rem; color: var(--text-main); }

    .actions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 28px;
    }

    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 15px 20px;
      border-radius: 16px;
      text-decoration: none;
      font-weight: 700;
      font-size: 0.95rem;
      color: #ffffff;
      background: var(--primary-grad);
      box-shadow: 8px 8px 18px rgba(37, 99, 235, 0.25), -4px -4px 12px rgba(255, 255, 255, 0.7);
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }

    .btn.secondary {
      background: var(--secondary-grad);
      box-shadow: 8px 8px 18px rgba(30, 41, 59, 0.22), -4px -4px 12px rgba(255, 255, 255, 0.7);
    }

    .btn:hover {
      transform: translateY(-2px);
      box-shadow: 10px 12px 24px rgba(37, 99, 235, 0.32), -4px -4px 12px rgba(255, 255, 255, 0.85);
    }

    .section { margin-bottom: 22px; }
    .section h2 { font-size: 1.02rem; font-weight: 700; margin-bottom: 10px; color: var(--text-main); }

    .code-box {
      position: relative;
      background: rgba(241, 245, 249, 0.78);
      border-radius: 16px;
      padding: 16px 86px 16px 18px;
      box-shadow: var(--neu-inset);
      font-family: 'JetBrains Mono', 'Fira Code', Consolas, monospace;
      font-size: 0.85rem;
      line-height: 1.65;
      color: #0f172a;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .copy-btn {
      position: absolute;
      top: 12px;
      right: 12px;
      border: none;
      border-radius: 10px;
      padding: 7px 12px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      color: #1e293b;
      background: rgba(255, 255, 255, 0.9);
      box-shadow: 3px 3px 8px rgba(148, 163, 184, 0.35), -2px -2px 6px rgba(255, 255, 255, 0.9);
      transition: all 0.15s ease;
    }

    .copy-btn:hover { background: #2563eb; color: #ffffff; }

    .notice {
      margin-top: 20px;
      padding: 14px 18px;
      border-radius: 14px;
      background: rgba(254, 243, 199, 0.65);
      border: 1px solid rgba(245, 158, 11, 0.35);
      font-size: 0.86rem;
      color: #92400e;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <main class="container">
    <div class="header">
      <div class="title-group">
        <h1>SSH 인증키 배포 포털</h1>
        <p>Rocky Linux 10 (root / \${VM_USER} 공용 · 비밀번호 로그인 차단)</p>
      </div>
      <div class="badge">ED25519 Key-Only Access</div>
    </div>

    <div class="info-grid">
      <div class="info-card">
        <span>대상 서버 IP</span>
        <strong>\${TARGET_IP}</strong>
      </div>
      <div class="info-card">
        <span>허용 계정</span>
        <strong>root / \${VM_USER}</strong>
      </div>
      <div class="info-card">
        <span>인증 방식</span>
        <strong>SSH 공개키 전용</strong>
      </div>
    </div>

    <div class="actions">
      <a class="btn" href="/\${KEY_NAME}" download="\${KEY_NAME}">개인키 다운로드 (\${KEY_NAME})</a>
      <a class="btn secondary" href="/\${KEY_NAME}.pub" download="\${KEY_NAME}.pub">공개키 다운로드 (.pub)</a>
      <a class="btn secondary" href="/apply_ssh_key_from_web.sh" download="apply_ssh_key_from_web.sh">서버 적용 스크립트 (.sh)</a>
    </div>

    <div class="section">
      <h2>1. Linux / macOS 클라이언트 다운로드 및 접속</h2>
      <div class="code-box" id="cmd-linux"></div>
    </div>

    <div class="section">
      <h2>2. Windows PowerShell 클라이언트 다운로드 및 접속</h2>
      <div class="code-box" id="cmd-win"></div>
    </div>

    <div class="section">
      <h2>3. 실행 중인 Rocky 서버에서 공개키 다운로드 및 키 전용 잠금 적용</h2>
      <div class="code-box" id="cmd-server"></div>
    </div>

    <div class="notice">
      <strong>보안 안내:</strong> 실습 인원이 개인키 다운로드를 완료하면 GNS3 VM에서 <code>sudo /opt/ssh_key_portal/stop_portal.sh</code>를 실행해 배포 웹서버를 중지하세요.
    </div>
  </main>

  <script>
    const origin = window.location.origin;
    const keyName = "\${KEY_NAME}";
    const winKey = ".\\\\\\\\" + keyName;
    const targetIp = "\${TARGET_IP}";
    const vmUser = "\${VM_USER}";

    const snippets = {
      "cmd-linux": [
        \\\`curl -fsSLO \\\${origin}/\\\${keyName} && chmod 600 \\\${keyName}\\\`,
        \\\`# \\\${vmUser} 계정 접속\\\`,
        \\\`ssh -i ./\\\${keyName} \\\${vmUser}@\\\${targetIp}\\\`,
        \\\`# root 계정 접속\\\`,
        \\\`ssh -i ./\\\${keyName} root@\\\${targetIp}\\\`
      ].join("\\\\n"),
      "cmd-win": [
        \\\`Invoke-WebRequest -Uri "\\\${origin}/\\\${keyName}" -OutFile "\\\${winKey}"\\\`,
        \\\`icacls "\\\${winKey}" /inheritance:r /grant:r "\\\$env:USERNAME:R"\\\`,
        \\\`ssh -i \\\${winKey} \\\${vmUser}@\\\${targetIp}\\\`,
        \\\`ssh -i \\\${winKey} root@\\\${targetIp}\\\`
      ].join("\\\\n"),
      "cmd-server": \\\`curl -fsSL \\\${origin}/apply_ssh_key_from_web.sh | sudo bash\\\`
    };

    Object.entries(snippets).forEach(([id, text]) => {
      const box = document.getElementById(id);
      box.textContent = text;
      const btn = document.createElement("button");
      btn.className = "copy-btn";
      btn.textContent = "복사";
      btn.onclick = async () => {
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            throw new Error("Clipboard API unavailable");
          }
        } catch {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.opacity = "0";
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          area.remove();
        }
        btn.textContent = "복사됨";
        setTimeout(() => (btn.textContent = "복사"), 1500);
      };
      box.appendChild(btn);
    });
  </script>
</body>
</html>
EOF_HTML
sudo chmod 644 "\${WEB_DIR}/index.html"

# ==========================================================
# 7. 배포 웹서버 시작 및 중지 스크립트 생성
# ==========================================================
echo "[6/6] 배포 웹서버 시작 중 (포트 \${WEB_PORT})..."
if [ -f "\${PID_FILE}" ]; then
    OLD_PID=$(cat "\${PID_FILE}")
    sudo kill "\${OLD_PID}" 2>/dev/null || true
    sudo rm -f "\${PID_FILE}"
fi

sudo tee "\${PORTAL_DIR}/stop_portal.sh" > /dev/null << EOF_STOP
#!/bin/bash
if [ -f "\${PID_FILE}" ]; then
    kill "\\\$(cat "\${PID_FILE}")" 2>/dev/null || true
    rm -f "\${PID_FILE}"
    echo "SSH 키 배포 웹서버가 중지되었습니다."
else
    echo "실행 중인 배포 웹서버 PID 파일이 없습니다."
fi
EOF_STOP
sudo chmod +x "\${PORTAL_DIR}/stop_portal.sh"

nohup python3 -m http.server "\${WEB_PORT}" --bind 0.0.0.0 --directory "\${WEB_DIR}" \\
    > "\${PORTAL_DIR}/web.log" 2>&1 &
echo $! | sudo tee "\${PID_FILE}" > /dev/null

echo "=========================================================="
echo " 배포 포털 구축 완료!"
echo " - 웹페이지 주소 : http://\${HOST_IP}:\${WEB_PORT}"
echo " - seed.iso 경로 : \${ISO_PATH}"
echo " - 서버 중지     : sudo \${PORTAL_DIR}/stop_portal.sh"
echo "=========================================================="
`;
}

export function buildScripts(rawConfig) {
  const { config: c } = normalizeConfig(rawConfig);
  return {
    'setup_rocky_image.sh': buildSetupRockyScript(c),
    'create_seed_iso.sh': buildCreateSeedIsoScript(c),
    'deploy_ssh_key_portal.sh': buildDeployPortalScript(c),
  };
}
