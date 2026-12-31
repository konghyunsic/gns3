export const LAB_MODULES = Object.freeze([
  {
    id: 'rocky-image',
    title: 'GNS3 Rocky Linux 10 이미지 설정 & SSH 키 배포',
    summary:
      'GNS3 VM 위에서 Cloud ↔ Ethernet Hub ↔ Rocky Linux 10 토폴로지를 구성하고, virt-customize · cloud-init(seed.iso) · SSH 인증키 배포 웹 포털 3가지 방식으로 키 전용 접속 환경을 구축합니다.',
    href: './labs/rocky-image/',
    labsHref: './rocky-image/',
    storageKey: 'gns3-lab:rocky-image:checklist',
    totalSteps: 8,
    categories: ['이미지·부팅', 'SSH·보안'],
    sourcePdf: 'GNS3 Rocky 이미지 설정.pdf',
    tags: ['GNS3 VM', 'Rocky Linux 10', 'virt-customize', 'cloud-init', 'SSH Key Portal'],
  },
]);

function readCompletedCount(storageKey, totalSteps) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return 0;
    return Math.min(parsed.length, totalSteps);
  } catch {
    return 0;
  }
}

function clearAllProgress() {
  try {
    LAB_MODULES.forEach((mod) => window.localStorage.removeItem(mod.storageKey));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function copyPlainText(text, button) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error('Clipboard API unavailable');
    }
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }

  const orig = button.dataset.origLabel || button.textContent;
  button.dataset.origLabel = orig;
  button.textContent = '복사됨 ✓';
  button.classList.add('is-copied');
  window.setTimeout(() => {
    button.textContent = orig;
    button.classList.remove('is-copied');
  }, 1500);
}

let activeFilter = 'all';

function renderHub() {
  const grid = document.getElementById('module-grid');
  const totalSummary = document.getElementById('hub-progress-summary');
  const progressBar = document.getElementById('hub-progressbar');
  const progressFill = document.getElementById('hub-progress-fill');
  if (!grid) return;

  const isLabsSubdir = grid.dataset.baseMode === 'labs';
  grid.replaceChildren();
  let sumDone = 0;
  let sumTotal = 0;

  LAB_MODULES.forEach((mod) => {
    const done = readCompletedCount(mod.storageKey, mod.totalSteps);
    const pct = mod.totalSteps > 0 ? Math.round((done / mod.totalSteps) * 100) : 0;
    sumDone += done;
    sumTotal += mod.totalSteps;

    const matchesFilter =
      activeFilter === 'all' || (Array.isArray(mod.categories) && mod.categories.includes(activeFilter));
    if (!matchesFilter) return;

    const card = document.createElement('article');
    card.className = 'module-card';

    const top = document.createElement('div');
    const tags = document.createElement('div');
    tags.className = 'module-tags';
    mod.tags.forEach((tag, idx) => {
      const chip = document.createElement('span');
      chip.className = idx === 0 ? 'chip chip-accent' : idx === 1 ? 'chip chip-mint' : 'chip';
      chip.textContent = tag;
      tags.appendChild(chip);
    });

    const title = document.createElement('h3');
    title.textContent = mod.title;

    const desc = document.createElement('p');
    desc.textContent = mod.summary;

    const meta = document.createElement('div');
    meta.className = 'module-meta';
    meta.textContent = `원본 교안: ${mod.sourcePdf}`;

    top.append(tags, title, desc, meta);

    const progress = document.createElement('div');
    progress.className = 'module-progress';

    const label = document.createElement('div');
    label.className = 'module-progress-label';
    const leftText = document.createElement('span');
    leftText.textContent = `실습 진행률 ${done} / ${mod.totalSteps}`;
    const rightText = document.createElement('span');
    rightText.textContent = `${pct}%`;
    label.append(leftText, rightText);

    const track = document.createElement('div');
    track.className = 'mini-bar-track';
    const fill = document.createElement('div');
    fill.className = 'mini-bar-fill';
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    const cta = document.createElement('a');
    cta.className = 'btn btn-primary';
    cta.href = isLabsSubdir ? mod.labsHref : mod.href;
    cta.textContent = done > 0 ? '실습 이어하기 →' : '실습 시작하기 →';

    progress.append(label, track, cta);
    card.append(top, progress);
    grid.appendChild(card);
  });

  if (activeFilter === 'all') {
    const placeholder = document.createElement('article');
    placeholder.className = 'module-card module-card-placeholder';
    const pTop = document.createElement('div');
    const pChip = document.createElement('span');
    pChip.className = 'chip';
    pChip.textContent = '확장 슬롯';
    const pTitle = document.createElement('h3');
    pTitle.textContent = '추가 GNS3 실습 모듈 예정';
    const pDesc = document.createElement('p');
    pDesc.textContent =
      '새 GNS3 실습 PDF가 추가되면 labs/<module>/ 폴더와 assets/hub.js의 LAB_MODULES에 항목을 등록해 바로 확장할 수 있습니다.';
    pTop.append(pChip, pTitle, pDesc);
    placeholder.appendChild(pTop);
    grid.appendChild(placeholder);
  }

  const overallPct = sumTotal > 0 ? Math.round((sumDone / sumTotal) * 100) : 0;
  if (totalSummary) {
    totalSummary.textContent = `수록 모듈 ${LAB_MODULES.length}개 · 전체 체크리스트 ${sumDone} / ${sumTotal} 완료 (${overallPct}%)`;
  }
  if (progressBar) {
    progressBar.setAttribute('aria-valuenow', String(overallPct));
  }
  if (progressFill) {
    progressFill.style.width = `${overallPct}%`;
  }
}

function initHubInteractions() {
  document.querySelectorAll('.filter-btn[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'all';
      document.querySelectorAll('.filter-btn[data-filter]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderHub();
    });
  });

  const resetBtn = document.getElementById('hub-reset-progress');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      clearAllProgress();
      renderHub();
    });
  }

  document.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-copy-text]');
    if (!btn) return;
    const text = btn.getAttribute('data-copy-text');
    if (text) {
      copyPlainText(text, btn);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHubInteractions();
  renderHub();
});
