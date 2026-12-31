# GNS3 Rocky Linux 10 실습 웹 허브 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-build static GNS3 lab hub and interactive Rocky Linux 10 image customization & SSH key portal lab page from `/root/pdf/gns3/GNS3 Rocky 이미지 설정.pdf`, verified with automated Node/Bash/Python tests, and publish it to `https://github.com/konghyunsic/gns3` with GitHub Pages enabled.

**Architecture:** A root hub (`index.html`, `assets/styles.css`, `assets/hub.js`) hosts expandable GNS3 lab modules. The first module (`labs/rocky-image/`) separates pure parameter normalization and Bash/YAML/HTML script generation (`templates.mjs`) from DOM binding (`app.mjs`), allowing both browser rendering and Node.js + `bash -n` syntax tests to execute the exact same template code. A Python `unittest` suite (`tests/test_site_integrity.py`) validates links, runs the Node tests, and enforces public-repo secret hygiene.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Root Hub (GitHub Pages /)"
        H1[index.html] --> H2[assets/styles.css]
        H1 --> H3[assets/hub.js]
        H3 -.reads progress.-> LS[(localStorage)]
    end

    subgraph "Module: labs/rocky-image/"
        L1[index.html] --> H2
        L1 --> L2[lab.css]
        L1 --> L3[app.mjs]
        L3 --> L4[templates.mjs]
        L3 <--> LS
    end

    subgraph "Verification (tests/)"
        T1[templates.test.mjs] --> L4
        T1 -->|bash -n| BASH[Bash Parser]
        T2[dom-contract.test.mjs] --> L1
        T2 --> L4
        T3[test_site_integrity.py] --> T1
        T3 --> T2
        T3 --> H1
        T3 --> L1
    end
```

**Tech Stack:** HTML5, CSS3, Vanilla ES Modules (`.mjs`), Node.js (`node --test`), Bash (`bash -n`), Python 3.12 (`unittest`), Git / GitHub CLI (`gh`).

**Spec:** [2026-12-31-gns3-rocky-lab-design.md](file:///root/projects/gns3/docs/superpowers/specs/2026-12-31-gns3-rocky-lab-design.md)

## Global Constraints

- Repository: Public GitHub repo `https://github.com/konghyunsic/gns3` (`main` branch), local path `/root/projects/gns3`, GitHub Pages deployed from root `/`.
- Zero build step: pure HTML5, CSS3, and native ES Modules (`.mjs`) runnable via GitHub Pages or `python3.12 -m http.server`.
- 100% fidelity to `/root/pdf/gns3/GNS3 Rocky 이미지 설정.pdf`: all 3 methods (`virt-customize`, `cloud-init` `seed.iso`, SSH key portal), topology specs (`Cloud ↔ Ethernet Hub ↔ Rocky Linux 10`, all nodes on **GNS3 VM**), 3 critical warnings (`chmod 600`, `99-disable-network-config.cfg`, `md5sum`), and verification commands with zero right-clipped lines.
- Security hygiene: never include private keys, tokens, or the PDF's original sample password `asd123!@` in repository files; use clearly marked educational placeholder `RockyLab!2026` for the optional password-auth steps.
- Test compatibility: both `node --test tests/*.test.mjs` and `python3.12 -m unittest discover -s tests -v` must exit `0`.

## Review Focus

- **Shell metacharacter injection in customizer inputs**: pasting `; rm -rf /`, `$(id)`, backticks, quotes, or newlines into `imgPath`, `isoPath`, `vmUser`, `keyPath`, `keyName`, or `labPassword` must produce a Korean validation warning and fall back to the safe default so generated Bash/YAML stays syntactically valid.
- **Invalid network values**: entering an out-of-range IPv4 (`999.168.0.1`), invalid CIDR prefix (`/0`, `/33`, `abc`), or out-of-range port (`0`, `70000`) must report a field error and fall back to valid defaults instead of emitting broken NetworkManager/Netplan configs.
- **Single quotes in `labPassword`**: a single quote inside `labPassword` would break `'password:...'` and YAML `plain_text_passwd: '...'`; it must be rejected with a clear warning and fall back safely.
- **Trailing `.pub` or relative path in `keyPath`**: entering `/root/.ssh/id_ed25519.pub` must strip the trailing `.pub` cleanly (avoiding `.pub.pub`), and non-absolute paths must be flagged and fall back safely.
- **Empty optional `dns2`**: clearing `dns2` must produce valid single-DNS `DNS="8.8.8.8;"` in `setup_rocky_image.sh` and omit the empty second entry in Netplan `network-config` YAML rather than emitting `- ` blank YAML items.

---

### Task 1: Parameter Validator & Script/Command Template Engine

**Files:**
- Create: `/root/projects/gns3/labs/rocky-image/templates.mjs`
- Test: `/root/projects/gns3/tests/templates.test.mjs`

**Interfaces:**
- Consumes: none (pure ES module, no DOM dependencies).
- Produces (exported from `labs/rocky-image/templates.mjs`):
  - `DEFAULT_CONFIG`: frozen object with keys `{ imgPath, isoPath, keyPath, keyName, vmUser, targetIp, prefixLen, gateway, dns1, dns2, webPort, labPassword }` and defaults:
    - `imgPath: '/opt/gns3/images/QEMU/Rocky-10-GenericCloud-Base.latest.x86_64.qcow2'`
    - `isoPath: '/opt/gns3/images/QEMU/seed.iso'`
    - `keyPath: '/root/.ssh/id_ed25519'`
    - `keyName: 'rocky_root_id_ed25519'`
    - `vmUser: 'rocky'`
    - `targetIp: '172.16.0.12'`
    - `prefixLen: '24'`
    - `gateway: '172.16.0.1'`
    - `dns1: '8.8.8.8'`
    - `dns2: '1.1.1.1'`
    - `webPort: '8080'`
    - `labPassword: 'RockyLab!2026'`
  - `normalizeConfig(raw?: Partial<Config>) -> { config: Config, errors: Record<string, string> }`
  - `buildSnippets(config: Config) -> Record<SnippetKey, string>` with exact keys:
    `m1_install`, `m1_basic_pw`, `m1_md5sum`, `m1_sudo_pw_ssh`, `m1_keygen`, `m1_key_only`, `m1_ssh_connect`, `m1_dhcp`, `m1_static`, `m1_disable_cloud_net`, `m2_basic_pw`, `m2_ssh_connect`, `m3_run_portal`, `m3_live_apply`, `m3_stop_portal`, `verify_block`, `verify_allow`
  - `buildScripts(config: Config) -> Record<'setup_rocky_image.sh' | 'create_seed_iso.sh' | 'deploy_ssh_key_portal.sh', string>`
  - `CHECKLIST_ITEMS`: array of `{ id: string, phase: string, label: string }` (8 items covering environment setup, method execution, GNS3 node boot, SSH verification, portal shutdown).

- [ ] **Step 1: Write the failing unit tests in `tests/templates.test.mjs`**

Create `/root/projects/gns3/tests/templates.test.mjs` using `node:test`, `node:assert/strict`, and `node:child_process` (`spawnSync('bash', ['-n'])`) to assert:
1. `DEFAULT_CONFIG` has all 12 expected defaults (`targetIp === '172.16.0.12'`, `labPassword === 'RockyLab!2026'`, never `'asd123!@'`).
2. `buildSnippets(DEFAULT_CONFIG)` returns all 17 keys, non-empty, with exact unclipped commands (`99-custom.conf`, `99-disable-network-config.cfg`, `chmod 600`, `md5sum`, `--selinux-relabel`, `PubkeyAuthentication=no`).
3. `buildScripts(DEFAULT_CONFIG)` returns all 3 scripts (`setup_rocky_image.sh`, `create_seed_iso.sh`, `deploy_ssh_key_portal.sh`), each starting with `#!/bin/bash`, containing exact PDF features (`match:\n      name: "e*"`, `restorecon -Rv`, `stop_portal.sh`, `99-key-only.conf`), AND each passing `bash -n` with exit code `0`.
4. Extracting the embedded `apply_ssh_key_from_web.sh` and `stop_portal.sh` heredocs from `deploy_ssh_key_portal.sh` (unescaping `\$` as Bash heredoc expansion does) also passes `bash -n` with exit code `0`.
5. Custom config substitution (`targetIp: '10.20.30.40'`, `prefixLen: '16'`, `gateway: '10.20.0.1'`, `vmUser: 'student'`, `webPort: '9090'`, `keyName: 'lab_key'`) appears in every relevant snippet and script and still passes `bash -n`.
6. Review Focus tests:
   - Shell metacharacters (`; rm -rf /`, `$(whoami)`, `` `id` ``, quotes, newlines) in `imgPath`, `vmUser`, `keyName`, `labPassword` populate `errors` and fall back to `DEFAULT_CONFIG`.
   - Invalid IPv4 (`999.1.1.1`), invalid CIDR (`0`, `33`, `abc`), invalid port (`0`, `70000`) populate `errors` and fall back.
   - Single quote in `labPassword` (`abc'def`) populates `errors.labPassword` and falls back.
   - `keyPath` ending in `.pub` (`/root/.ssh/custom_key.pub`) strips `.pub` cleanly with no error, while relative path (`relative/key`) populates `errors.keyPath` and falls back.
   - Empty `dns2: ''` produces `DNS="8.8.8.8;"` in `setup_rocky_image.sh` and no blank `- ` line in `create_seed_iso.sh` / `deploy_ssh_key_portal.sh`, passing `bash -n`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test /root/projects/gns3/tests/templates.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `templates.mjs`.

- [ ] **Step 3: Implement `labs/rocky-image/templates.mjs`**

Implement `DEFAULT_CONFIG`, `normalizeConfig`, `buildSnippets`, `buildScripts`, and `CHECKLIST_ITEMS` in `/root/projects/gns3/labs/rocky-image/templates.mjs`:
- Strict regex validators:
  - IPv4: 4 octets `0..255`
  - `prefixLen`: integer `1..32`
  - `webPort`: integer `1..65535`
  - `vmUser`: `/^[a-z_][a-z0-9_-]{0,31}$/`
  - `keyName`: `/^[A-Za-z0-9._-]{1,64}$/`
  - `imgPath`, `isoPath`, `keyPath`: absolute POSIX path `/^\/[A-Za-z0-9._\/-]+$/` (strip trailing `.pub` on `keyPath` before validating)
  - `labPassword`: printable ASCII without whitespace, single/double quotes, backtick, `$`, `\`, `;`, `|`, `&`, `<`, `>` (length 4..64)
- Reconstruct every unclipped command from Page 1–15 of the PDF verbatim, substituting normalized config values.
- Ensure `deploy_ssh_key_portal.sh` builds the complete glassmorphism/neumorphism portal HTML, `apply_ssh_key_from_web.sh`, `seed.iso`, and `stop_portal.sh` with clean escaping so `bash -n` passes both outer and inner scripts.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test /root/projects/gns3/tests/templates.test.mjs`
Expected: PASS (all tests green, 0 failures).

- [ ] **Step 5: Commit**

```bash
git -C /root/projects/gns3 add labs/rocky-image/templates.mjs tests/templates.test.mjs
git -C /root/projects/gns3 commit -m "feat(rocky-image): add config validator and Bash/YAML template engine"
```

---

### Task 2: Rocky Linux 10 Interactive Lab Page & DOM Contract Tests

**Files:**
- Create: `/root/projects/gns3/labs/rocky-image/index.html`
- Create: `/root/projects/gns3/labs/rocky-image/lab.css`
- Create: `/root/projects/gns3/labs/rocky-image/app.mjs`
- Test: `/root/projects/gns3/tests/dom-contract.test.mjs`

**Interfaces:**
- Consumes: `DEFAULT_CONFIG`, `normalizeConfig`, `buildSnippets`, `buildScripts`, `CHECKLIST_ITEMS` from `./templates.mjs`, plus shared base variables/styles from `../../assets/styles.css`.
- Produces:
  - Interactive lab page at `labs/rocky-image/index.html`
  - `localStorage` keys:
    - `gns3-lab:rocky-image:config` (JSON of current customizer inputs)
    - `gns3-lab:rocky-image:checklist` (JSON array of checked item IDs; read by root hub in Task 3)
  - DOM contract attributes: `data-snippet="<SnippetKey>"`, `data-script="<ScriptFilename>"`, `data-download="<ScriptFilename>"`, `data-bind="targetIp|cidr|gateway|vmUser|webPort|keyName"`.

- [ ] **Step 1: Write the failing DOM contract test in `tests/dom-contract.test.mjs`**

Create `/root/projects/gns3/tests/dom-contract.test.mjs` that parses `labs/rocky-image/index.html` and asserts:
1. Every `SnippetKey` returned by `buildSnippets(DEFAULT_CONFIG)` is referenced by at least one `data-snippet="..."` element in `labs/rocky-image/index.html` (and no unknown `data-snippet` keys exist).
2. Every `ScriptFilename` returned by `buildScripts(DEFAULT_CONFIG)` has both a `data-script="..."` preview block and a `data-download="..."` download button.
3. All 12 `DEFAULT_CONFIG` keys have a matching `<input name="...">` in the parameter customizer form.
4. Exactly 3 WAI-ARIA tabs (`role="tab"`, `aria-controls`) pair 1:1 with 3 tabpanels (`role="tabpanel"`, `id`).
5. An inline `<svg>` topology diagram exists containing `GNS3 VM`, `Cloud`, `Ethernet Hub`, and `Rocky Linux 10`, plus the `-cpu host` spec notice.
6. The HTML contains no raw `asd123!@` string.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test /root/projects/gns3/tests/dom-contract.test.mjs`
Expected: FAIL (`ENOENT` for `labs/rocky-image/index.html`).

- [ ] **Step 3: Implement `labs/rocky-image/index.html`, `labs/rocky-image/lab.css`, and `labs/rocky-image/app.mjs`**

- `index.html`:
  - Semantic layout with skip link, sticky header (back link `../../index.html`, live checklist progress badge), Hero summary.
  - **Section 1: 실습 환경 권장 사양 & 토폴로지** — VMware/QEMU specs table (`RAM 4096 MB+`, `RAM 2048 MB+`, `vCPU 2+`, `-cpu host`) + crisp responsive inline SVG showing `GNS3 VM (Server)` enclosure wrapping `Cloud (eth0/NAT) ↔ Ethernet Hub (e0/e1) ↔ Rocky Linux 10 (e1, dynamic IP/GW/user)` with a clear warning banner ("모든 노드 생성 시 반드시 GNS3 VM 선택").
  - **Section 2: 내 실습 환경 커스터마이저** — Compact 12-field form grouped by 네트워크 / 경로 / 인증·포털, Reset button, inline validation alerts box (`role="status"`).
  - **Section 3: 3가지 구성 방식 비교 & 단계별 실습** — Comparison table + accessible 3-tab interface (`방법 1: virt-customize`, `방법 2: cloud-init seed.iso`, `방법 3: SSH 키 배포 웹 포털`), each tab showing step-by-step code cards with Copy buttons, critical cautions box (`chmod 600`, `99-disable-network-config.cfg`, `md5sum`, `match: name: "e*"`), and full downloadable `.sh` script card (`복사` + `.sh 다운로드`). Method 3 also includes the 5-step class workflow table.
  - **Section 4: 키 전용 접속 검증 & 트러블슈팅** — Verification snippet cards (`verify_block`, `verify_allow`) + `<details>` troubleshooting accordion covering GNS3 VM server mismatch, `md5sum` not updated, `chmod 600` NetworkManager ignore, cloud-init overwrite, and SELinux `restorecon`.
  - **Section 5: 실습 완료 체크리스트** — Dynamically populated from `CHECKLIST_ITEMS` with reset progress button.
- `lab.css`:
  - Clean high-contrast cards, responsive 2–3 column parameter grid, dark terminal code blocks (`#0f172a` bg, `#e2e8f0` text, horizontal scroll, sticky header bar with filename + Copy/Download buttons), SVG topology styling, print-friendly rules.
- `app.mjs`:
  - Loads saved config/checklist safely (`try/catch` around `localStorage` for private browsing).
  - Re-renders all `data-snippet`, `data-script`, `data-bind`, and validation error banners on `input` event.
  - Implements accessible tabs (click + Left/Right/Home/End keyboard navigation + URL hash sync `#method-1`, `#method-2`, `#method-3`).
  - Implements Copy (Clipboard API with `textarea` fallback and `"복사됨 ✓"` feedback) and `.sh` Blob download (`text/x-shellscript`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test /root/projects/gns3/tests/*.test.mjs`
Expected: PASS (both `templates.test.mjs` and `dom-contract.test.mjs` green).

- [ ] **Step 5: Commit**

```bash
git -C /root/projects/gns3 add labs/rocky-image/index.html labs/rocky-image/lab.css labs/rocky-image/app.mjs tests/dom-contract.test.mjs
git -C /root/projects/gns3 commit -m "feat(rocky-image): build interactive GNS3 Rocky 10 lab page and DOM contract tests"
```

---

### Task 3: GNS3 Lab Hub, Shared Design System & Documentation

**Files:**
- Create: `/root/projects/gns3/assets/styles.css`
- Create: `/root/projects/gns3/assets/hub.js`
- Create: `/root/projects/gns3/index.html`
- Create: `/root/projects/gns3/.gitignore`
- Create: `/root/projects/gns3/README.md`

**Interfaces:**
- Consumes: `localStorage` key `gns3-lab:rocky-image:checklist` (from Task 2) to display live completion ratio on the hub card.
- Produces:
  - Shared CSS custom properties and layout primitives in `assets/styles.css` (consumed by both `index.html` and `labs/rocky-image/index.html`).
  - `LAB_MODULES` registry in `assets/hub.js` for adding future `/root/pdf/gns3/*.pdf` modules.

- [ ] **Step 1: Create shared CSS (`assets/styles.css`) and hub script (`assets/hub.js`)**

- `assets/styles.css`: Define cohesive light-first design tokens matching the `konghyunsic` labs visual language (`--bg`, `--paper`, `--ink`, `--muted`, `--line`, `--accent`, `--mint`, `--warn`, `--danger`), header, buttons, cards, badges, responsive container, focus-visible outlines, skip link, footer.
- `assets/hub.js`: Export `LAB_MODULES` array (containing `rocky-image` with title, summary, tags, `href: './labs/rocky-image/'`, `storageKey: 'gns3-lab:rocky-image:checklist'`, `totalSteps: 8`, source PDF reference) and render module cards + aggregate progress bar on DOMContentLoaded.

- [ ] **Step 2: Create root hub `index.html`, `.gitignore`, and `README.md`**

- `index.html`: GNS3 실습 포털 허브 (Hero with GitHub repo link, live progress summary, module card grid rendered by `assets/hub.js` with static fallback link to `./labs/rocky-image/` for no-JS/SEO, quick-start usage card, and footer).
- `.gitignore`: Ignore `.DS_Store`, `*.swp`, `__pycache__/`, `.superpowers/`, `node_modules/`.
- `README.md`: Korean project overview, GitHub Pages URL (`https://konghyunsic.github.io/gns3/`), module catalog table, local preview (`python3.12 -m http.server 8080`), automated test commands (`node --test` and `python3.12 -m unittest`), and guide for adding future GNS3 PDF lab modules.

- [ ] **Step 3: Verify hub & lab render locally via quick static HTTP check**

Run: `node --test /root/projects/gns3/tests/*.test.mjs`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git -C /root/projects/gns3 add index.html assets/styles.css assets/hub.js .gitignore README.md
git -C /root/projects/gns3 commit -m "feat(hub): add GNS3 lab hub portal, shared styles, and README"
```

---

### Task 4: Integrity & Security Test Suite, Visual Verification, GitHub Push & Pages Deployment

**Files:**
- Create: `/root/projects/gns3/tests/test_site_integrity.py`

**Interfaces:**
- Consumes: All HTML, CSS, JS, MJS, and README files across `/root/projects/gns3`.
- Produces: Python `unittest` suite runnable via `python3.12 -m unittest discover -s tests -v`.

- [ ] **Step 1: Write `tests/test_site_integrity.py`**

Implement `unittest.TestCase` methods in `/root/projects/gns3/tests/test_site_integrity.py`:
1. `test_required_files_exist`: checks `index.html`, `README.md`, `assets/styles.css`, `assets/hub.js`, `labs/rocky-image/index.html`, `labs/rocky-image/lab.css`, `labs/rocky-image/templates.mjs`, `labs/rocky-image/app.mjs`.
2. `test_local_links_and_assets_resolve`: parses `href`/`src` in all `.html` files (excluding `http://`, `https://`, `#`, `mailto:`, `data:`) and verifies every target file or directory `index.html` exists.
3. `test_no_secrets_or_hardcoded_pdf_password`: scans repository text files (excluding `docs/superpowers/` spec/plan notes if needed, and strictly scanning all shipped HTML/CSS/JS/MJS/README) for `BEGIN (OPENSSH|RSA|EC) PRIVATE KEY`, `ghp_`, `github_pat_`, and raw `asd123!@`.
4. `test_node_unit_and_contract_tests_pass`: executes `node --test tests/*.test.mjs` and asserts return code `0`.

- [ ] **Step 2: Run full verification suite**

Run:
```bash
python3.12 -m unittest discover -s /root/projects/gns3/tests -v
```
Expected: All Python and Node tests PASS with exit code `0`.

- [ ] **Step 3: Commit test suite**

```bash
git -C /root/projects/gns3 add tests/test_site_integrity.py
git -C /root/projects/gns3 commit -m "test: add site integrity, link, secret hygiene, and Node test runner suite"
```

- [ ] **Step 4: Push to GitHub and enable GitHub Pages**

Run (outside sandbox if network/auth requires):
1. `git -C /root/projects/gns3 push -u origin main`
2. Enable GitHub Pages on `main` branch root `/` via `gh api -X POST repos/konghyunsic/gns3/pages -f build_type=legacy -f source[branch]=main -f source[path]=/` (or check if already enabled via `gh api repos/konghyunsic/gns3/pages`).
3. Verify `git status` is clean, remote `origin/main` matches `HEAD`, and report both repository URL (`https://github.com/konghyunsic/gns3`) and GitHub Pages URL (`https://konghyunsic.github.io/gns3/`).
