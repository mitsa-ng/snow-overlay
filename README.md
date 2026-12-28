<div align="center">

<img src="docs/icon.png" width="112" alt="Snow Overlay icon">

# Snow Overlay

**讓你的桌面下雪。** 雪會積在螢幕底部，還能親手堆雪人、種聖誕樹、掛裝飾。

[![Release](https://img.shields.io/github/v/release/mitsa-ng/snow-overlay?style=flat-square&color=4f7cc4)](https://github.com/mitsa-ng/snow-overlay/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/mitsa-ng/snow-overlay/total?style=flat-square&color=6c8fc9)](https://github.com/mitsa-ng/snow-overlay/releases)
![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-8aa6d4?style=flat-square)
![Built with Tauri](https://img.shields.io/badge/built%20with-Tauri%202-24c8db?style=flat-square)

<br>

<a href="https://github.com/mitsa-ng/snow-overlay/releases/latest/download/SnowOverlay-mac-arm64.dmg"><img src="https://img.shields.io/badge/下載-macOS%20(Apple%20晶片)-1f2937?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS"></a>
&nbsp;
<a href="https://github.com/mitsa-ng/snow-overlay/releases/latest/download/SnowOverlay-windows-x64-setup.exe"><img src="https://img.shields.io/badge/下載-Windows%20(x64)-0078d4?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows"></a>

<br><br>

<img src="docs/screenshot.png" alt="Snow Overlay screenshot" width="820">

</div>

---

## ✨ 功能

| | |
|---|---|
| ❄️ **下雪** | 大小、速度不同的雪花隨風飄落，蓋在所有視窗上面 |
| 🖱️ **不擋操作** | 滑鼠會直接穿過雪花，照常點擊、打字 |
| 🏔️ **積雪** | 雪會慢慢積在螢幕底部（Dock／工作列上緣），還會往兩邊滑開 |
| ☃️ **堆雪人** | 在雪地上拖著滑鼠滾雪球，疊兩顆以上自動長出臉、紅蘿蔔鼻子、樹枝手 |
| ✋ **搬動** | 堆好的雪人、雪球、聖誕樹都能拖到別的地方 |
| 🎄 **聖誕樹** | 點一下就長出一棵積著雪的聖誕樹，再掛上會閃的彩球、放上星星 |
| 🎆 **依時區跨年** | 12/31 依系統（或自訂）時區顯示跨年倒數，最後 10 秒大字倒數，午夜準時施放煙火秀與新年快樂祝賀；也能隨時手動放煙火 |
| 🎅 **聖誕老人** | 偶爾會有聖誕老人乘著麋鹿雪橇飛過天空，留下一道金色光軌 |
| ⌨️ **自訂快捷鍵** | 每個功能的快捷鍵都能改；第一次打開會有新手引導 |
| 🔄 **自動更新** | 開啟時會檢查新版，按一下「更新」就下載安裝並重新開啟 |
| 🪶 **輕量** | 安裝檔只有 2～3 MB，不吃電腦資源 |

## 📦 安裝

| 系統 | 下載 | 說明 |
|---|---|---|
| macOS 11 以上（Apple 晶片） | [SnowOverlay-mac-arm64.dmg](https://github.com/mitsa-ng/snow-overlay/releases/latest/download/SnowOverlay-mac-arm64.dmg) | 打開 dmg，把 App 拖進「應用程式」 |
| Windows 10 / 11（64 位元） | [SnowOverlay-windows-x64-setup.exe](https://github.com/mitsa-ng/snow-overlay/releases/latest/download/SnowOverlay-windows-x64-setup.exe) | 執行安裝程式，照步驟完成 |

所有版本都在 [Releases](https://github.com/mitsa-ng/snow-overlay/releases) 頁面。

> [!NOTE]
> **第一次打開被擋住？** 這個 App 沒有經過 Apple 公證／Microsoft 簽章，系統會先擋一下：
> - **macOS**：在 App 上按右鍵 →「打開」→ 再按一次「打開」。或到「系統設定 → 隱私權與安全性」按「強制打開」。
> - **Windows**：出現「Windows 已保護您的電腦」時，按「其他資訊」→「仍要執行」。

## 🎮 怎麼玩

打開後雪就會開始下，控制都在**選單列（macOS）／系統匣（Windows）的雪花圖示**裡：

| 選單 | 預設快捷鍵 | 作用 |
|---|---|---|
| **堆雪人模式** | `Alt+Shift+B`（⌥⇧B） | 開啟後螢幕上方會出現工具列，可以用滑鼠堆雪人、種樹、放煙火（這時點不到桌面，玩完按 `Esc` 離開） |
| **清除積雪** | `Alt+Shift+C`（⌥⇧C） | 把積雪、雪人和煙火全部清掉 |
| **設定…** | `Alt+Shift+O`（⌥⇧O） | 切換跨年時區、開關跨年特效、修改所有快捷鍵、重看新手引導 |
| **檢查更新…** | | 手動檢查有沒有新版本 |
| **離開** | | 關閉程式 |

上面三個快捷鍵在任何時候都能用，不必先找到圖示。Windows 11 會把圖示收進時鐘旁的 `^`，建議把它拖到工作列上。

**工具列**（也可以按數字鍵切換，按鍵可以在設定裡改）

| 工具 | 按鍵 | 用法 |
|---|---|---|
| ⛄ 滾雪球 | `1` | 在雪地上按住左右拖動滾雪球，放開就落下 |
| ✋ 移動 | `2` | 拖動雪人、雪球或聖誕樹；抓雪人最底下那顆，整個雪人一起搬 |
| 🎄 種樹 | `3` | 點一下種一棵聖誕樹 |
| ✨ 裝飾 | `4` | 點樹上掛彩球（顏色會輪流換），點樹頂放星星 |
| 🎆 放煙火 | `5` | 點天空任何地方發射跨年煙火 |

**堆雪人的方法**

1. 等雪積一點（大約一分鐘）
2. 開啟「堆雪人模式」
3. 在雪地上**按住滑鼠左右拖動**，雪球會沿路吸收積雪越滾越大
4. 放開滑鼠，雪球會掉下來
5. 再滾一顆小的，拖到大雪球正上方放開，就變成雪人了 ☃️

## 🛠️ 自己建置

需要 [Rust](https://rustup.rs) 和 [Node.js](https://nodejs.org)。

```bash
git clone https://github.com/mitsa-ng/snow-overlay.git
cd snow-overlay
npm install
npm run dev            # 開發模式
npm run build          # 打包目前系統的安裝檔
```

<details>
<summary>在 macOS 上打包 Windows 版</summary>

```bash
brew install nsis
cargo install --locked cargo-xwin
rustup target add x86_64-pc-windows-msvc
npm run build:windows
```

產出在 `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`。

</details>

<details>
<summary>macOS 簽名</summary>

設定環境變數 `APPLE_SIGNING_IDENTITY` 為鑰匙圈裡的憑證名稱，`npm run build` 就會自動簽名：

```bash
security find-identity -v -p codesigning   # 查看可用的憑證
APPLE_SIGNING_IDENTITY="Developer ID Application: ..." npm run build
```

</details>

<details>
<summary>推送更新（發新版）</summary>

```bash
scripts/release.sh 0.3.1 "這一版改了什麼"
```

腳本會改版本號、跑測試、建置 macOS 和 Windows、產生 `latest.json`，再發 GitHub Release。已安裝的 App 開啟時讀到新的 `latest.json` 就會跳出更新提示。

更新檔用 `~/.tauri/snow-overlay.key` 簽章，App 裡內建對應的公鑰。**這把私鑰要備份**：弄丟就無法再推送更新，使用者只能手動重裝。

</details>

**想調整雪的效果？** 改 [`src/snow.js`](src/snow.js) 開頭的常數，例如 `PILE_PER_FLAKE` 調大積得更快。執行 `node test_snow.mjs` 可以測試積雪、堆雪人、移動和聖誕樹的邏輯。

## 📁 專案結構

```
snow-overlay/
├── src/                 # 畫面：透明 canvas 上的下雪、積雪、雪人
│   ├── index.html
│   ├── snow.js
│   ├── keys.js          # 快捷鍵格式與預設值
│   └── settings.html    # 設定視窗與新手引導
├── scripts/release.sh   # 發新版並推送更新
├── src-tauri/           # Tauri：全螢幕透明視窗、滑鼠穿透、選單列圖示、自動更新
│   ├── src/main.rs
│   └── tauri.conf.json
└── test_snow.mjs        # 無頭邏輯測試
```

## 已知限制

- 只會在主螢幕下雪
- 雪不會積在視窗頂端
- macOS 版目前只有 Apple 晶片版本
