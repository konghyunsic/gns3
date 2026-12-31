export const LAB_MODULES = Object.freeze([
  {
    id: 'rocky-image',
    title: 'GNS3 Rocky Linux 10 이미지 설정 & SSH 키 배포',
    summary:
      'GNS3 VM 위에서 Cloud ↔ Ethernet Hub ↔ Rocky Linux 10 토폴로지를 구성하고, virt-customize · cloud-init(seed.iso) · SSH 인증키 배포 웹 포털 3가지 방식으로 키 전용 접속 환경을 구축합니다.',
    href: './labs/rocky-image/',
    storageKey: 'gns3-lab:rocky-image:checklist',
    totalSteps: 8,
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

function renderHub() {
  const grid = document.getElementById('module-grid');
  const totalSummary = document.getElementById('hub-progress-summary');
  if (!grid) return;

  grid.replaceChildren();
  let sumDone = 0;
  let sumTotal = 0;

  LAB_MODULES.forEach((mod) => {
    const done = readCompletedCount(mod.storageKey, mod.totalSteps);
    const pct = mod.totalSteps > 0 ? Math.round((done / mod.totalSteps) * 100) : 0;
    sumDone += done;
    sumTotal += mod.totalSteps;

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
    meta.textContent = `원본 PDF: ${mod.sourcePdf}`;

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
    cta.href = mod.href;
    cta.textContent = done > 0 ? '실습 이어하기 →' : '실습 시작하기 →';

    progress.append(label, track, cta);
    card.append(top, progress);
    grid.appendChild(card);
  });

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
    '새 GNS3 실습 교안(PDF)이 추가되면 labs/<module>/ 폴더와 assets/hub.js 레지스트리에 항목을 등록해 바로 확장할 수 있습니다.';
  pTop.append(pChip, pTitle, pDesc);
  placeholder.appendChild(pTop);
  grid.appendChild(placeholder);

  if (totalSummary) {
    const overallPct = sumTotal > 0 ? Math.round((sumDone / sumTotal) * 100) : 0;
    totalSummary.textContent = `수록 모듈 ${LAB_MODULES.length}개 · 전체 체크리스트 ${sumDone} / ${sumTotal} 완료 (${overallPct}%)`;
  }
}

document.addEventListener('DOMContentLoaded', renderHub);
