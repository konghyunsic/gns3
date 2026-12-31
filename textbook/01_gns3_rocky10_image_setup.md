# 01장. GNS3 Rocky Linux 10 클라우드 이미지 커스터마이징 및 SSH 키 배포

> **연계 실습**: [인터랙티브 Rocky 10 실습 페이지](../labs/rocky-image/index.html) · [실행 스크립트 모음](../tools/README.md) · 원본 교안 `GNS3 Rocky 이미지 설정.pdf`

---

## 학습 목표

1. VMware(GNS3 VM)와 QEMU(Rocky Linux 10)의 최소 권장 사양과 `-cpu host` 옵션이 필요한 이유를 설명할 수 있다.
2. `Cloud ↔ Ethernet Hub ↔ Rocky Linux 10` 토폴로지 구성 시 모든 노드를 **GNS3 VM** 서버로 생성해야 하는 이유를 이해한다.
3. `virt-customize` 원본 이미지 직접 수정 방식과 `cloud-init`(`seed.iso`) 마운트 방식의 장단점을 비교하고 실무 기준 SSH 공개키 전용 인증을 적용할 수 있다.
4. GNS3 VM에 SSH 인증키 배포 웹 포털을 띄워 학생 PC에서 개인키를 다운로드하고 비밀번호 접속 차단 여부를 검증할 수 있다.

---

## 1. 실습 환경 권장 사양 및 토폴로지 구성

| 구분 | 권장 사양 | 비고 |
|---|---|---|
| **VMware (GNS3 VM)** | RAM 4096 MB 이상 / vCPU 다수 할당 | 호스트 자원 여유에 맞춰 최대한 할당 |
| **GNS3 - QEMU (Rocky 10)** | RAM 2048 MB 이상 / vCPU 2 이상 | QEMU 추가 옵션에 `-cpu host` 필수 입력 |
| **토폴로지 연결 구조** | `Cloud ↔ Ethernet Hub ↔ Rocky Linux 10` | **모든 노드 생성 시 반드시 GNS3 VM 선택** |

> **핵심 주의사항**: GNS3 캔버스에 Cloud, Ethernet Hub, Rocky Linux 10 아이콘을 배치할 때 로컬 PC(Local Server)가 아니라 **GNS3 VM**을 선택해야 동일한 가상 네트워크 대역(`172.16.0.0/24`)에서 통신 및 SSH 접속이 가능합니다.

---

## 2. 3가지 구성 방식 비교

| 방식 | 원본 QCOW2 수정 | 핵심 패키지 | 자동화 스크립트 | 추천 상황 |
|---|---|---|---|---|
| **방법 1: `virt-customize`** | 직접 수정 (`.md5sum` 필수) | `libguestfs-tools` | [`setup_rocky_image.sh`](../tools/scripts/setup_rocky_image.sh) | 이미지 자체에 계정·SSH 키·고정 IP를 영구 내장할 때 |
| **방법 2: `cloud-init` (`seed.iso`)** | 원본 유지 (CD/DVD 마운트) | `cloud-image-utils` | [`create_seed_iso.sh`](../tools/scripts/create_seed_iso.sh) | 원본을 보존하고 ISO만 바꿔 여러 노드 설정을 주입할 때 |
| **방법 3: SSH 키 배포 웹 포털** | 원본 유지 (`seed.iso` + 웹) | `cloud-image-utils`, `python3` | [`deploy_ssh_key_portal.sh`](../tools/scripts/deploy_ssh_key_portal.sh) | 수업 중 학생들이 브라우저로 개인키를 내려받아 실습할 때 |

---

## 3. 방법 1: `virt-customize`로 QCOW2 원본 이미지 직접 수정

### 3-1. 필수 패키지 설치 (GNS3 VM 터미널)

```bash
sudo apt update && sudo apt install -y libguestfs-tools
```

### 3-2. 실무 권장 SSH 키 전용 인증 및 고정 IP 설정 핵심 포인트

1. **파일 권한 `chmod 600` 필수**: `/etc/NetworkManager/system-connections/*.nmconnection` 파일은 소유자(root) 전용 `600` 권한이 아니면 NetworkManager가 보안상 무시합니다.
2. **cloud-init 네트워크 충돌 방지**:
   ```bash
   --run-command 'mkdir -p /etc/cloud/cloud.cfg.d && echo "network: {config: disabled}" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg'
   ```
3. **SELinux 컨텍스트 재라벨링(`--selinux-relabel`)**: Rocky Linux는 SELinux가 기본 활성화되어 있으므로 이미지 수정 마지막에 반드시 포함합니다.
4. **MD5 체크섬 갱신 및 노드 재배치**:
   ```bash
   md5sum /opt/gns3/images/QEMU/Rocky-10-GenericCloud-Base.latest.x86_64.qcow2 | awk '{print $1}' > /opt/gns3/images/QEMU/Rocky-10-GenericCloud-Base.latest.x86_64.qcow2.md5sum
   ```

원클릭 완성 스크립트는 [`tools/scripts/setup_rocky_image.sh`](../tools/scripts/setup_rocky_image.sh)에서 확인하거나 [인터랙티브 실습 페이지](../labs/rocky-image/index.html#panel-method-1)에서 본인 IP에 맞게 생성할 수 있습니다.

---

## 4. 방법 2: `cloud-init` ISO (`seed.iso`) 마운트

원본 `.qcow2` 이미지를 건드리지 않고, `meta-data` · `user-data` · `network-config` 3개 파일을 `cloud-localds`로 묶어 `seed.iso`를 만든 뒤 GNS3 템플릿/노드의 CD/DVD 드라이브에 연결합니다.

- **`match: name: "e*"`**: GNS3 네트워크 어댑터(`e1000`, `virtio-net-pci` 등)에 따라 인터페이스 이름이 `eth0` 또는 `ens3`로 달라져도 첫 번째 유선 NIC에 고정 IP가 자동 할당됩니다.
- **`lock_passwd: true` & `ssh_pwauth: false`**: 비밀번호 인증을 완전히 차단하고 등록된 SSH 공개키로만 `rocky` 및 `root` 접속을 허용합니다.

### GNS3 연결 및 접속 절차
1. GNS3에서 Rocky 노드 우클릭 → **Configure** (또는 템플릿 **Configure Template**) → **CD/DVD** 탭에서 `seed.iso` 지정.
2. 노드를 새로 배치하여 부팅 (최초 부팅 시 cloud-init 적용 10~20초 소요).
3. GNS3 VM 터미널에서 접속 확인:
   ```bash
   ssh -i /root/.ssh/id_ed25519 rocky@172.16.0.12
   ```

원클릭 생성 스크립트는 [`tools/scripts/create_seed_iso.sh`](../tools/scripts/create_seed_iso.sh)를 참고하세요.

---

## 5. 방법 3: SSH 인증키 배포 웹 포털 통합 구축

[`tools/scripts/deploy_ssh_key_portal.sh`](../tools/scripts/deploy_ssh_key_portal.sh)를 GNS3 VM에서 실행하면 아래 작업이 한 번에 완료됩니다.

| 단계 | 실행 위치 | 수행 내용 |
|---|---|---|
| **1단계** | GNS3 VM | `sudo ./deploy_ssh_key_portal.sh` 실행 (키 생성 + `seed.iso` 빌드 + `:8080` 웹포털 시작) |
| **2단계** | GNS3 GUI | Rocky 10 CD/DVD에 `seed.iso` 연결 후 부팅 (이미 부팅된 서버는 `curl -fsSL http://<GNS3_VM_IP>:8080/apply_ssh_key_from_web.sh \| sudo bash` 실행) |
| **3단계** | 학생 PC | 브라우저에서 `http://<GNS3_VM_IP>:8080` 접속 → 개인키(`rocky_root_id_ed25519`) 다운로드 |
| **4단계** | 학생 PC | 권한 설정(`chmod 600` / Windows `icacls`) 후 `rocky` 또는 `root` 계정으로 SSH 접속 테스트 |
| **5단계** | GNS3 VM | 배포 완료 후 보안상 `sudo /opt/ssh_key_portal/stop_portal.sh`로 웹서버 종료 |

---

## 6. 키 전용 접속 검증 및 트러블슈팅

```bash
# 1) 인증키 없이 접속 시도 → Permission denied (publickey) 출력되면 정상 차단
ssh -o PubkeyAuthentication=no rocky@172.16.0.12
ssh -o PubkeyAuthentication=no root@172.16.0.12

# 2) 다운로드한 인증키로 접속 시도 → 두 계정 모두 정상 로그인
chmod 600 rocky_root_id_ed25519
ssh -i ./rocky_root_id_ed25519 rocky@172.16.0.12
ssh -i ./rocky_root_id_ed25519 root@172.16.0.12
```

---

## 연습문제

### 문제 1
GNS3 캔버스에서 Cloud, Ethernet Hub, Rocky Linux 10을 연결했는데 통신이 되지 않습니다. 가장 먼저 확인해야 할 노드 생성 설정은 무엇인가요?

<details>
<summary>정답 및 해설 보기</summary>

세 노드(Cloud, Ethernet Hub, Rocky Linux 10) 모두 **Local Server**가 아니라 **GNS3 VM** 서버에서 생성되었는지 확인해야 합니다. 하나라도 로컬 PC 서버에 배치되면 GNS3 VM의 가상 네트워크 대역(`172.16.0.0/24`)과 분리되어 통신과 SSH 접속이 실패합니다.

</details>

### 문제 2
`virt-customize`로 `/etc/NetworkManager/system-connections/static-eth0.nmconnection`을 생성했는데 부팅 후 고정 IP가 적용되지 않는 주요 원인 두 가지는 무엇인가요?

<details>
<summary>정답 및 해설 보기</summary>

1. `.nmconnection` 파일 권한이 `chmod 600`이 아니면 NetworkManager가 보안상 프로필을 무시합니다.
2. `/etc/cloud/cloud.cfg.d/99-disable-network-config.cfg`에 `network: {config: disabled}`를 지정하지 않으면 부팅 시 `cloud-init`이 네트워크 설정을 덮어쓸 수 있습니다.
(추가로 `.md5sum` 갱신 후 기존 노드를 삭제하고 새로 배치했는지도 함께 확인해야 합니다.)

</details>

### 문제 3
`cloud-init`의 `network-config`에서 `match: name: "e*"`를 사용하는 이유는 무엇인가요?

<details>
<summary>정답 및 해설 보기</summary>

GNS3 QEMU 노드의 네트워크 어댑터 유형(`e1000`, `virtio-net-pci` 등)에 따라 리눅스 커널이 부여하는 인터페이스 이름이 `eth0`, `ens3`, `enp0s3` 등으로 달라질 수 있습니다. `name: "e*"` 패턴을 쓰면 첫 번째 유선 이더넷 인터페이스를 자동으로 매칭해 고정 IP를 안정적으로 적용할 수 있습니다.

</details>
