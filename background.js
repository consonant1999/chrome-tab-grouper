import { matchTabToRule, getAllRules, invalidateRulesCache, getGroupOrder } from './rules.js';

const DEBUG = false;
function log(...args) { if (DEBUG) console.log('[TG]', ...args); }
function warn(...args) { if (DEBUG) console.warn('[TG]', ...args); }

log('Service worker loaded v3.0.0');

// ── Settings cache (invalidated via storage.onChanged) ──

let _settings = null;

async function getSettings() {
  if (_settings) return _settings;
  const data = await chrome.storage.sync.get(['autoGroup', 'autoCollapse', 'groupOther']);
  _settings = {
    autoGroup: data.autoGroup ?? true,
    autoCollapse: data.autoCollapse ?? true,
    groupOther: data.groupOther ?? false,
  };
  return _settings;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync') {
    _settings = null;
    if (changes.customRules || changes.disabledBuiltins || changes.builtinOverrides) invalidateRulesCache();
  }
});

// ── Badge: show ungrouped tab count ──

let badgeTimer;
function debouncedUpdateBadge() {
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(updateBadge, 100);
}

async function updateBadge() {
  try {
    const tabs = await chrome.tabs.query({});
    const ungrouped = tabs.filter(
      t => t.groupId === -1 && t.url && !t.url.startsWith('chrome://') && !t.url.startsWith('chrome-extension://')
    ).length;
    chrome.action.setBadgeText({ text: ungrouped > 0 ? String(ungrouped) : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
  } catch { /* ignore */ }
}

// ── Retry helper ──

async function retry(fn, label = '', max = 3) {
  for (let i = 0; i < max; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i < max - 1 && (e.message || '').includes('cannot be edited')) {
        warn(`Retry ${i+1} (${label}): ${e.message}`);
        await new Promise(r => setTimeout(r, 50 * (i + 1)));
        continue;
      }
      throw e;
    }
  }
}

// ── i18n helper ──

function msg(key, substitutions) {
  try { return chrome.i18n.getMessage(key, substitutions) || key; }
  catch { return key; }
}

// ── Group a single tab (for auto-group on navigation) ──

async function groupTab(tab, rules) {
  if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) return null;
  const rule = matchTabToRule(tab.url, rules);
  if (!rule) return null;

  if (tab.groupId !== -1) {
    try {
      const g = await chrome.tabGroups.get(tab.groupId);
      if (g.title === rule.name) return 'already';
    } catch {}
  }

  const groups = await chrome.tabGroups.query({ windowId: tab.windowId });
  const existing = groups.find(g => g.title === rule.name);

  if (existing) {
    try {
      await retry(() => chrome.tabs.group({ tabIds: [tab.id], groupId: existing.id }), 'single-existing');
      if (existing.color !== rule.color) {
        try { await retry(() => chrome.tabGroups.update(existing.id, { color: rule.color }), 'single-recolor'); } catch {}
      }
      return rule.name;
    } catch (e) {
      if ((e.message || '').includes('No group with id')) {
        // Group was dissolved — fall through to create new
      } else { throw e; }
    }
  }

  {
    const gid = await chrome.tabs.group({ tabIds: [tab.id], createProperties: { windowId: tab.windowId } });
    await retry(() => chrome.tabGroups.update(gid, { title: rule.name, color: rule.color }), 'single-new');
  }
  return rule.name;
}

// ── Auto-collapse ──

async function autoCollapseOtherGroups(windowId, activeGroupId) {
  const groups = await chrome.tabGroups.query({ windowId });
  await Promise.all(
    groups
      .filter(g => g.id !== activeGroupId && !g.collapsed)
      .map(g => chrome.tabGroups.update(g.id, { collapsed: true }).catch(() => {}))
  );
}

// ── Concurrency guard (per-window) ──

const groupingWindows = new Set();

// ── Reorder groups by user-defined order ──

async function reorderGroups(windowId) {
  const orderedNames = await getGroupOrder();
  orderedNames.push(msg('groupOther'));

  const allGroups = await chrome.tabGroups.query({ windowId });
  if (allGroups.length <= 1) return;

  const allTabs = await chrome.tabs.query({ windowId });
  const nameToGroupId = new Map(allGroups.map(g => [g.title, g.id]));

  const desiredOrder = [];
  for (const name of orderedNames) {
    if (nameToGroupId.has(name)) {
      desiredOrder.push(nameToGroupId.get(name));
      nameToGroupId.delete(name);
    }
  }
  for (const [, gid] of nameToGroupId) desiredOrder.push(gid);

  // Check if already in correct order
  const groupFirstIndex = new Map();
  for (const tab of allTabs) {
    if (tab.groupId !== -1 && !groupFirstIndex.has(tab.groupId)) {
      groupFirstIndex.set(tab.groupId, tab.index);
    }
  }
  const currentOrder = [...desiredOrder]
    .filter(gid => groupFirstIndex.has(gid))
    .sort((a, b) => groupFirstIndex.get(a) - groupFirstIndex.get(b));

  if (desiredOrder.every((gid, i) => currentOrder[i] === gid)) {
    log('Groups already in correct order');
    return;
  }

  // Move tabs group by group
  const pinnedCount = allTabs.filter(t => t.pinned).length;
  let nextIndex = pinnedCount;
  for (const groupId of desiredOrder) {
    const groupTabs = allTabs
      .filter(t => t.groupId === groupId)
      .sort((a, b) => a.index - b.index);
    if (groupTabs.length === 0) continue;
    await chrome.tabs.move(groupTabs.map(t => t.id), { index: nextIndex });
    nextIndex += groupTabs.length;
  }
  log(`Reordered ${desiredOrder.length} groups`);
}

// ── Batch group all tabs (simplified) ──

async function groupAllTabs(windowId, prefetchedRules, prefetchedGroupOther) {
  log('groupAllTabs START', windowId);
  if (groupingWindows.has(windowId)) return { grouped: 0, skipped: 0, other: 0 };
  groupingWindows.add(windowId);

  const otherLabel = msg('groupOther');

  try {
    // Parallel fetch all needed data
    const [rules, tabs, groupOther, existingGroups] = await Promise.all([
      prefetchedRules ?? getAllRules(),
      chrome.tabs.query({ windowId }),
      prefetchedGroupOther ?? chrome.storage.sync.get('groupOther').then(r => r.groupOther ?? false),
      chrome.tabGroups.query({ windowId }),
    ]);
    const groupByTitle = new Map(existingGroups.map(g => [g.title, g.id]));
    const groupById = new Map(existingGroups.map(g => [g.id, g]));

    // Classify tabs into buckets
    const buckets = new Map(); // name → { rule, tabIds }
    const otherTabIds = [];
    let skipped = 0;

    for (const tab of tabs) {
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) { skipped++; continue; }
      const rule = matchTabToRule(tab.url, rules);
      if (rule) {
        if (tab.groupId !== -1 && groupByTitle.get(rule.name) === tab.groupId) { skipped++; continue; }
        if (!buckets.has(rule.name)) buckets.set(rule.name, { rule, tabIds: [] });
        buckets.get(rule.name).tabIds.push(tab.id);
      } else {
        if (tab.groupId === -1) otherTabIds.push(tab.id);
      }
    }

    log('Buckets:', [...buckets.keys()].join(', '));

    // Process buckets in parallel
    const bucketEntries = [...buckets.entries()].filter(([, { tabIds }]) => tabIds.length > 0);
    const results = await Promise.allSettled(
      bucketEntries.map(async ([name, { rule, tabIds }]) => {
        const existingId = groupByTitle.get(name);
        if (existingId) {
          await retry(() => chrome.tabs.group({ tabIds, groupId: existingId }), `add:${name}`);
          const existingGroup = groupById.get(existingId);
          if (!existingGroup || existingGroup.color !== rule.color) {
            await retry(() => chrome.tabGroups.update(existingId, { color: rule.color }), `recolor:${name}`);
          }
          log(`Added ${tabIds.length} tabs to existing "${name}"`);
        } else {
          const gid = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
          await retry(() => chrome.tabGroups.update(gid, { title: name, color: rule.color }), `new:${name}`);
          log(`Created "${name}" gid=${gid} color=${rule.color} tabs=${tabIds.length}`);
        }
        return tabIds.length;
      })
    );

    let grouped = 0;
    for (const r of results) {
      if (r.status === 'fulfilled') grouped += r.value;
      else console.error(`[TG] FAILED bucket:`, r.reason?.message);
    }

    // "Other" bucket
    let other = 0;
    if (groupOther && otherTabIds.length > 0) {
      try {
        const existingId = groupByTitle.get(otherLabel);
        if (existingId) {
          await retry(() => chrome.tabs.group({ tabIds: otherTabIds, groupId: existingId }), 'other-existing');
        } else {
          const gid = await chrome.tabs.group({ tabIds: otherTabIds, createProperties: { windowId } });
          await chrome.tabGroups.update(gid, { title: otherLabel, color: 'grey' });
        }
        other = otherTabIds.length;
      } catch (err) {
        console.error('[TG] FAILED "Other":', err.message);
      }
    }

    await reorderGroups(windowId);

    // Collapse non-active groups after batch grouping
    const [activeTab] = await chrome.tabs.query({ active: true, windowId });
    await autoCollapseOtherGroups(windowId, activeTab?.groupId ?? -1);

    log(`DONE. grouped=${grouped} skipped=${skipped} other=${other}`);
    return { grouped, skipped, other };
  } finally {
    groupingWindows.delete(windowId);
  }
}

// ── Group all windows ──

async function groupAllWindows() {
  const [windows, rules, settings] = await Promise.all([
    chrome.windows.getAll({ windowTypes: ['normal'] }),
    getAllRules(),
    getSettings(),
  ]);
  const results = await Promise.all(windows.map(win => groupAllTabs(win.id, rules, settings.groupOther)));
  const totalGrouped = results.reduce((s, r) => s + r.grouped, 0);
  const totalOther = results.reduce((s, r) => s + r.other, 0);
  await updateBadge();
  return { grouped: totalGrouped, other: totalOther, windows: windows.length };
}

// ── Ungroup all tabs ──

async function ungroupAllTabs(windowId) {
  const tabs = await chrome.tabs.query({ windowId });
  const groupedTabs = tabs.filter(t => t.groupId !== -1);
  if (groupedTabs.length > 0) {
    await chrome.tabs.ungroup(groupedTabs.map(t => t.id));
  }
  await updateBadge();
  return groupedTabs.length;
}

// ── Ungroup all windows ──

async function ungroupAllWindows() {
  const allTabs = await chrome.tabs.query({});
  const grouped = allTabs.filter(t => t.groupId !== -1);
  if (grouped.length > 0) {
    await chrome.tabs.ungroup(grouped.map(t => t.id));
  }
  await updateBadge();
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  return { count: grouped.length, windows: windows.length };
}

// ── Collapse all groups ──

async function collapseAllGroups(windowId) {
  const groups = await chrome.tabGroups.query({ windowId });
  await Promise.all(
    groups.map(g => chrome.tabGroups.update(g.id, { collapsed: true }).catch(() => {}))
  );
  return groups.length;
}

// ── Cross-window stats (compact — just totals, no per-window list) ──

async function getGlobalStats() {
  const allTabs = await chrome.tabs.query({});
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  const totalTabs = allTabs.filter(t => t.url && !t.url.startsWith('chrome://')).length;
  return { totalTabs, totalWindows: windows.length };
}

// ── Omnibox: tab search ──

chrome.omnibox.onInputStarted.addListener(() => {
  _omniboxTabsCache = null; // Fresh cache for new search session
  chrome.omnibox.setDefaultSuggestion({ description: msg('omniboxHint') });
});

// ── Omnibox tab cache (200ms TTL to avoid querying all tabs on every keystroke) ──

let _omniboxTabsCache = null;
let _omniboxTabsCacheTime = 0;
const OMNIBOX_CACHE_TTL = 200;

chrome.omnibox.onInputChanged.addListener(async (text, suggest) => {
  if (!text.trim()) return suggest([]);
  const query = text.toLowerCase();
  const now = Date.now();
  if (!_omniboxTabsCache || now - _omniboxTabsCacheTime > OMNIBOX_CACHE_TTL) {
    _omniboxTabsCache = await chrome.tabs.query({});
    _omniboxTabsCacheTime = now;
  }
  const tabs = _omniboxTabsCache;
  const noTitle = msg('noTitle');
  const matches = tabs
    .filter(t => {
      if (!t.url || t.url.startsWith('chrome://') || t.url.startsWith('chrome-extension://')) return false;
      const title = (t.title || '').toLowerCase();
      const url = (t.url || '').toLowerCase();
      return query.split(/\s+/).every(word => title.includes(word) || url.includes(word));
    })
    .slice(0, 8)
    .map(t => ({
      content: `tab:${t.id}`,
      description: `${escapeXml(t.title || noTitle)} - <url>${escapeXml(truncateUrl(t.url))}</url>`
    }));
  suggest(matches);
});

chrome.omnibox.onInputEntered.addListener(async (text) => {
  if (text.startsWith('tab:')) {
    const tabId = parseInt(text.slice(4), 10);
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.groupId !== -1) {
        try {
          const group = await chrome.tabGroups.get(tab.groupId);
          if (group.collapsed) await chrome.tabGroups.update(tab.groupId, { collapsed: false });
        } catch { /* ok */ }
      }
      await chrome.windows.update(tab.windowId, { focused: true });
      await chrome.tabs.update(tabId, { active: true });
    } catch { /* tab may have been closed */ }
  }
});

function escapeXml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function truncateUrl(url) {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 30 ? u.pathname.slice(0, 30) + '...' : u.pathname;
    return u.hostname + path;
  } catch { return url.slice(0, 50); }
}

// ── Event listeners ──

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    if (groupingWindows.size > 0) return; // Skip during batch operations
    const settings = await getSettings();
    if (!settings.autoGroup) return;
    const rules = await getAllRules();
    try {
      await groupTab(tab, rules);
      await updateBadge();
    } catch (e) {
      if (!(e.message || '').includes('No group with id')) console.error('[TG] Auto-group error:', e);
    }
  }
});

chrome.tabs.onCreated.addListener(async (tab) => {
  if (groupingWindows.size > 0) return; // Skip during batch operations
  const settings = await getSettings();
  if (!settings.autoGroup || !tab.url || tab.url === 'chrome://newtab/') return;
  const rules = await getAllRules();
  try {
    await groupTab(tab, rules);
    await updateBadge();
  } catch (e) {
    if (!(e.message || '').includes('No group with id')) console.error('[TG] Auto-group new tab error:', e);
  }
});

chrome.tabs.onRemoved.addListener(() => debouncedUpdateBadge());

chrome.tabGroups.onUpdated.addListener(() => debouncedUpdateBadge());
chrome.tabGroups.onRemoved.addListener(() => debouncedUpdateBadge());
chrome.windows.onRemoved.addListener(() => debouncedUpdateBadge());

chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const settings = await getSettings();
  if (!settings.autoCollapse) return;
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    await autoCollapseOtherGroups(tab.windowId, tab.groupId);
  } catch { /* ok */ }
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const data = await chrome.storage.sync.get(['autoGroup', 'autoCollapse']);
  const defaults = {};
  if (data.autoGroup === undefined) defaults.autoGroup = true;
  if (data.autoCollapse === undefined) defaults.autoCollapse = true;
  if (Object.keys(defaults).length) await chrome.storage.sync.set(defaults);
  if (details.reason === 'install') {
    await chrome.storage.sync.set({ onboardingPending: true, popupOpenCount: 0 });
  }
  await updateBadge();
});

chrome.runtime.onStartup.addListener(() => updateBadge());

// ── Keyboard shortcut ──

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'group-all-tabs') {
    const win = await chrome.windows.getCurrent();
    await groupAllTabs(win.id);
    await updateBadge();
  }
});

// ── Message handler ──

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  (async () => {
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const windowId = activeTab?.windowId ?? (await chrome.windows.getCurrent()).id;

      switch (request.action) {
        case 'groupAll': {
          const results = await groupAllTabs(windowId);
          await updateBadge();
          sendResponse({ success: true, results });
          break;
        }
        case 'ungroupAll': {
          const count = await ungroupAllTabs(windowId);
          sendResponse({ success: true, count });
          break;
        }
        case 'collapseAll': {
          const count = await collapseAllGroups(windowId);
          sendResponse({ success: true, count });
          break;
        }
        case 'getStats': {
          const tabs = await chrome.tabs.query({ windowId });
          const ungrouped = tabs.filter(t => t.groupId === -1 && !t.url?.startsWith('chrome://')).length;
          const total = tabs.filter(t => !t.url?.startsWith('chrome://')).length;
          sendResponse({ ungrouped, total });
          break;
        }
        case 'groupAllWindows': {
          const results = await groupAllWindows();
          sendResponse({ success: true, results });
          break;
        }
        case 'ungroupAllWindows': {
          const results = await ungroupAllWindows();
          sendResponse({ success: true, results });
          break;
        }
        case 'getGlobalStats': {
          const stats = await getGlobalStats();
          sendResponse(stats);
          break;
        }
        case 'previewGroup': {
          const tabs = await chrome.tabs.query({ windowId });
          const rules = await getAllRules();
          const buckets = new Map();
          let matchedUngrouped = 0;
          for (const tab of tabs) {
            if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) continue;
            if (tab.groupId !== -1) continue; // already grouped
            const rule = matchTabToRule(tab.url, rules);
            if (rule) {
              if (!buckets.has(rule.name)) buckets.set(rule.name, { color: rule.color, count: 0 });
              buckets.get(rule.name).count++;
              matchedUngrouped++;
            }
          }
          const groups = [...buckets.entries()].map(([name, { color, count }]) => ({ name, color, count }))
            .sort((a, b) => b.count - a.count);
          sendResponse({ groups, ungroupedCount: matchedUngrouped, totalTabs: tabs.filter(t => t.url && !t.url.startsWith('chrome://')).length });
          break;
        }
        case 'focusWindow': {
          await chrome.windows.update(request.windowId, { focused: true });
          sendResponse({ success: true });
          break;
        }
        default:
          sendResponse({ error: 'Unknown action' });
      }
    } catch (e) {
      sendResponse({ error: e.message });
    }
  })();
  return true;
});
