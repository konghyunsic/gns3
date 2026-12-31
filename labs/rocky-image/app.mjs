import {
  DEFAULT_CONFIG,
  CHECKLIST_ITEMS,
  normalizeConfig,
  buildSnippets,
  buildScripts,
} from './templates.mjs';

const CONFIG_STORAGE_KEY = 'gns3-lab:rocky-image:config';
const CHECKLIST_STORAGE_KEY = 'gns3-lab:rocky-image:checklist';

let currentSnippets = {};
let currentScripts = {};

function safeReadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function readFormRawValues(form) {
  const raw = {};
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    const input = form.elements.namedItem(key);
    if (input && 'value' in input) {
      raw[key] = input.value;
    }
  }
  return raw;
}

function populateForm(form, config) {
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    const input = form.elements.namedItem(key);
    if (input && 'value' in input) {
      input.value = config[key] ?? DEFAULT_CONFIG[key];
    }
  }
}

function renderValidationErrors(form, errors) {
  const errorBox = document.getElementById('config-errors');
  const errorKeys = Object.keys(errors);

  for (const key of Object.keys(DEFAULT_CONFIG)) {
    const input = form.elements.namedItem(key);
    if (input && input.classList) {
      input.classList.toggle('is-invalid', Boolean(errors[key]));
    }
  }

  if (!errorBox) return;
  if (errorKeys.length === 0) {
    errorBox.hidden = true;
    errorBox.textContent = '';
    return;
  }

  errorBox.hidden = false;
  errorBox.replaceChildren();
  const title = document.createElement('strong');
  title.textContent = '입력값 확인 필요 (안전한 기본값으로 대체 적용됨):';
  const list = document.createElement('ul');
  for (const key of errorKeys) {
    const li = document.createElement('li');
    li.textContent = errors[key];
    list.appendChild(li);
  }
  errorBox.append(title, list);
}

function renderBindings(config) {
  const values = {
    targetIp: config.targetIp,
    cidr: `${config.targetIp}/${config.prefixLen}`,
    gateway: config.gateway,
    vmUser: config.vmUser,
    webPort: config.webPort,
    keyName: config.keyName,
  };

  document.querySelectorAll('[data-bind]').forEach((el) => {
    const key = el.getAttribute('data-bind');
    if (key && key in values) {
      el.textContent = values[key];
    }
  });
}

function renderCodeBlocks(config) {
  currentSnippets = buildSnippets(config);
  currentScripts = buildScripts(config);

  document.querySelectorAll('[data-snippet]').forEach((el) => {
    const key = el.getAttribute('data-snippet');
    if (key && key in currentSnippets) {
      el.textContent = currentSnippets[key];
    }
  });

  document.querySelectorAll('[data-script]').forEach((el) => {
    const name = el.getAttribute('data-script');
    if (name && name in currentScripts) {
      el.textContent = currentScripts[name];
    }
  });
}

async function copyText(text, button) {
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

  const original = button.dataset.origLabel || button.textContent;
  button.dataset.origLabel = original;
  button.textContent = '복사됨 ✓';
  button.classList.add('is-copied');
  window.setTimeout(() => {
    button.textContent = original;
    button.classList.remove('is-copied');
  }, 1500);
}

function downloadScript(filename, content) {
  const blob = new Blob([content], { type: 'text/x-shellscript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function initTabs() {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  if (tabs.length === 0) return;

  const activate = (targetTab, updateHash = false) => {
    tabs.forEach((tab) => {
      const selected = tab === targetTab;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panelId = tab.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;
      if (panel) {
        panel.hidden = !selected;
      }
    });

    if (updateHash) {
      const slug = targetTab.id.replace(/^tab-/, '');
      window.history.replaceState(null, '', `#${slug}`);
    }
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab, true));
    tab.addEventListener('keydown', (e) => {
      let nextIndex = null;
      if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIndex = 0;
      else if (e.key === 'End') nextIndex = tabs.length - 1;

      if (nextIndex !== null) {
        e.preventDefault();
        tabs[nextIndex].focus();
        activate(tabs[nextIndex], true);
      }
    });
  });

  const hash = window.location.hash.replace(/^#/, '');
  const hashTab = hash ? document.getElementById(`tab-${hash}`) : null;
  if (hashTab && tabs.includes(hashTab)) {
    activate(hashTab, false);
  }
}

function initChecklist() {
  const listEl = document.getElementById('checklist-items');
  const barEl = document.getElementById('checklist-bar');
  const summaryEl = document.getElementById('checklist-summary');
  const headerPill = document.getElementById('header-progress');
  const resetBtn = document.getElementById('reset-checklist-btn');
  if (!listEl) return;

  const validIds = new Set(CHECKLIST_ITEMS.map((item) => item.id));
  const saved = safeReadJson(CHECKLIST_STORAGE_KEY, []);
  const checkedSet = new Set(Array.isArray(saved) ? saved.filter((id) => validIds.has(id)) : []);

  const updateProgress = () => {
    const done = checkedSet.size;
    const total = CHECKLIST_ITEMS.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    if (barEl) barEl.style.width = `${pct}%`;
    if (summaryEl) summaryEl.textContent = `${done} / ${total} 단계 완료 (${pct}%)`;
    if (headerPill) headerPill.textContent = `체크 ${done} / ${total}`;
    safeWriteJson(CHECKLIST_STORAGE_KEY, Array.from(checkedSet));
  };

  const renderList = () => {
    listEl.replaceChildren();
    CHECKLIST_ITEMS.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'checklist-item';
      const isDone = checkedSet.has(item.id);
      if (isDone) li.classList.add('is-done');

      const label = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isDone;
      cb.addEventListener('change', () => {
        if (cb.checked) checkedSet.add(item.id);
        else checkedSet.delete(item.id);
        li.classList.toggle('is-done', cb.checked);
        updateProgress();
      });

      const body = document.createElement('span');
      const phase = document.createElement('span');
      phase.className = 'checklist-phase';
      phase.textContent = `[${item.phase}]`;
      const text = document.createElement('span');
      text.className = 'checklist-label';
      text.textContent = item.label;

      body.append(phase, text);
      label.append(cb, body);
      li.appendChild(label);
      listEl.appendChild(li);
    });
    updateProgress();
  };

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      checkedSet.clear();
      renderList();
    });
  }

  renderList();
}

function initActions() {
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;

    const snippetKey = btn.getAttribute('data-copy-target');
    if (snippetKey && snippetKey in currentSnippets) {
      copyText(currentSnippets[snippetKey], btn);
      return;
    }

    const copyScriptName = btn.getAttribute('data-copy-script');
    if (copyScriptName && copyScriptName in currentScripts) {
      copyText(currentScripts[copyScriptName], btn);
      return;
    }

    const downloadName = btn.getAttribute('data-download');
    if (downloadName && downloadName in currentScripts) {
      downloadScript(downloadName, currentScripts[downloadName]);
    }
  });
}

function initCustomizer() {
  const form = document.getElementById('config-form');
  const resetBtn = document.getElementById('reset-config-btn');
  if (!form) return;

  const savedRaw = safeReadJson(CONFIG_STORAGE_KEY, {});
  const initial = normalizeConfig(savedRaw);
  populateForm(form, initial.config);

  const applyFromForm = () => {
    const raw = readFormRawValues(form);
    const { config, errors } = normalizeConfig(raw);
    renderValidationErrors(form, errors);
    renderBindings(config);
    renderCodeBlocks(config);
    if (Object.keys(errors).length === 0) {
      safeWriteJson(CONFIG_STORAGE_KEY, config);
    }
  };

  form.addEventListener('input', applyFromForm);
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      populateForm(form, DEFAULT_CONFIG);
      safeWriteJson(CONFIG_STORAGE_KEY, DEFAULT_CONFIG);
      applyFromForm();
    });
  }

  applyFromForm();
}

document.addEventListener('DOMContentLoaded', () => {
  initCustomizer();
  initTabs();
  initChecklist();
  initActions();
});
