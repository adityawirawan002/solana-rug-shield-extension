# Solana Rug-Shield & Safe Swap Overlay (Firefox & Chrome MV3)

Zero-dependency Manifest V3 browser extension that overlays live Solana SPL token safety verdicts (**Mint Authority**, **Freeze Authority**, **Liquidity**, **24h Volume**, and **0–100 Rug-Shield Score**) directly on **DexScreener**, **Solscan**, **Birdeye**, and **Pump.fun**, with a 1-click **⚡ Safe Swap (Jupiter)** handoff to [swap.monis.dpdns.org](https://swap.monis.dpdns.org/).

> **⚡ Instant Zero-Install Web Terminal:** Want to rug-check & swap on Solana right now without installing an extension? Open [**swap.monis.dpdns.org**](https://swap.monis.dpdns.org/) (live Solana Rug-Shield + Jupiter Ultra V2 Safe Swap).

## Quick Install (Chrome, Brave, Edge & Firefox — 30 Seconds)

**1-Click Release Downloads ([`releases/latest`](https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest)):**
- **Chrome / Brave / Edge / Arc (MV3 ZIP):** [Download `solana-rug-shield-overlay-chrome.zip`](https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest/download/solana-rug-shield-overlay-chrome.zip)
- **Firefox (MV3 ZIP):** [Download `solana-rug-shield-overlay-firefox.zip`](https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest/download/solana-rug-shield-overlay-firefox.zip)

### 3-Step Chrome / Brave / Edge Install (Unpacked)
1. Download and unzip [`solana-rug-shield-overlay-chrome.zip`](https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest/download/solana-rug-shield-overlay-chrome.zip).
2. Open `chrome://extensions` and toggle **Developer mode** ON.
3. Click **Load unpacked**, select the unzipped folder, and open any Solana token on DexScreener, Solscan, Birdeye, or Pump.fun.

### 3-Step Firefox Install
1. Download [`solana-rug-shield-overlay-firefox.zip`](https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest/download/solana-rug-shield-overlay-firefox.zip).
2. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on...**.
3. Select the downloaded ZIP (or `manifest.json` if unzipped) and visit any supported Solana token page.

### Companion AI-Agent MCP & Interactive Playground
- **MCP Server (Claude Code / Cursor / Windsurf / OpenClaw):** `npx @moni73/solana-rug-swap-mcp@1.0.1`
- **Interactive Playground & Docs:** [https://adityawirawan002.github.io/solana-rug-swap-mcp/](https://adityawirawan002.github.io/solana-rug-swap-mcp/)
- **Zero-Install Web Fallback:** [https://swap.monis.dpdns.org/](https://swap.monis.dpdns.org/)

## Features

- **Automatic Solana SPL Overlay** on:
  - `https://dexscreener.com/solana/*`
  - `https://solscan.io/token/*`
  - `https://birdeye.so/token/*`
  - `https://pump.fun/coin/*`
- **Live Rug-Shield Verdict (`SAFE` / `CAUTION` / `HIGH RISK`)**: checks on-chain Solana RPC mint & freeze authorities plus DexScreener liquidity and trade balance via `https://swap.monis.dpdns.org/api/safety`.
- **1-Click Safe Swap (Jupiter Ultra V2)**: opens `https://swap.monis.dpdns.org/token/<CA>` with the detected mint preloaded for non-custodial wallet signing (Phantom / Solflare / Backpack).
- **Instant Popup Scanner**: paste any Solana SPL mint address or click 1-click **SOL / JUP / BONK / WIF** presets, plus quick links to Safe Swap, [AgentRoute 59-Chain](https://route.monis.dpdns.org/), and [Sharp Copy Whales](https://sharp.monis.dpdns.org/?tab=copy).
- **Strict Zero-XSS & Zero-Dependency Build**: pure DOM `createElement`/`textContent` rendering only — zero `innerHTML`, zero `eval`, zero external CDN scripts, zero npm runtime dependencies.

## Privacy & Fee Transparency

- **Zero Data Collection**: `browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`. No telemetry, no analytics, no tracking cookies, and no browsing history collection. Only your local UI collapsed preference and last scanned popup mint are saved locally in browser storage.
- **Non-Custodial**: the extension never requests, accesses, or stores private keys or seed phrases.
- **Transparent Fee**: swaps executed on `swap.monis.dpdns.org` route through Jupiter Ultra V2 with a transparent **0.50%** referral fee (`50 bps` gross / `40 bps` net) disclosed before signing.

## Install Unpacked (Firefox & Chrome)

### Build ZIPs from source
```bash
node scripts/generate-icons.mjs
node scripts/pack.mjs
node --test test/extension.test.mjs
```

This builds deterministic archives in `dist/`:
- `dist/solana-rug-shield-overlay-firefox.zip` (Firefox MV3 with `browser_specific_settings.gecko`)
- `dist/solana-rug-shield-overlay-chrome.zip` (Chrome MV3)

### Load in Firefox (Temporary / Developer)
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...** and select `manifest.json` (or `dist/solana-rug-shield-overlay-firefox.zip`).
3. Visit any Solana token page on DexScreener, Solscan, Birdeye, or Pump.fun.

### Load in Chrome / Brave / Edge (Unpacked)
1. Unzip `dist/solana-rug-shield-overlay-chrome.zip` (or use the repo folder directly).
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.

## Ecosystem & Agent MCP

- **Solana Safe Swap Web Terminal (Zero-Install Fallback)**: [https://swap.monis.dpdns.org/](https://swap.monis.dpdns.org/)
- **Latest Release ZIPs (Chrome & Firefox MV3)**: [https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest](https://github.com/adityawirawan002/solana-rug-shield-extension/releases/latest)
- **Solana Rug-Swap MCP Docs & Interactive Playground**: [https://adityawirawan002.github.io/solana-rug-swap-mcp/](https://adityawirawan002.github.io/solana-rug-swap-mcp/)
- **Run the Companion MCP Server (Claude / Cursor / Windsurf / OpenClaw)**:
  ```bash
  npx @moni73/solana-rug-swap-mcp@1.0.1
  ```

## License

MIT — see [LICENSE](LICENSE).
