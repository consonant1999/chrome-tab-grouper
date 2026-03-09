# Tab Grouper

> Install once. Never organize tabs again.

A Chrome extension that automatically organizes your tabs into color-coded groups by domain. Zero data collection, 100% offline.

## Features

- **One-click grouping** — organize all tabs instantly (`Ctrl+Shift+G` / `Cmd+Shift+G`)
- **11 smart default rules** — Dev, AI, Social, Video, Mail, Shopping, News, Music, Docs, Design, Finance
- **Custom rules** — add your own domain-to-group mappings with drag-and-drop ordering
- **Omnibox search** — type `tab` in address bar to find any open tab
- **Auto-group** — new tabs are grouped automatically as you browse
- **Auto-collapse** — non-active groups collapse to keep your tab bar clean
- **Multi-window** — group and ungroup across all windows at once
- **Dark mode** — follows system preference or manual toggle
- **Keyboard-first** — full keyboard navigation and shortcuts
- **Bilingual** — English & Traditional Chinese (繁體中文)
- **Privacy-first** — no network requests, no tracking, no account needed

## Install

### Chrome Web Store

<!-- [Install from Chrome Web Store](https://chromewebstore.google.com/detail/tab-grouper/EXTENSION_ID) -->

Coming soon.

### Manual Install (Developer Mode)

1. Download or clone this repository
2. Open `chrome://extensions/` in Chrome
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select this folder
5. Done — click the extension icon or press `Ctrl+Shift+G`

## How It Works

Tab Grouper matches each tab's URL against a set of domain rules. Matching tabs are grouped together with a color and label. Rules are processed in order — first match wins.

**Default groups:**

| Group | Color | Example Domains |
|-------|-------|-----------------|
| Dev | 🔵 Blue | github.com, stackoverflow.com, localhost |
| AI | 🟣 Purple | claude.ai, chatgpt.com, gemini.google.com |
| Social | 🩷 Pink | instagram.com, twitter.com, reddit.com |
| Video | 🔴 Red | youtube.com, netflix.com, twitch.tv |
| Mail | 🟢 Green | gmail.com, outlook.com |
| Shopping | 🟡 Yellow | amazon.com, shopee.tw |
| News | 🟠 Orange | news.google.com, bbc.com |
| Music | 🩵 Cyan | spotify.com, music.youtube.com |
| Docs | 🔵 Blue | docs.google.com, notion.so |
| Design | 🩷 Pink | figma.com, dribbble.com |
| Finance | 🟢 Green | bank websites, stock platforms |

You can disable any built-in rule, customize its color/name, or add your own rules.

## Permissions

| Permission | Why |
|-----------|-----|
| `tabs` | Read tab URLs and titles to match grouping rules |
| `tabGroups` | Create, update, and manage tab groups |
| `storage` | Save your custom rules and settings locally |

No other permissions. No host permissions. No remote code.

## Privacy

**We do not collect any data.** The extension works 100% offline — no network requests, no analytics, no tracking. See [PRIVACY_POLICY.md](PRIVACY_POLICY.md) for details.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+G` (`Cmd+Shift+G` on Mac) | Group all tabs in current window |

You can customize this in `chrome://extensions/shortcuts`.

## Development

This is a Manifest V3 Chrome extension with no build step and no dependencies.

```
├── manifest.json       # Extension manifest
├── background.js       # Service worker (grouping logic)
├── rules.js            # Default + custom rule engine
├── popup.html/js/css   # Extension popup UI
├── icons/              # Extension icons (16/48/128px)
└── _locales/           # i18n (en, zh_TW)
```

To develop:
1. Load unpacked in Chrome
2. Edit files
3. Click the refresh icon on `chrome://extensions/` to reload

## License

[MIT](LICENSE)
