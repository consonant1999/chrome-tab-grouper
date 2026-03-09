import { getAllRules, invalidateRulesCache } from './rules.js';

// ── i18n helper ──

function msg(key, substitutions) {
  try { return chrome.i18n.getMessage(key, substitutions) || key; }
  catch { return key; }
}

// ── i18n DOM initialization ──

function initI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = msg(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.placeholder = msg(key);
  });
}

initI18n();
document.documentElement.lang = chrome.i18n.getUILanguage().replace('_', '-');

// ── Message wrapper (handles service worker disconnect) ──

function sendMessage(data) {
  return new Promise(resolve => {
    chrome.runtime.sendMessage(data, res => {
      if (chrome.runtime.lastError) {
        resolve({ error: msg('errorDisconnect') });
      } else {
        resolve(res);
      }
    });
  });
}

// ── Domain validation ──

function isValidDomain(d) {
  d = d.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return d === 'localhost' || (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(d) && !d.includes('..'));
}

// Zone 1 elements
const btnGroup = document.getElementById('btn-group');
const btnGroupAllWindows = document.getElementById('btn-group-all-windows');
const btnUngroup = document.getElementById('btn-ungroup');
const btnCollapse = document.getElementById('btn-collapse');
const btnUngroupAllWindows = document.getElementById('btn-ungroup-all-windows');
const ungroupAllSep = document.getElementById('ungroup-all-sep');
const statsEl = document.getElementById('stats');
const globalStatsEl = document.getElementById('global-stats');

// Zone 3 elements
const btnSettingsToggle = document.getElementById('btn-settings-toggle');
const settingsPanel = document.getElementById('settings-panel');
const settingsArrow = document.getElementById('settings-arrow');
const toggleAuto = document.getElementById('toggle-auto');
const toggleCollapse = document.getElementById('toggle-collapse');
const toggleOther = document.getElementById('toggle-other');
const btnRulesToggle = document.getElementById('btn-rules-toggle');
const rulesPanel = document.getElementById('rules-panel');
const rulesArrow = document.getElementById('rules-arrow');
const rulesCount = document.getElementById('rules-count');
const rulesList = document.getElementById('rules-list');
const btnAddRule = document.getElementById('btn-add-rule');

// ── Inline button feedback helper ──

function buttonFeedback(btn, text, className, restoreText, duration = 2000) {
  btn.textContent = text;
  if (className) btn.classList.add(className);
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = restoreText;
    if (className) btn.classList.remove(className);
    btn.disabled = false;
  }, duration);
}

// ── Inline confirmation (double-click pattern) ──

function confirmAction(btn, action) {
  if (btn.dataset.confirming === 'true') {
    btn.dataset.confirming = 'false';
    clearTimeout(btn._confirmTimer);
    btn.classList.remove('confirming');
    action();
    return;
  }
  btn.dataset.confirming = 'true';
  const original = btn.textContent;
  btn.textContent = msg('confirmTap');
  btn.classList.add('confirming');
  btn._confirmTimer = setTimeout(() => {
    btn.textContent = original;
    btn.dataset.confirming = 'false';
    btn.classList.remove('confirming');
  }, 3000);
}

// ── Stats ──

let cachedTotal = 0;

async function refreshStats() {
  const res = await sendMessage({ action: 'getStats' });
  if (res && !res.error) {
    cachedTotal = res.total;
    if (res.ungrouped === 0) {
      statsEl.textContent = msg('statsAllGrouped', [String(res.total)]);
      statsEl.classList.add('all-grouped');
      statsEl.style.fontWeight = '';
      btnGroup.textContent = msg('btnAllGrouped');
      btnGroup.disabled = true;
      btnGroup.classList.add('all-grouped');
    } else {
      statsEl.textContent = msg('statsUngrouped', [String(res.ungrouped), String(res.total)]);
      statsEl.classList.remove('all-grouped');
      statsEl.style.fontWeight = '600';
      btnGroup.textContent = msg('btnGroup');
      btnGroup.disabled = false;
      btnGroup.classList.remove('all-grouped');
      btnGroup.classList.remove('done');
    }
  }
}

async function refreshGlobalStats() {
  const res = await sendMessage({ action: 'getGlobalStats' });
  if (!res || res.error || res.totalWindows <= 1) {
    globalStatsEl.hidden = true;
    btnGroupAllWindows.hidden = true;
    btnUngroupAllWindows.hidden = true;
    ungroupAllSep.hidden = true;
    return;
  }
  globalStatsEl.hidden = false;
  btnGroupAllWindows.hidden = false;
  btnUngroupAllWindows.hidden = false;
  ungroupAllSep.hidden = false;
  globalStatsEl.textContent = msg('windowCount', [String(res.totalWindows), String(res.totalTabs)]);
}

// ── Zone 1: Primary action — Group all ──

btnGroup.addEventListener('click', async () => {
  btnGroup.disabled = true;
  btnGroup.textContent = msg('btnGrouping');
  const res = await sendMessage({ action: 'groupAll' });
  if (res?.success) {
    const r = res.results;
    const count = r.grouped + (r.other || 0);
    btnGroup.textContent = msg('btnDoneCount', [String(count)]);
    btnGroup.classList.add('done');
    setTimeout(() => refreshStats(), 2000);
  } else {
    btnGroup.textContent = res?.error || msg('errorDisconnect');
    setTimeout(() => {
      btnGroup.textContent = msg('btnGroup');
      btnGroup.disabled = false;
    }, 2000);
  }
  refreshGlobalStats();
});

// ── Group all windows ──

btnGroupAllWindows.addEventListener('click', async () => {
  btnGroupAllWindows.disabled = true;
  btnGroupAllWindows.textContent = msg('btnGrouping');
  const res = await sendMessage({ action: 'groupAllWindows' });
  if (res?.success) {
    const r = res.results;
    buttonFeedback(btnGroupAllWindows, msg('btnDoneCount', [String(r.grouped)]), null, msg('btnGroupAllWindows'));
    refreshStats();
  } else {
    buttonFeedback(btnGroupAllWindows, res?.error || msg('errorDisconnect'), null, msg('btnGroupAllWindows'));
  }
  refreshGlobalStats();
});

// ── Collapse all ──

btnCollapse.addEventListener('click', async () => {
  const res = await sendMessage({ action: 'collapseAll' });
  if (res?.success) {
    buttonFeedback(btnCollapse, msg('btnDoneCollapse'), null, msg('linkCollapse'));
  }
});

// ── Ungroup all (with confirm) ──

btnUngroup.addEventListener('click', () => {
  confirmAction(btnUngroup, async () => {
    const res = await sendMessage({ action: 'ungroupAll' });
    if (res?.success) {
      buttonFeedback(btnUngroup, msg('btnDoneUngroup'), null, msg('linkUngroup'));
      refreshStats();
      refreshGlobalStats();
    }
  });
});

// ── Ungroup all windows (with confirm) ──

btnUngroupAllWindows.addEventListener('click', () => {
  confirmAction(btnUngroupAllWindows, async () => {
    const res = await sendMessage({ action: 'ungroupAllWindows' });
    if (res?.success) {
      buttonFeedback(btnUngroupAllWindows, msg('btnDoneUngroup'), null, msg('linkUngroupAllWindows'));
      refreshStats();
      refreshGlobalStats();
    }
  });
});

// ── Zone 3: Settings ──

btnSettingsToggle.addEventListener('click', () => {
  const willOpen = !settingsPanel.classList.contains('open');
  settingsPanel.classList.toggle('open', willOpen);
  settingsArrow.classList.toggle('expanded', willOpen);
  btnSettingsToggle.setAttribute('aria-expanded', String(willOpen));
});

chrome.storage.sync.get(['autoGroup', 'autoCollapse', 'groupOther'], (data) => {
  toggleAuto.checked = data.autoGroup !== undefined ? data.autoGroup : true;
  toggleCollapse.checked = data.autoCollapse !== undefined ? data.autoCollapse : true;
  toggleOther.checked = data.groupOther || false;
});

toggleAuto.addEventListener('click', () => {
  chrome.storage.sync.set({ autoGroup: toggleAuto.checked });
});

toggleCollapse.addEventListener('click', () => {
  chrome.storage.sync.set({ autoCollapse: toggleCollapse.checked });
});

toggleOther.addEventListener('click', () => {
  chrome.storage.sync.set({ groupOther: toggleOther.checked });
});

// ── Rules panel ──

btnRulesToggle.addEventListener('click', () => {
  const willOpen = !rulesPanel.classList.contains('open');
  rulesPanel.classList.toggle('open', willOpen);
  rulesArrow.classList.toggle('expanded', willOpen);
  btnRulesToggle.setAttribute('aria-expanded', String(willOpen));
});

// ── Drag state ──

let dragSrcItem = null;

function createRuleItem(rule) {
  const item = document.createElement('div');
  item.className = 'rule-item';
  item.draggable = true;
  item.dataset.ruleId = rule.id;

  // Drag handle
  const handle = document.createElement('span');
  handle.className = 'drag-handle';
  handle.textContent = '\u2807';
  handle.title = msg('dragToReorder');

  const dot = document.createElement('span');
  dot.className = `rule-color color-${rule.color}`;

  const name = document.createElement('span');
  name.className = 'rule-name';
  name.textContent = rule.name;
  if (!rule.enabled) name.style.opacity = '0.4';

  const domains = document.createElement('span');
  domains.className = 'rule-domains';
  domains.textContent = rule.domains.slice(0, 3).join(', ') + (rule.domains.length > 3 ? '...' : '');
  domains.title = rule.domains.join(', ');

  const actions = document.createElement('span');
  actions.className = 'rule-actions';

  if (rule.builtin) {
    const toggleBtn = document.createElement('button');
    toggleBtn.className = `btn-icon btn-toggle ${!rule.enabled ? 'disabled' : ''}`;
    toggleBtn.textContent = rule.enabled ? msg('toggleOn') : msg('toggleOff');
    toggleBtn.title = rule.enabled ? msg('toggleOff') : msg('toggleOn');
    toggleBtn.setAttribute('aria-label', `${rule.enabled ? msg('toggleOff') : msg('toggleOn')} ${rule.name}`);
    toggleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      let { disabledBuiltins = [] } = await chrome.storage.sync.get('disabledBuiltins');
      if (rule.enabled) {
        disabledBuiltins.push(rule.id);
      } else {
        disabledBuiltins = disabledBuiltins.filter(id => id !== rule.id);
      }
      await chrome.storage.sync.set({ disabledBuiltins });
      invalidateRulesCache();
      renderRules();
    });
    actions.appendChild(toggleBtn);
  } else {
    const delBtn = document.createElement('button');
    delBtn.className = 'btn-icon';
    delBtn.textContent = '\u00d7';
    delBtn.setAttribute('aria-label', `${msg('deleteRule')} ${rule.name}`);
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm(msg('confirmDeleteRule', [rule.name]))) return;
      let { customRules = [] } = await chrome.storage.sync.get('customRules');
      customRules = customRules.filter(r => r.id !== rule.id);
      await chrome.storage.sync.set({ customRules });
      invalidateRulesCache();
      renderRules();
    });
    actions.appendChild(delBtn);
  }

  // Header row (clickable to expand)
  const header = document.createElement('div');
  header.className = 'rule-header';
  const chevron = document.createElement('span');
  chevron.className = 'rule-chevron';
  chevron.textContent = '\u203A';

  header.append(handle, dot, name, domains, chevron, actions);
  header.setAttribute('aria-expanded', 'false');
  header.setAttribute('role', 'button');
  header.setAttribute('tabindex', '0');
  header.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      header.click();
    }
  });

  // Expand/collapse detail on header click
  header.addEventListener('click', (e) => {
    if (e.target.closest('.rule-actions') || e.target.closest('.drag-handle')) return;
    const detail = item.querySelector('.rule-detail');
    if (detail) {
      detail.remove();
      item.classList.remove('expanded');
    } else {
      item.classList.add('expanded');
      item.appendChild(createRuleDetail(rule));
    }
    header.setAttribute('aria-expanded', String(item.classList.contains('expanded')));
  });

  // Drag events
  item.addEventListener('dragstart', (e) => {
    dragSrcItem = item;
    item.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', rule.id);
  });

  item.addEventListener('dragend', () => {
    item.classList.remove('dragging');
    rulesList.querySelectorAll('.rule-item').forEach(el => el.classList.remove('drag-over-above', 'drag-over-below'));
    dragSrcItem = null;
    saveDragOrder();
  });

  item.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (item === dragSrcItem) return;
    const rect = item.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    item.classList.remove('drag-over-above', 'drag-over-below');
    if (e.clientY < midY) {
      item.classList.add('drag-over-above');
    } else {
      item.classList.add('drag-over-below');
    }
  });

  item.addEventListener('dragleave', () => {
    item.classList.remove('drag-over-above', 'drag-over-below');
  });

  item.addEventListener('drop', (e) => {
    e.preventDefault();
    item.classList.remove('drag-over-above', 'drag-over-below');
    if (!dragSrcItem || dragSrcItem === item) return;
    const rect = item.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    if (e.clientY < midY) {
      rulesList.insertBefore(dragSrcItem, item);
    } else {
      rulesList.insertBefore(dragSrcItem, item.nextSibling);
    }
  });

  item.append(header);
  return item;
}

function createRuleDetail(rule) {
  const detail = document.createElement('div');
  detail.className = 'rule-detail';

  const tagsContainer = document.createElement('div');
  tagsContainer.className = 'domain-tags';

  const addedSet = new Set(rule._addedDomains || []);

  for (const domain of rule.domains) {
    tagsContainer.appendChild(createDomainTag(domain, addedSet.has(domain), rule));
  }

  detail.appendChild(tagsContainer);

  // Add domain input row
  const addRow = document.createElement('div');
  addRow.className = 'domain-add-row';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'domain-input';
  input.placeholder = msg('addDomain');
  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      const val = input.value.trim().toLowerCase();
      if (!val || !isValidDomain(val)) {
        input.classList.add('input-error');
        const existingErr = addRow.querySelector('.domain-error');
        if (!existingErr) {
          const errMsg = document.createElement('span');
          errMsg.className = 'domain-error';
          errMsg.textContent = msg('errorInvalidDomain');
          addRow.appendChild(errMsg);
        }
        setTimeout(() => {
          input.classList.remove('input-error');
          const err = addRow.querySelector('.domain-error');
          if (err) err.remove();
        }, 1500);
        return;
      }
      if (rule.domains.includes(val)) { input.value = ''; return; }
      if (rule.builtin) {
        const { builtinOverrides = {} } = await chrome.storage.sync.get('builtinOverrides');
        const ov = builtinOverrides[rule.id] || { added: [], removed: [] };
        ov.removed = (ov.removed || []).filter(d => d !== val);
        if (!ov.added) ov.added = [];
        ov.added.push(val);
        builtinOverrides[rule.id] = ov;
        await chrome.storage.sync.set({ builtinOverrides });
      } else {
        const { customRules = [] } = await chrome.storage.sync.get('customRules');
        const cr = customRules.find(r => r.id === rule.id);
        if (cr && !cr.domains.includes(val)) cr.domains.push(val);
        await chrome.storage.sync.set({ customRules });
      }
      invalidateRulesCache();
      renderRules();
    }
  });
  addRow.appendChild(input);

  if (rule.builtin) {
    const resetBtn = document.createElement('button');
    resetBtn.className = 'btn-reset';
    resetBtn.textContent = msg('resetRule');
    resetBtn.addEventListener('click', async () => {
      if (!confirm(msg('confirmResetRule', [rule.name]))) return;
      const { builtinOverrides = {} } = await chrome.storage.sync.get('builtinOverrides');
      delete builtinOverrides[rule.id];
      await chrome.storage.sync.set({ builtinOverrides });
      invalidateRulesCache();
      renderRules();
    });
    addRow.appendChild(resetBtn);
  }

  detail.appendChild(addRow);
  return detail;
}

function createDomainTag(domain, isAdded, rule) {
  const tag = document.createElement('span');
  tag.className = 'domain-tag' + (isAdded ? ' domain-tag-added' : '');

  const text = document.createElement('span');
  text.textContent = domain;

  const removeBtn = document.createElement('button');
  removeBtn.className = 'domain-tag-remove';
  removeBtn.textContent = '\u00d7';
  removeBtn.setAttribute('aria-label', `${msg('removeDomain')} ${domain}`);
  removeBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (rule.builtin) {
      const { builtinOverrides = {} } = await chrome.storage.sync.get('builtinOverrides');
      const ov = builtinOverrides[rule.id] || { added: [], removed: [] };
      if (isAdded) {
        ov.added = (ov.added || []).filter(d => d !== domain);
      } else {
        if (!ov.removed) ov.removed = [];
        ov.removed.push(domain);
      }
      if (!ov.added?.length && !ov.removed?.length) {
        delete builtinOverrides[rule.id];
      } else {
        builtinOverrides[rule.id] = ov;
      }
      await chrome.storage.sync.set({ builtinOverrides });
    } else {
      const { customRules = [] } = await chrome.storage.sync.get('customRules');
      const cr = customRules.find(r => r.id === rule.id);
      if (cr) cr.domains = cr.domains.filter(d => d !== domain);
      await chrome.storage.sync.set({ customRules });
    }
    invalidateRulesCache();
    renderRules();
  });

  tag.append(text, removeBtn);
  return tag;
}

async function saveDragOrder() {
  const items = rulesList.querySelectorAll('.rule-item');
  const newOrder = [...items].map(el => el.dataset.ruleId);
  await chrome.storage.sync.set({ groupOrder: newOrder });
  invalidateRulesCache();
}

async function renderRules() {
  invalidateRulesCache();
  const rules = await getAllRules();
  const { groupOrder } = await chrome.storage.sync.get('groupOrder');

  let orderedRules;
  if (groupOrder) {
    const idToRule = new Map(rules.map(r => [r.id, r]));
    orderedRules = [];
    const seen = new Set();
    for (const id of groupOrder) {
      if (idToRule.has(id) && !seen.has(id)) {
        orderedRules.push(idToRule.get(id));
        seen.add(id);
      }
    }
    for (const r of rules) {
      if (!seen.has(r.id)) orderedRules.push(r);
    }
  } else {
    orderedRules = rules;
  }

  rulesCount.textContent = orderedRules.length;
  rulesList.replaceChildren();
  if (orderedRules.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'rules-empty';
    empty.textContent = msg('rulesEmpty');
    rulesList.appendChild(empty);
  } else {
    for (const rule of orderedRules) {
      rulesList.appendChild(createRuleItem(rule));
    }
  }
}

// ── Add custom rule ──

btnAddRule.addEventListener('click', async () => {
  const domainInput = document.getElementById('input-domain');
  const nameInput = document.getElementById('input-name');
  const domain = domainInput.value.trim();
  const name = nameInput.value.trim();
  const color = document.getElementById('input-color').value;

  if (!domain || !name) return;
  if (name.length > 30) {
    nameInput.classList.add('input-error');
    setTimeout(() => nameInput.classList.remove('input-error'), 1500);
    return;
  }

  if (!isValidDomain(domain)) {
    domainInput.classList.add('input-error');
    setTimeout(() => domainInput.classList.remove('input-error'), 1500);
    return;
  }

  const { customRules = [] } = await chrome.storage.sync.get('customRules');

  const existing = customRules.find(r => r.name === name);
  if (existing) {
    if (!existing.domains.includes(domain)) {
      existing.domains.push(domain);
    }
  } else {
    customRules.push({
      id: 'custom-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()),
      name,
      color,
      domains: [domain],
      builtin: false,
      enabled: true
    });
  }

  await chrome.storage.sync.set({ customRules });
  invalidateRulesCache();
  domainInput.value = '';
  nameInput.value = '';
  renderRules();
});

// ── Theme toggle ──

const btnTheme = document.getElementById('btn-theme');
const THEME_ICONS = { auto: '\u25D4', light: '\u2600', dark: '\u263E' };
const THEME_CYCLE = ['auto', 'light', 'dark'];

async function initTheme() {
  const { theme = 'auto' } = await chrome.storage.sync.get('theme');
  applyTheme(theme);
}

function applyTheme(theme) {
  if (theme === 'auto') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
  btnTheme.textContent = THEME_ICONS[theme] || THEME_ICONS.auto;
  btnTheme.title = msg('themeToggle');
  btnTheme.setAttribute('aria-label', msg('themeToggle'));
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => {
  const { theme = 'auto' } = await chrome.storage.sync.get('theme');
  if (theme === 'auto') applyTheme('auto');
});

btnTheme.addEventListener('click', async () => {
  const { theme = 'auto' } = await chrome.storage.sync.get('theme');
  const nextIndex = (THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length;
  const next = THEME_CYCLE[nextIndex];
  await chrome.storage.sync.set({ theme: next });
  applyTheme(next);
});

initTheme();

// ── Onboarding ──

const onboardingBanner = document.getElementById('onboarding-banner');

const COLOR_MAP = {
  blue: 'var(--dot-blue)', purple: 'var(--dot-purple)', pink: 'var(--dot-pink)',
  red: 'var(--dot-red)', cyan: 'var(--dot-cyan)', green: 'var(--dot-green)',
  orange: 'var(--dot-orange)', yellow: 'var(--dot-yellow)', grey: 'var(--dot-grey)',
};

async function checkOnboarding() {
  const { onboardingPending, onboardingComplete, onboardingDeferred, onboardingDeferCount = 0 } =
    await chrome.storage.sync.get(['onboardingPending', 'onboardingComplete', 'onboardingDeferred', 'onboardingDeferCount']);
  if (!onboardingPending || onboardingComplete) return;

  const preview = await sendMessage({ action: 'previewGroup' });
  if (!preview || preview.error) return;

  // If previously deferred but not yet exhausted, show simplified one-line hint
  if (onboardingDeferred && onboardingDeferCount < 3) {
    onboardingBanner.hidden = false;
    onboardingBanner.className = 'onboarding-banner';
    onboardingBanner.replaceChildren();
    const hint = document.createElement('div');
    hint.className = 'onboarding-done-text';
    hint.style.marginBottom = '0';
    hint.textContent = msg('onboardingCta');
    hint.style.cursor = 'pointer';
    hint.style.textAlign = 'center';
    hint.style.fontWeight = '600';
    hint.style.color = 'var(--accent-primary)';
    hint.addEventListener('click', async () => {
      const res = await sendMessage({ action: 'groupAll' });
      if (res?.success) {
        dismissOnboarding();
        refreshStats();
      }
    });
    const skip = document.createElement('button');
    skip.className = 'onboarding-skip';
    skip.textContent = msg('onboardingSkip');
    skip.addEventListener('click', () => deferOnboarding(onboardingDeferCount));
    onboardingBanner.append(hint, skip);
    return;
  }

  // 3+ defers — permanently dismiss
  if (onboardingDeferred && onboardingDeferCount >= 3) {
    dismissOnboarding();
    return;
  }

  onboardingBanner.hidden = false;
  onboardingBanner.className = 'onboarding-banner';

  if (!preview.groups || preview.groups.length === 0 || preview.ungroupedCount === 0) {
    onboardingBanner.replaceChildren();
    const title = document.createElement('div');
    title.className = 'onboarding-title';
    title.textContent = msg('onboardingWelcome');
    const body = document.createElement('div');
    body.className = 'onboarding-done-text';
    body.textContent = msg('onboardingEmpty');
    const btn = document.createElement('button');
    btn.className = 'onboarding-cta';
    btn.textContent = msg('onboardingGotIt');
    btn.addEventListener('click', () => dismissOnboarding());
    onboardingBanner.append(title, body, btn);
    return;
  }

  showOnboardingStep1(preview);
}

function showOnboardingStep1(preview) {
  onboardingBanner.replaceChildren();
  const title = document.createElement('div');
  title.className = 'onboarding-title';
  title.textContent = msg('onboardingWelcome');

  const subtitle = document.createElement('div');
  subtitle.className = 'onboarding-subtitle';
  subtitle.textContent = msg('onboardingPreview', [String(preview.totalTabs), String(preview.groups.length)]);

  const chips = document.createElement('div');
  chips.className = 'onboarding-chips';
  const displayGroups = preview.groups.slice(0, 6);
  for (const g of displayGroups) {
    const chip = document.createElement('span');
    chip.className = 'onboarding-chip';
    const dot = document.createElement('span');
    dot.className = 'onboarding-chip-dot';
    dot.style.background = COLOR_MAP[g.color] || COLOR_MAP.grey;
    chip.append(dot, document.createTextNode(`${g.name} ${g.count}`));
    chips.appendChild(chip);
  }
  if (preview.groups.length > 6) {
    const more = document.createElement('span');
    more.className = 'onboarding-chip';
    more.textContent = msg('chipMore', [String(preview.groups.length - 6)]);
    chips.appendChild(more);
  }

  const cta = document.createElement('button');
  cta.className = 'onboarding-cta';
  cta.textContent = msg('onboardingCta');
  cta.addEventListener('click', async () => {
    cta.disabled = true;
    cta.textContent = msg('btnGrouping');
    const res = await sendMessage({ action: 'groupAll' });
    if (res?.success) {
      showOnboardingStep2(preview);
      refreshStats();
    } else {
      dismissOnboarding();
    }
  });

  const skip = document.createElement('button');
  skip.className = 'onboarding-skip';
  skip.textContent = msg('onboardingSkip');
  skip.addEventListener('click', () => deferOnboarding(0));

  onboardingBanner.append(title, subtitle, chips, cta, skip);
}

function showOnboardingStep2(preview) {
  onboardingBanner.replaceChildren();
  const done = document.createElement('div');
  done.className = 'onboarding-title';
  done.textContent = msg('onboardingDone', [String(preview.totalTabs), String(preview.groups.length)]);

  const tips = document.createElement('div');
  tips.className = 'onboarding-done-text';
  tips.textContent = msg('onboardingTip1');

  const btn = document.createElement('button');
  btn.className = 'onboarding-cta';
  btn.textContent = msg('onboardingGotIt');
  btn.addEventListener('click', () => dismissOnboarding());

  onboardingBanner.append(done, tips, btn);
}

function deferOnboarding(currentCount) {
  const newCount = currentCount + 1;
  if (newCount >= 3) {
    dismissOnboarding();
  } else {
    onboardingBanner.hidden = true;
    chrome.storage.sync.set({ onboardingDeferred: true, onboardingDeferCount: newCount });
  }
}

function dismissOnboarding() {
  onboardingBanner.hidden = true;
  chrome.storage.sync.set({ onboardingComplete: true, onboardingPending: false });
}

// ── Delayed Hint (Omnibox) ──

const footerHint = document.getElementById('footer-hint');
const hintTooltip = document.getElementById('hint-tooltip');

async function checkDelayedHint() {
  const { popupOpenCount = 0, hintShown } = await chrome.storage.sync.get(['popupOpenCount', 'hintShown']);
  const newCount = popupOpenCount + 1;
  await chrome.storage.sync.set({ popupOpenCount: newCount });

  if (hintShown) return;

  if (newCount > 5) {
    await chrome.storage.sync.set({ hintShown: true });
    return;
  }

  if (newCount >= 3 && newCount <= 5) {
    footerHint.classList.add('hint-pulse');
    hintTooltip.textContent = msg('hintTryIt');
    hintTooltip.hidden = false;
    footerHint.addEventListener('click', () => {
      footerHint.classList.remove('hint-pulse');
      hintTooltip.hidden = true;
      chrome.storage.sync.set({ hintShown: true });
    }, { once: true });
  }
}

// ── Init ──

refreshStats();
refreshGlobalStats();
renderRules();
checkOnboarding();
checkDelayedHint();
document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`;
