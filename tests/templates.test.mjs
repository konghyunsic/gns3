import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import {
  DEFAULT_CONFIG,
  CHECKLIST_ITEMS,
  normalizeConfig,
  buildSnippets,
  buildScripts,
} from '../labs/rocky-image/templates.mjs';

function assertBashSyntaxValid(scriptText, label) {
  const res = spawnSync('bash', ['-n'], {
    input: scriptText,
    encoding: 'utf8',
  });
  assert.equal(
    res.status,
    0,
    `${label} failed bash -n:\n${res.stderr || res.stdout}`
  );
}

function extractHeredoc(scriptText, marker) {
  const re = new RegExp(`<<\\s+${marker}\\r?\\n([\\s\\S]*?)\\r?\\n${marker}(?:\\r?\\n|$)`);
  const match = scriptText.match(re);
  assert.ok(match, `Expected heredoc marker ${marker} in script`);
  return match[1].replace(/\\\$/g, '$');
}

test('DEFAULT_CONFIG exposes expected 12 defaults and safe placeholder password', () => {
  assert.equal(Object.keys(DEFAULT_CONFIG).length, 12);
  assert.equal(
    DEFAULT_CONFIG.imgPath,
    '/opt/gns3/images/QEMU/Rocky-10-GenericCloud-Base.latest.x86_64.qcow2'
  );
  assert.equal(DEFAULT_CONFIG.isoPath, '/opt/gns3/images/QEMU/seed.iso');
  assert.equal(DEFAULT_CONFIG.keyPath, '/root/.ssh/id_ed25519');
  assert.equal(DEFAULT_CONFIG.keyName, 'rocky_root_id_ed25519');
  assert.equal(DEFAULT_CONFIG.vmUser, 'rocky');
  assert.equal(DEFAULT_CONFIG.targetIp, '172.16.0.12');
  assert.equal(DEFAULT_CONFIG.prefixLen, '24');
  assert.equal(DEFAULT_CONFIG.gateway, '172.16.0.1');
  assert.equal(DEFAULT_CONFIG.dns1, '8.8.8.8');
  assert.equal(DEFAULT_CONFIG.dns2, '1.1.1.1');
  assert.equal(DEFAULT_CONFIG.webPort, '8080');
  assert.equal(DEFAULT_CONFIG.labPassword, 'RockyLab!2026');
  assert.notEqual(DEFAULT_CONFIG.labPassword, 'asd' + '123!@');
  assert.equal(CHECKLIST_ITEMS.length, 8);
});

test('buildSnippets returns all 17 complete, unclipped commands for DEFAULT_CONFIG', () => {
  const snippets = buildSnippets(DEFAULT_CONFIG);
  const expectedKeys = [
    'm1_install',
    'm1_basic_pw',
    'm1_md5sum',
    'm1_sudo_pw_ssh',
    'm1_keygen',
    'm1_key_only',
    'm1_ssh_connect',
    'm1_dhcp',
    'm1_static',
    'm1_disable_cloud_net',
    'm2_basic_pw',
    'm2_ssh_connect',
    'm3_run_portal',
    'm3_live_apply',
    'm3_stop_portal',
    'verify_block',
    'verify_allow',
  ];

  assert.deepEqual(Object.keys(snippets).sort(), [...expectedKeys].sort());
  for (const key of expectedKeys) {
    assert.equal(typeof snippets[key], 'string');
    assert.ok(snippets[key].trim().length > 0, `Snippet ${key} must be non-empty`);
  }

  assert.match(snippets.m1_install, /libguestfs-tools/);
  assert.match(snippets.m1_md5sum, /\.qcow2\.md5sum/);
  assert.match(snippets.m1_sudo_pw_ssh, /\/etc\/sudoers\.d\/90-rocky/);
  assert.match(snippets.m1_sudo_pw_ssh, /\/etc\/ssh\/sshd_config\.d\/99-custom\.conf/);
  assert.match(snippets.m1_sudo_pw_ssh, /--selinux-relabel/);
  assert.match(snippets.m1_key_only, /PermitRootLogin prohibit-password/);
  assert.match(snippets.m1_key_only, /\/etc\/ssh\/sshd_config\.d\/99-custom\.conf/);
  assert.match(snippets.m1_static, /chmod 600 \/etc\/NetworkManager\/system-connections\/static-eth0\.nmconnection/);
  assert.match(snippets.m1_disable_cloud_net, /99-disable-network-config\.cfg/);
  assert.match(snippets.m2_basic_pw, /cloud-localds/);
  assert.match(snippets.verify_block, /PubkeyAuthentication=no rocky@172\.16\.0\.12/);
  assert.match(snippets.verify_block, /PubkeyAuthentication=no root@172\.16\.0\.12/);
  assert.match(snippets.verify_allow, /chmod 600 rocky_root_id_ed25519/);
});

test('buildScripts generates all 3 Bash scripts and passes bash -n including embedded scripts', () => {
  const scripts = buildScripts(DEFAULT_CONFIG);
  assert.deepEqual(
    Object.keys(scripts).sort(),
    ['create_seed_iso.sh', 'deploy_ssh_key_portal.sh', 'setup_rocky_image.sh']
  );

  for (const [name, content] of Object.entries(scripts)) {
    assert.ok(content.startsWith('#!/bin/bash\n'), `${name} must start with #!/bin/bash`);
    assertBashSyntaxValid(content, name);
  }

  assert.match(scripts['setup_rocky_image.sh'], /99-disable-network-config\.cfg/);
  assert.match(scripts['setup_rocky_image.sh'], /chmod 600 \/etc\/NetworkManager\/system-connections\/static-eth0\.nmconnection/);
  assert.match(scripts['create_seed_iso.sh'], /match:\n\s+name: "e\*"/);
  assert.match(scripts['deploy_ssh_key_portal.sh'], /99-key-only\.conf/);
  assert.match(scripts['deploy_ssh_key_portal.sh'], /restorecon -Rv/);
  assert.match(scripts['deploy_ssh_key_portal.sh'], /stop_portal\.sh/);

  const applyScript = extractHeredoc(scripts['deploy_ssh_key_portal.sh'], 'EOF_APPLY');
  assertBashSyntaxValid(applyScript, 'embedded apply_ssh_key_from_web.sh');

  const stopScript = extractHeredoc(scripts['deploy_ssh_key_portal.sh'], 'EOF_STOP');
  assertBashSyntaxValid(stopScript, 'embedded stop_portal.sh');
});

test('deploy_ssh_key_portal.sh expands EOF_HTML into working JS with valid Windows paths', async () => {
  const script = buildScripts(DEFAULT_CONFIG)['deploy_ssh_key_portal.sh'];
  const match = script.match(/<<\s+EOF_HTML\r?\n([\s\S]*?)\r?\nEOF_HTML/);
  assert.ok(match, 'EOF_HTML heredoc missing');

  const expander = [
    'KEY_NAME="rocky_root_id_ed25519"',
    'TARGET_IP="172.16.0.12"',
    'VM_USER="rocky"',
    'cat << EOF_HTML',
    match[1],
    'EOF_HTML',
  ].join('\n');

  const res = spawnSync('bash', ['-e'], { input: expander, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const html = res.stdout;
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'Inline <script> missing from expanded portal HTML');

  const boxes = new Map();
  let copiedViaExecCommand = '';
  let execCommandCalled = false;
  const bodyChildren = [];
  const fakeDoc = {
    body: {
      appendChild(el) {
        bodyChildren.push(el);
      },
    },
    getElementById(id) {
      const box = { textContent: '', children: [], appendChild(c) { this.children.push(c); } };
      boxes.set(id, box);
      return box;
    },
    createElement(tag) {
      if (tag === 'textarea') {
        return {
          value: '',
          style: {},
          setAttribute() {},
          select() {
            copiedViaExecCommand = this.value;
          },
          remove() {},
        };
      }
      return { className: '', textContent: '', onclick: null };
    },
    execCommand(cmd) {
      if (cmd === 'copy') {
        execCommandCalled = true;
        return true;
      }
      return false;
    },
  };
  const fakeWin = { location: { origin: 'http://192.168.56.10:8080' } };
  const fakeNav = {}; // Plain HTTP origin where navigator.clipboard is undefined

  const fn = new Function('window', 'document', 'navigator', 'setTimeout', scriptMatch[1]);
  fn(fakeWin, fakeDoc, fakeNav, () => {});

  assert.match(boxes.get('cmd-linux').textContent, /curl -fsSLO http:\/\/192\.168\.56\.10:8080\/rocky_root_id_ed25519/);
  assert.match(boxes.get('cmd-win').textContent, /-OutFile "\.\\rocky_root_id_ed25519"/);
  assert.match(boxes.get('cmd-win').textContent, /icacls "\.\\rocky_root_id_ed25519" \/inheritance:r \/grant:r "\$env:USERNAME:R"/);
  assert.match(boxes.get('cmd-win').textContent, /ssh -i \.\\rocky_root_id_ed25519 rocky@172\.16\.0\.12/);
  assert.match(boxes.get('cmd-server').textContent, /curl -fsSL http:\/\/192\.168\.56\.10:8080\/apply_ssh_key_from_web\.sh \| sudo bash/);

  const linuxCopyBtn = boxes.get('cmd-linux').children[0];
  await linuxCopyBtn.onclick();
  assert.equal(execCommandCalled, true, 'Expected execCommand("copy") fallback over plain HTTP');
  assert.match(copiedViaExecCommand, /curl -fsSLO http:\/\/192\.168\.56\.10:8080\/rocky_root_id_ed25519/);
  assert.equal(linuxCopyBtn.textContent, '복사됨');
});

test('custom config substitutes cleanly across snippets and scripts and passes bash -n', () => {
  const { config, errors } = normalizeConfig({
    targetIp: '10.20.30.40',
    prefixLen: '16',
    gateway: '10.20.0.1',
    dns1: '9.9.9.9',
    dns2: '1.0.0.1',
    vmUser: 'student',
    webPort: '9090',
    keyName: 'lab_key',
    keyPath: '/root/.ssh/lab_ed25519',
    imgPath: '/opt/gns3/images/QEMU/custom-rocky.qcow2',
    isoPath: '/opt/gns3/images/QEMU/custom-seed.iso',
    labPassword: 'CustomLab!2026',
  });

  assert.deepEqual(errors, {});
  const snippets = buildSnippets(config);
  const scripts = buildScripts(config);

  assert.match(snippets.m1_static, /address1=10\.20\.30\.40\/16,10\.20\.0\.1/);
  assert.match(snippets.m1_sudo_pw_ssh, /90-student/);
  assert.match(snippets.m3_live_apply, /:9090\/apply_ssh_key_from_web\.sh/);
  assert.match(snippets.verify_allow, /ssh -i \.\/lab_key student@10\.20\.30\.40/);
  assert.match(scripts['setup_rocky_image.sh'], /IMG_PATH="\/opt\/gns3\/images\/QEMU\/custom-rocky\.qcow2"/);
  assert.match(scripts['create_seed_iso.sh'], /ISO_PATH="\/opt\/gns3\/images\/QEMU\/custom-seed\.iso"/);
  assert.match(scripts['deploy_ssh_key_portal.sh'], /WEB_PORT="9090"/);

  for (const [name, content] of Object.entries(scripts)) {
    assertBashSyntaxValid(content, `custom ${name}`);
  }
});

test('Review Focus: rejects shell metacharacters and falls back to safe defaults', () => {
  const { config, errors } = normalizeConfig({
    imgPath: '/opt/img.qcow2; rm -rf /',
    isoPath: '/opt/$(whoami).iso',
    vmUser: 'rocky`id`',
    keyName: 'bad"name\nwhoami',
    labPassword: 'pw$(id)123',
  });

  assert.ok(errors.imgPath);
  assert.ok(errors.isoPath);
  assert.ok(errors.vmUser);
  assert.ok(errors.keyName);
  assert.ok(errors.labPassword);

  assert.equal(config.imgPath, DEFAULT_CONFIG.imgPath);
  assert.equal(config.isoPath, DEFAULT_CONFIG.isoPath);
  assert.equal(config.vmUser, DEFAULT_CONFIG.vmUser);
  assert.equal(config.keyName, DEFAULT_CONFIG.keyName);
  assert.equal(config.labPassword, DEFAULT_CONFIG.labPassword);

  for (const [name, content] of Object.entries(buildScripts(config))) {
    assertBashSyntaxValid(content, `fallback ${name}`);
  }
});

test('Review Focus: rejects invalid IPv4, CIDR prefix, and port with clear errors', () => {
  const { config, errors } = normalizeConfig({
    targetIp: '999.168.0.1',
    gateway: '172.16.0',
    dns1: '256.8.8.8',
    prefixLen: '33',
    webPort: '70000',
  });

  assert.ok(errors.targetIp);
  assert.ok(errors.gateway);
  assert.ok(errors.dns1);
  assert.ok(errors.prefixLen);
  assert.ok(errors.webPort);

  assert.equal(config.targetIp, DEFAULT_CONFIG.targetIp);
  assert.equal(config.gateway, DEFAULT_CONFIG.gateway);
  assert.equal(config.dns1, DEFAULT_CONFIG.dns1);
  assert.equal(config.prefixLen, DEFAULT_CONFIG.prefixLen);
  assert.equal(config.webPort, DEFAULT_CONFIG.webPort);

  const zeroCase = normalizeConfig({ prefixLen: '0', webPort: '0' });
  assert.ok(zeroCase.errors.prefixLen);
  assert.ok(zeroCase.errors.webPort);
});

test('Review Focus: rejects single quotes in labPassword', () => {
  const { config, errors } = normalizeConfig({
    labPassword: "abc'def123",
  });
  assert.ok(errors.labPassword);
  assert.equal(config.labPassword, DEFAULT_CONFIG.labPassword);
});

test('Review Focus: strips trailing .pub from keyPath and rejects relative paths', () => {
  const pubCase = normalizeConfig({ keyPath: '/root/.ssh/custom_ed25519.pub' });
  assert.deepEqual(pubCase.errors, {});
  assert.equal(pubCase.config.keyPath, '/root/.ssh/custom_ed25519');
  assert.doesNotMatch(buildScripts(pubCase.config)['setup_rocky_image.sh'], /\.pub\.pub/);

  const relCase = normalizeConfig({ keyPath: 'relative/id_ed25519' });
  assert.ok(relCase.errors.keyPath);
  assert.equal(relCase.config.keyPath, DEFAULT_CONFIG.keyPath);
});

test('Review Focus: keyName rejects dot traversal and leading hyphens', () => {
  for (const badName of ['.', '..', 'key..name', '-R', '.hidden']) {
    const { config, errors } = normalizeConfig({ keyName: badName });
    assert.ok(errors.keyName, `Expected error for keyName=${badName}`);
    assert.equal(config.keyName, DEFAULT_CONFIG.keyName);
  }
});

test('Review Focus: empty optional dns2 produces clean single-DNS Bash and YAML', () => {
  const { config, errors } = normalizeConfig({ dns2: '' });
  assert.deepEqual(errors, {});
  assert.equal(config.dns2, '');

  const scripts = buildScripts(config);
  const snippets = buildSnippets(config);

  assert.match(scripts['setup_rocky_image.sh'], /DNS="8\.8\.8\.8;"/);
  assert.doesNotMatch(scripts['setup_rocky_image.sh'], /8\.8\.8\.8;;/);
  assert.match(snippets.m1_static, /dns=8\.8\.8\.8;/);
  assert.doesNotMatch(scripts['create_seed_iso.sh'], /-\s*\$\{DNS2\}/);
  assert.doesNotMatch(scripts['deploy_ssh_key_portal.sh'], /-\s*\$\{DNS2\}/);

  for (const [name, content] of Object.entries(scripts)) {
    assertBashSyntaxValid(content, `single-dns ${name}`);
  }
});
