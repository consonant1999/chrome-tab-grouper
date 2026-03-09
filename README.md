# TabBreeze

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

<!-- [Install from Chrome Web Store](https://chromewebstore.google.com/detail/tabbreeze/EXTENSION_ID) -->

Coming soon.

### Manual Install (Developer Mode)

1. Download or clone this repository
2. Open `chrome://extensions/` in Chrome
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select this folder
5. Done — click the extension icon or press `Ctrl+Shift+G`

## How It Works

TabBreeze matches each tab's URL against a set of domain rules. Matching tabs are grouped together with a color and label. Rules are processed in order — first match wins.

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

---

# TabBreeze

> 裝一次就好。分頁自己會整理。

自動依網域將分頁整理成彩色群組的 Chrome 擴充功能。零數據收集，完全離線運作。

## 功能

- **一鍵整理** — 立即整理所有分頁（`Ctrl+Shift+G` / `Cmd+Shift+G`）
- **11 組預設規則** — 開發、AI、社群、影音、信箱、購物、新聞、音樂、文件、設計、財經
- **自訂規則** — 新增你自己的網域對應群組，支援拖曳排序
- **網址列搜尋** — 輸入 `tab` 加關鍵字，快速找到任何開啟的分頁
- **自動分組** — 瀏覽時新分頁自動歸類
- **自動收合** — 非使用中的群組自動收合，保持分頁列整潔
- **多視窗** — 一次整理或解散所有視窗的分頁
- **深色模式** — 跟隨系統偏好或手動切換
- **鍵盤操作** — 完整鍵盤導航和快捷鍵
- **雙語介面** — 英文 & 繁體中文
- **隱私優先** — 不發送網路請求、不追蹤、不需帳號

## 安裝

### Chrome 線上應用程式商店

<!-- [從 Chrome 線上應用程式商店安裝](https://chromewebstore.google.com/detail/tabbreeze/EXTENSION_ID) -->

即將上架。

### 手動安裝（開發者模式）

1. 下載或 clone 本專案
2. 在 Chrome 開啟 `chrome://extensions/`
3. 啟用右上角的**開發人員模式**
4. 點選**載入未封裝項目**，選擇本資料夾
5. 完成 — 點擊擴充功能圖示或按 `Ctrl+Shift+G`

## 運作原理

TabBreeze 將每個分頁的網址與一組網域規則比對。符合的分頁會被歸入帶有顏色和標籤的群組。規則依序處理，第一個符合的規則生效。

**預設群組：**

| 群組 | 顏色 | 範例網域 |
|------|------|----------|
| 開發 | 🔵 藍色 | github.com, stackoverflow.com, localhost |
| AI | 🟣 紫色 | claude.ai, chatgpt.com, gemini.google.com |
| 社群 | 🩷 粉色 | instagram.com, twitter.com, reddit.com |
| 影音 | 🔴 紅色 | youtube.com, netflix.com, twitch.tv |
| 信箱 | 🟢 綠色 | gmail.com, outlook.com |
| 購物 | 🟡 黃色 | amazon.com, shopee.tw |
| 新聞 | 🟠 橘色 | news.google.com, bbc.com |
| 音樂 | 🩵 青色 | spotify.com, music.youtube.com |
| 文件 | 🔵 藍色 | docs.google.com, notion.so |
| 設計 | 🩷 粉色 | figma.com, dribbble.com |
| 財經 | 🟢 綠色 | 銀行網站、股票平台 |

你可以停用任何內建規則、自訂顏色和名稱，或新增自己的規則。

## 權限說明

| 權限 | 用途 |
|------|------|
| `tabs` | 讀取分頁網址和標題以比對分組規則 |
| `tabGroups` | 建立、更新和管理分頁群組 |
| `storage` | 在本機儲存自訂規則和設定 |

無其他權限。無主機權限。無遠端程式碼。

## 隱私

**我們不收集任何資料。** 擴充功能 100% 離線運作 — 不發送網路請求、不追蹤、不分析。詳見 [PRIVACY_POLICY.md](PRIVACY_POLICY.md)。

## 鍵盤快捷鍵

| 快捷鍵 | 動作 |
|--------|------|
| `Ctrl+Shift+G`（Mac 為 `Cmd+Shift+G`）| 整理目前視窗的所有分頁 |

可在 `chrome://extensions/shortcuts` 自訂快捷鍵。

## 開發

這是一個 Manifest V3 Chrome 擴充功能，無需建置步驟、無相依套件。

```
├── manifest.json       # 擴充功能清單
├── background.js       # Service Worker（分組邏輯）
├── rules.js            # 預設 + 自訂規則引擎
├── popup.html/js/css   # 擴充功能彈出視窗 UI
├── icons/              # 擴充功能圖示（16/48/128px）
└── _locales/           # 多語系（en, zh_TW）
```

開發方式：
1. 在 Chrome 載入未封裝項目
2. 編輯檔案
3. 在 `chrome://extensions/` 點擊重新整理圖示

## 授權

[MIT](LICENSE)
