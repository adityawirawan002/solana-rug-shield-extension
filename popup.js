"use strict";

(function initPopup(globalScope) {
  const SWAP_ORIGIN = "https://swap.monis.dpdns.org";
  const BASE58_MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const LAST_MINT_KEY = "srsLastMint";
  const DEFAULT_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

  function isValidMint(mint) {
    return typeof mint === "string" && BASE58_MINT_RE.test(mint.trim());
  }

  function clearChildren(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatUsd(num) {
    const n = Number(num);
    if (!Number.isFinite(n) || n < 0) return "Unverified";
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "k";
    return "$" + n.toFixed(0);
  }

  function classifyVerdict(verdict) {
    const upper = String(verdict || "").toUpperCase();
    if (upper === "SAFE") return "safe";
    if (upper === "CAUTION") return "caution";
    if (upper === "HIGH RISK" || upper === "DANGER" || upper === "RUG") return "high";
    return "caution";
  }

  function renderStatus(box, text, isError) {
    box.className = "card";
    clearChildren(box);
    box.appendChild(el("div", isError ? "status status-err" : "status", text));
  }

  function renderReport(box, data, mint) {
    const mintInfo = (data && data.mint) || {};
    const market = (data && data.market) || null;
    const flags = Array.isArray(data && data.flags) ? data.flags : [];
    const verdict = String((data && data.verdict) || "UNKNOWN").toUpperCase();
    const tone = classifyVerdict(verdict);
    const scoreRaw = Number(data && data.score);
    const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : 0;

    const symbol = (mintInfo.symbol || (market && market.symbol) || "").trim();
    const name = (mintInfo.name || (market && market.name) || "").trim();
    const title = symbol && name && name.toLowerCase() !== symbol.toLowerCase()
      ? symbol + " · " + name
      : (symbol || name || (mint.slice(0, 4) + "..." + mint.slice(-4)));

    const isMint = mintInfo.isMint !== false;
    const mintAuthActive = Boolean(mintInfo.mintAuthority);
    const freezeAuthActive = Boolean(mintInfo.freezeAuthority);
    const liqLabel = market && Number.isFinite(Number(market.liquidityUsd))
      ? formatUsd(market.liquidityUsd)
      : "No Pair";
    const volLabel = market && Number.isFinite(Number(market.volume24h))
      ? formatUsd(market.volume24h)
      : "—";

    box.className = "card card-" + tone;
    clearChildren(box);

    const head = el("div", "result-head");
    head.appendChild(el("div", "token-title", title));
    head.appendChild(el("span", "verdict-pill pill-" + tone, verdict));
    box.appendChild(head);

    const scoreRow = el("div", "score-row");
    const scoreCls = tone === "high"
      ? "score-val score-high"
      : (tone === "caution" ? "score-val score-caution" : "score-val");
    const scoreEl = el("div", scoreCls, String(score));
    scoreEl.appendChild(el("span", "score-denom", "/100"));
    scoreRow.appendChild(scoreEl);

    const track = el("div", "bar-track");
    const fillCls = tone === "high"
      ? "bar-fill bar-high"
      : (tone === "caution" ? "bar-fill bar-caution" : "bar-fill");
    const fill = el("div", fillCls);
    fill.style.width = String(score) + "%";
    track.appendChild(fill);
    scoreRow.appendChild(track);
    box.appendChild(scoreRow);

    const grid = el("div", "grid");
    const rows = [
      {
        label: "Mint Authority",
        val: !isMint ? "Not SPL Mint" : (mintAuthActive ? "Active (Risk)" : "Renounced"),
        cls: !isMint || mintAuthActive ? "val-danger" : "val-ok"
      },
      {
        label: "Freeze Authority",
        val: !isMint ? "N/A" : (freezeAuthActive ? "Active (Risk)" : "Renounced"),
        cls: !isMint ? "val-warn" : (freezeAuthActive ? "val-danger" : "val-ok")
      },
      {
        label: "Liquidity",
        val: liqLabel,
        cls: liqLabel === "No Pair" ? "val-warn" : ""
      },
      {
        label: "24h Volume",
        val: volLabel,
        cls: ""
      }
    ];
    for (let i = 0; i < rows.length; i++) {
      const m = el("div", "metric");
      m.appendChild(el("div", "metric-label", rows[i].label));
      m.appendChild(el("div", rows[i].cls ? ("metric-val " + rows[i].cls) : "metric-val", rows[i].val));
      grid.appendChild(m);
    }
    box.appendChild(grid);

    const topFlags = flags.filter((f) => f && (f.level === "high" || f.level === "caution")).slice(0, 3);
    if (topFlags.length > 0) {
      const flagsWrap = el("div", "flags");
      for (let j = 0; j < topFlags.length; j++) {
        const f = topFlags[j];
        flagsWrap.appendChild(el("span", "flag-chip", String(f.label || f.code) + ": " + String(f.value || "")));
      }
      box.appendChild(flagsWrap);
    }

    const cta = el("a", "swap-cta", "⚡ Safe Swap (Jupiter)");
    cta.setAttribute("href", SWAP_ORIGIN + "/token/" + encodeURIComponent(mint));
    cta.setAttribute("target", "_blank");
    cta.setAttribute("rel", "noopener noreferrer");
    box.appendChild(cta);
  }

  function saveLastMint(mint) {
    try {
      const api = globalScope.browser || globalScope.chrome;
      if (api && api.storage && api.storage.local) {
        api.storage.local.set({ [LAST_MINT_KEY]: mint });
      }
    } catch {
      // Ignore storage errors.
    }
  }

  function loadLastMint(cb) {
    try {
      const api = globalScope.browser || globalScope.chrome;
      if (api && api.storage && api.storage.local) {
        api.storage.local.get([LAST_MINT_KEY], (res) => {
          cb((res && res[LAST_MINT_KEY]) || DEFAULT_MINT);
        });
        return;
      }
    } catch {
      // Ignore storage errors.
    }
    cb(DEFAULT_MINT);
  }

  async function scanMint(rawMint) {
    const input = document.getElementById("mint-input");
    const box = document.getElementById("result-box");
    const mint = String(rawMint || "").trim();
    if (!isValidMint(mint)) {
      renderStatus(box, "Enter a valid base58 Solana SPL mint address (32–44 chars).", true);
      return;
    }
    if (input) input.value = mint;
    saveLastMint(mint);
    renderStatus(box, "Scanning " + mint.slice(0, 6) + "..." + mint.slice(-4) + " via Solana RPC & DexScreener...", false);

    try {
      const resp = await fetch(SWAP_ORIGIN + "/api/safety?mint=" + encodeURIComponent(mint), {
        method: "GET",
        headers: { Accept: "application/json" }
      });
      if (!resp.ok) {
        throw new Error("HTTP " + resp.status);
      }
      const json = await resp.json();
      renderReport(box, json, mint);
    } catch (err) {
      renderStatus(box, "Scan failed: " + String((err && err.message) || "network error"), true);
    }
  }

  if (typeof document !== "undefined") {
    const form = document.getElementById("scan-form");
    const input = document.getElementById("mint-input");
    if (form) {
      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        scanMint(input ? input.value : "");
      });
    }
    const presetBtns = document.querySelectorAll(".preset-btn");
    for (let i = 0; i < presetBtns.length; i++) {
      presetBtns[i].addEventListener("click", () => {
        const m = presetBtns[i].getAttribute("data-mint");
        if (m) scanMint(m);
      });
    }
    loadLastMint((savedMint) => {
      if (input) input.value = savedMint;
      scanMint(savedMint);
    });
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
