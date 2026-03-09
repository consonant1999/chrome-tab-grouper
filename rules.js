const VALID_COLORS = new Set(['blue','purple','pink','red','cyan','green','orange','yellow','grey']);

export const DEFAULT_RULES = [
  {
    id: 'dev',
    nameKey: 'ruleDev',
    color: 'blue',
    domains: ['github.com', 'gitlab.com', 'stackoverflow.com', 'localhost', 'vercel.app', 'supabase.com', 'npmjs.com', 'developer.mozilla.org', 'codepen.io', 'replit.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'ai',
    nameKey: 'ruleAI',
    color: 'purple',
    domains: ['claude.ai', 'chatgpt.com', 'notebooklm.google.com', 'gemini.google.com', 'perplexity.ai', 'poe.com', 'huggingface.co'],
    builtin: true,
    enabled: true
  },
  {
    id: 'social',
    nameKey: 'ruleSocial',
    color: 'pink',
    domains: ['instagram.com', 'facebook.com', 'twitter.com', 'x.com', 'threads.net', 'linkedin.com', 'reddit.com', 'discord.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'video',
    nameKey: 'ruleVideo',
    color: 'red',
    domains: ['youtube.com', 'netflix.com', 'twitch.tv', 'disneyplus.com', 'spotify.com', 'bilibili.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'mail',
    nameKey: 'ruleMail',
    color: 'cyan',
    domains: ['mail.google.com', 'outlook.com', 'calendar.google.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'docs',
    nameKey: 'ruleDocs',
    color: 'green',
    domains: ['docs.google.com', 'notion.so', 'hackmd.io', 'drive.google.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'shopping',
    nameKey: 'ruleShopping',
    color: 'orange',
    domains: ['shopee.tw', 'momo.com', 'pchome.com', 'amazon.com', 'ruten.com.tw', 'buy.yahoo.com.tw'],
    builtin: true,
    enabled: true
  },
  {
    id: 'reading',
    nameKey: 'ruleReading',
    color: 'yellow',
    domains: ['medium.com', 'substack.com', 'wikipedia.org', 'scholar.google.com', 'news.ycombinator.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'books',
    nameKey: 'ruleBooks',
    color: 'grey',
    domains: ['books.com.tw', 'taaze.tw', 'readmoo.com', 'kobo.com', 'bookwalker.com.tw', 'play.google.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'news',
    nameKey: 'ruleNews',
    color: 'orange',
    domains: ['udn.com', 'ltn.com.tw', 'ettoday.net', 'cnn.com', 'bbc.com', 'news.google.com'],
    builtin: true,
    enabled: true
  },
  {
    id: 'design',
    nameKey: 'ruleDesign',
    color: 'pink',
    domains: ['figma.com', 'canva.com', 'dribbble.com', 'behance.net'],
    builtin: true,
    enabled: true
  }
];

function resolveRuleName(rule) {
  if (rule.name) return rule.name;
  if (rule.nameKey) {
    try { return chrome.i18n.getMessage(rule.nameKey) || rule.nameKey; }
    catch { return rule.nameKey; }
  }
  return rule.id;
}

// ── Domain Map for O(1) lookup ──

let _domainMap = null;

function buildDomainMap(rules) {
  const map = new Map();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    for (const domain of rule.domains) {
      // Store each domain → first matching rule (priority by rule order)
      if (!map.has(domain)) {
        map.set(domain, rule);
      }
    }
  }
  return map;
}

function getDomainMap(rules) {
  if (!_domainMap) _domainMap = buildDomainMap(rules);
  return _domainMap;
}

export function matchTabToRule(url, rules) {
  let hostname;
  try {
    hostname = new URL(url).hostname;
  } catch {
    return null;
  }

  const domainMap = getDomainMap(rules);

  // Handle localhost specially
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0') {
    return domainMap.get('localhost') || null;
  }

  // Walk up the hostname: "docs.google.com" → "google.com" → "com"
  let h = hostname;
  while (h) {
    const rule = domainMap.get(h);
    if (rule) return rule;
    const dot = h.indexOf('.');
    if (dot === -1) break;
    h = h.slice(dot + 1);
  }

  return null;
}

let _cachedRules = null;

export async function getAllRules() {
  if (_cachedRules) return _cachedRules;
  const { customRules = [], disabledBuiltins = [], builtinOverrides = {} } = await chrome.storage.sync.get(['customRules', 'disabledBuiltins', 'builtinOverrides']);
  const builtins = DEFAULT_RULES.map(r => {
    const override = builtinOverrides[r.id] || {};
    const baseDomains = r.domains.filter(d => !(override.removed || []).includes(d));
    const finalDomains = [...baseDomains, ...(override.added || [])];
    return {
      ...r,
      name: resolveRuleName(r),
      enabled: !disabledBuiltins.includes(r.id),
      domains: finalDomains,
      _addedDomains: override.added || [],
    };
  });
  const sanitizedCustom = customRules.map(r => ({
    ...r,
    color: VALID_COLORS.has(r.color) ? r.color : 'grey',
  }));
  _cachedRules = [...builtins, ...sanitizedCustom];
  return _cachedRules;
}

export function invalidateRulesCache() {
  _cachedRules = null;
  _domainMap = null;
}

export async function getGroupOrder() {
  const rules = await getAllRules();
  const { groupOrder } = await chrome.storage.sync.get('groupOrder');

  if (!groupOrder) {
    return rules.filter(r => r.enabled).map(r => r.name);
  }

  const idToName = new Map(rules.filter(r => r.enabled).map(r => [r.id, r.name]));
  const ordered = [];
  const seen = new Set();
  for (const id of groupOrder) {
    if (idToName.has(id) && !seen.has(id)) {
      ordered.push(idToName.get(id));
      seen.add(id);
    }
  }
  for (const r of rules) {
    if (r.enabled && !seen.has(r.id)) ordered.push(r.name);
  }
  return ordered;
}
