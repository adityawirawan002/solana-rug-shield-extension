"use strict";

(function initSolanaRugShield(globalScope) {
  const SWAP_ORIGIN = "https://swap.monis.dpdns.org";
  const OVERLAY_ID = "solana-rug-shield-overlay";
  const STORAGE_COLLAPSED_KEY = "srsCollapsed";
  const BASE58_MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const CACHE_TTL_MS = 60000;
  const FETCH_TIMEOUT_MS = 12000;

  const safetyCache = new Map();

  function isValidSolanaMint(candidate) {
    return typeof candidate === "string" && BASE58_MINT_RE.test(candidate.trim());
  }

  function decodePathSegment(raw) {
    try {
      return decodeURIComponent(String(raw || "")).trim();
    } catch {
      return String(raw || "").trim();
    }
  }

  function extractMintFromUrl(urlInput) {
    let parsed;
    try {
      parsed = typeof urlInput === "string"
        ? new URL(urlInput)
        : new URL(String((urlInput && urlInput.href) || ""));
    } catch {
      return null;
    }

    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const parts = parsed.pathname.split("/").filter(Boolean).map(decodePathSegment);

    let candidate = null;
    if (host === "dexscreener.com" && parts[0] === "solana" && parts[1]) {
      candidate = parts[1];
    } else if (host === "solscan.io" && parts[0] === "token" && parts[1]) {
      candidate = parts[1];
    } else if (host === "birdeye.so" && parts[0] === "token" && parts[1]) {
      candidate = parts[1];
    } else if (host === "pump.fun" && parts[0] === "coin" && parts[1]) {
      candidate = parts[1];
    }

    if (candidate && isValidSolanaMint(candidate)) {
      return candidate;
    }
    return null;
  }

  function extractFallbackMintFromDom(doc, excludeAddress) {
    if (!doc || typeof doc.querySelectorAll !== "function") return null;
    const anchors = doc.querySelectorAll("a[href]");
    for (let i = 0; i < anchors.length; i++) {
      const href = anchors[i].getAttribute ? anchors[i].getAttribute("href") : anchors[i].href;
      if (!href) continue;
      const m = String(href).match(/(?:solscan\.io\/token|birdeye\.so\/token|pump\.fun\/coin)\/([1-9A-HJ-NP-Za-km-z]{32,44})/);
      if (m && isValidSolanaMint(m[1]) && m[1] !== excludeAddress) {
        return m[1];
      }
    }
    return null;
  }

  function buildSafetyApiUrl(mint) {
    if (!isValidSolanaMint(mint)) {
      throw new Error("Invalid Solana mint address.");
    }
    return SWAP_ORIGIN + "/api/safety?mint=" + encodeURIComponent(mint);
  }

  function buildSwapUrl(mint) {
    if (isValidSolanaMint(mint)) {
      return SWAP_ORIGIN + "/token/" + encodeURIComponent(mint);
    }
    return SWAP_ORIGIN + "/";
  }

  function shortMint(mint) {
    const s = String(mint || "");
    if (s.length <= 12) return s;
    return s.slice(0, 4) + "..." + s.slice(-4);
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
    return "neutral";
  }

  function summarizeSafety(data, mint) {
    const safeData = data && typeof data === "object" ? data : {};
    const mintInfo = safeData.mint && typeof safeData.mint === "object" ? safeData.mint : {};
    const market = safeData.market && typeof safeData.market === "object" ? safeData.market : null;
    const flags = Array.isArray(safeData.flags) ? safeData.flags : [];

    const scoreRaw = Number(safeData.score);
    const score = Number.isFinite(scoreRaw) ? Math.max(0, Math.min(100, Math.round(scoreRaw))) : null;
    const verdict = String(safeData.verdict || "UNKNOWN").toUpperCase();
    const tone = classifyVerdict(verdict);

    const symbol = (mintInfo.symbol || (market && market.symbol) || "").trim();
    const name = (mintInfo.name || (market && market.name) || "").trim();
    const displayName = symbol && name && name.toLowerCase() !== symbol.toLowerCase()
      ? symbol + " · " + name
      : (symbol || name || "SPL Token");

    const isMint = mintInfo.isMint !== false;
    const mintAuthActive = Boolean(mintInfo.mintAuthority);
    const freezeAuthActive = Boolean(mintInfo.freezeAuthority);

    const mintAuthLabel = !isMint ? "Not SPL Mint" : (mintAuthActive ? "Active (Risk)" : "Renounced");
    const freezeAuthLabel = !isMint ? "N/A" : (freezeAuthActive ? "Active (Risk)" : "Renounced");

    const liqVal = market && Number.isFinite(Number(market.liquidityUsd))
      ? formatUsd(market.liquidityUsd)
      : "No Pair";
    const volVal = market && Number.isFinite(Number(market.volume24h))
      ? formatUsd(market.volume24h)
      : "—";

    const highlightFlags = flags
      .filter((f) => f && (f.level === "high" || f.level === "caution"))
      .slice(0, 3);

    return {
      mint: mintInfo.address || mint,
      isMint,
      verdict,
      tone,
      score,
      displayName,
      mintAuthActive,
      freezeAuthActive,
      mintAuthLabel,
      freezeAuthLabel,
      liquidityLabel: liqVal,
      volume24hLabel: volVal,
      highlightFlags
    };
  }

  function clearChildren(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function el(doc, tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderOverlayContent(doc, rootEl, state, handlers) {
    const onToggleCollapse = handlers && handlers.onToggleCollapse;
    const onDismiss = handlers && handlers.onDismiss;
    const onRetry = handlers && handlers.onRetry;

    clearChildren(rootEl);

    const summary = state.summary || null;
    const tone = summary ? summary.tone : "neutral";
    const baseClasses = [];
    if (state.collapsed) baseClasses.push("srs-collapsed");
    if (tone === "safe") baseClasses.push("srs-verdict-safe");
    else if (tone === "caution") baseClasses.push("srs-verdict-caution");
    else if (tone === "high") baseClasses.push("srs-verdict-high");
    rootEl.className = baseClasses.join(" ");

    // Header
    const header = el(doc, "div", "srs-header");
    const brandWrap = el(doc, "div", "srs-brand-wrap");
    const dotCls = tone === "high"
      ? "srs-dot srs-dot-high"
      : (tone === "caution" ? "srs-dot srs-dot-caution" : "srs-dot");
    brandWrap.appendChild(el(doc, "span", dotCls));
    brandWrap.appendChild(el(doc, "span", "srs-brand", "RUG-SHIELD"));

    const pillCls = tone === "safe"
      ? "srs-verdict-pill srs-pill-safe"
      : (tone === "caution"
        ? "srs-verdict-pill srs-pill-caution"
        : (tone === "high" ? "srs-verdict-pill srs-pill-high" : "srs-verdict-pill srs-pill-neutral"));
    const pillText = state.loading
      ? "SCANNING"
      : (state.error ? "ERROR" : (summary ? summary.verdict : "READY"));
    brandWrap.appendChild(el(doc, "span", pillCls, pillText));
    header.appendChild(brandWrap);

    const controls = el(doc, "div", "srs-controls");
    const toggleBtn = el(doc, "button", "srs-icon-btn", state.collapsed ? "+" : "−");
    toggleBtn.type = "button";
    toggleBtn.setAttribute("aria-label", state.collapsed ? "Expand Rug-Shield" : "Collapse Rug-Shield");
    if (typeof onToggleCollapse === "function") {
      toggleBtn.addEventListener("click", onToggleCollapse);
    }
    controls.appendChild(toggleBtn);

    const closeBtn = el(doc, "button", "srs-icon-btn", "×");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Dismiss Rug-Shield overlay");
    if (typeof onDismiss === "function") {
      closeBtn.addEventListener("click", onDismiss);
    }
    controls.appendChild(closeBtn);
    header.appendChild(controls);
    rootEl.appendChild(header);

    if (state.collapsed) {
      return;
    }

    const body = el(doc, "div", "srs-body");

    if (state.loading) {
      body.appendChild(el(doc, "div", "srs-status", "Checking Solana RPC & DexScreener for " + shortMint(state.mint) + "..."));
    } else if (state.error) {
      body.appendChild(el(doc, "div", "srs-status", state.error));
      if (typeof onRetry === "function") {
        const retryBtn = el(doc, "button", "srs-icon-btn", "↻");
        retryBtn.type = "button";
        retryBtn.setAttribute("aria-label", "Retry check");
        retryBtn.addEventListener("click", onRetry);
        body.appendChild(retryBtn);
      }
    } else if (summary) {
      // Token row
      const tokenRow = el(doc, "div", "srs-token-row");
      tokenRow.appendChild(el(doc, "div", "srs-token-name", summary.displayName));
      tokenRow.appendChild(el(doc, "div", "srs-mint-short", shortMint(summary.mint)));
      body.appendChild(tokenRow);

      // Score row
      const scoreRow = el(doc, "div", "srs-score-row");
      const scoreCls = tone === "high"
        ? "srs-score-num srs-score-high"
        : (tone === "caution" ? "srs-score-num srs-score-caution" : "srs-score-num");
      const scoreNum = el(doc, "div", scoreCls, summary.score !== null ? String(summary.score) : "—");
      scoreNum.appendChild(el(doc, "span", "srs-score-denom", "/100"));
      scoreRow.appendChild(scoreNum);

      const track = el(doc, "div", "srs-bar-track");
      const fillCls = tone === "high"
        ? "srs-bar-fill srs-bar-high"
        : (tone === "caution" ? "srs-bar-fill srs-bar-caution" : "srs-bar-fill");
      const fill = el(doc, "div", fillCls);
      if (fill.style) {
        fill.style.width = String(summary.score !== null ? summary.score : 0) + "%";
      }
      track.appendChild(fill);
      scoreRow.appendChild(track);
      body.appendChild(scoreRow);

      // Metrics grid
      const grid = el(doc, "div", "srs-grid");
      const metrics = [
        {
          label: "Mint Authority",
          val: summary.mintAuthLabel,
          cls: !summary.isMint || summary.mintAuthActive ? "srs-val-danger" : "srs-val-ok"
        },
        {
          label: "Freeze Authority",
          val: summary.freezeAuthLabel,
          cls: !summary.isMint ? "srs-val-warn" : (summary.freezeAuthActive ? "srs-val-danger" : "srs-val-ok")
        },
        {
          label: "Liquidity",
          val: summary.liquidityLabel,
          cls: summary.liquidityLabel === "No Pair" ? "srs-val-warn" : ""
        },
        {
          label: "24h Volume",
          val: summary.volume24hLabel,
          cls: ""
        }
      ];

      for (let i = 0; i < metrics.length; i++) {
        const card = el(doc, "div", "srs-metric");
        card.appendChild(el(doc, "div", "srs-metric-label", metrics[i].label));
        const vCls = metrics[i].cls ? ("srs-metric-val " + metrics[i].cls) : "srs-metric-val";
        card.appendChild(el(doc, "div", vCls, metrics[i].val));
        grid.appendChild(card);
      }
      body.appendChild(grid);

      // Risk flags if any
      if (summary.highlightFlags.length > 0) {
        const flagsWrap = el(doc, "div", "srs-flags");
        for (let j = 0; j < summary.highlightFlags.length; j++) {
          const f = summary.highlightFlags[j];
          const fCls = f.level === "high" ? "srs-flag srs-flag-high" : "srs-flag srs-flag-caution";
          flagsWrap.appendChild(el(doc, "span", fCls, String(f.label || f.code) + ": " + String(f.value || "")));
        }
        body.appendChild(flagsWrap);
      }
    }

    // Primary Jupiter Safe Swap CTA
    const activeMint = (summary && summary.mint) || state.mint;
    const cta = el(doc, "a", "srs-cta", "⚡ Safe Swap (Jupiter)");
    cta.setAttribute("href", buildSwapUrl(activeMint));
    cta.setAttribute("target", "_blank");
    cta.setAttribute("rel", "noopener noreferrer");
    body.appendChild(cta);

    body.appendChild(el(doc, "div", "srs-note", "Non-custodial Jupiter Ultra · 0.50% fee · Zero data collection"));
    rootEl.appendChild(body);
  }

  async function fetchSafetyReport(mint, fetchFn) {
    const now = Date.now();
    const cached = safetyCache.get(mint);
    if (cached && now - cached.ts < CACHE_TTL_MS) {
      return cached.data;
    }

    const fn = fetchFn || globalScope.fetch;
    if (typeof fn !== "function") {
      throw new Error("Fetch API unavailable.");
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      const resp = await fn(buildSafetyApiUrl(mint), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller ? controller.signal : undefined
      });
      if (!resp.ok) {
        throw new Error("Safety API returned HTTP " + resp.status);
      }
      const json = await resp.json();
      safetyCache.set(mint, { ts: Date.now(), data: json });
      return json;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function readCollapsedPref(cb) {
    try {
      const api = globalScope.browser || globalScope.chrome;
      if (api && api.storage && api.storage.local) {
        api.storage.local.get([STORAGE_COLLAPSED_KEY], (res) => {
          cb(Boolean(res && res[STORAGE_COLLAPSED_KEY]));
        });
        return;
      }
    } catch {
      // Ignore storage access errors in restricted frames.
    }
    cb(false);
  }

  function writeCollapsedPref(val) {
    try {
      const api = globalScope.browser || globalScope.chrome;
      if (api && api.storage && api.storage.local) {
        api.storage.local.set({ [STORAGE_COLLAPSED_KEY]: Boolean(val) });
      }
    } catch {
      // Ignore storage errors.
    }
  }

  function startContentRuntime() {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    if (!document.body) return;

    let currentUrl = "";
    let currentMint = null;
    let dismissedForMint = null;
    let collapsed = false;
    let requestSeq = 0;
    let state = { collapsed: false, loading: false, error: null, mint: null, summary: null };

    function getOrCreateRoot() {
      let node = document.getElementById(OVERLAY_ID);
      if (!node) {
        node = document.createElement("aside");
        node.id = OVERLAY_ID;
        node.setAttribute("aria-label", "Solana Rug-Shield Overlay");
        document.body.appendChild(node);
      }
      return node;
    }

    function removeRoot() {
      const node = document.getElementById(OVERLAY_ID);
      if (node && node.parentNode) {
        node.parentNode.removeChild(node);
      }
    }

    function paint() {
      if (!currentMint || dismissedForMint === currentMint) {
        removeRoot();
        return;
      }
      const root = getOrCreateRoot();
      renderOverlayContent(document, root, state, {
        onToggleCollapse: () => {
          collapsed = !collapsed;
          state.collapsed = collapsed;
          writeCollapsedPref(collapsed);
          paint();
        },
        onDismiss: () => {
          dismissedForMint = currentMint;
          removeRoot();
        },
        onRetry: () => {
          if (currentMint) {
            safetyCache.delete(currentMint);
            runScan(currentMint);
          }
        }
      });
    }

    async function runScan(mint) {
      const seq = ++requestSeq;
      state = { collapsed, loading: true, error: null, mint, summary: null };
      paint();

      try {
        let data = await fetchSafetyReport(mint);
        if (seq !== requestSeq) return;

        // On DexScreener pair pages, resolve the underlying SPL mint from page links if URL held a pair address.
        if (data && data.mint && data.mint.isMint === false) {
          const fallbackMint = extractFallbackMintFromDom(document, mint);
          if (fallbackMint) {
            const resolved = await fetchSafetyReport(fallbackMint);
            if (seq !== requestSeq) return;
            data = resolved;
            mint = fallbackMint;
            currentMint = fallbackMint;
          }
        }

        state = {
          collapsed,
          loading: false,
          error: null,
          mint,
          summary: summarizeSafety(data, mint)
        };
        paint();
      } catch (err) {
        if (seq !== requestSeq) return;
        state = {
          collapsed,
          loading: false,
          error: "Rug-Shield check failed (" + String((err && err.message) || "network error") + ")",
          mint,
          summary: null
        };
        paint();
      }
    }

    function checkLocation() {
      const href = String(window.location && window.location.href || "");
      if (href === currentUrl) return;
      currentUrl = href;
      const nextMint = extractMintFromUrl(href);
      if (!nextMint) {
        currentMint = null;
        removeRoot();
        return;
      }
      if (nextMint !== currentMint) {
        currentMint = nextMint;
        dismissedForMint = null;
        runScan(nextMint);
      }
    }

    readCollapsedPref((isCollapsed) => {
      collapsed = isCollapsed;
      state.collapsed = collapsed;
      checkLocation();
    });

    window.addEventListener("popstate", checkLocation);
    window.addEventListener("hashchange", checkLocation);
    if (typeof MutationObserver === "function") {
      let scheduled = false;
      const observer = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => {
          scheduled = false;
          checkLocation();
        }, 350);
      });
      observer.observe(document.documentElement || document.body, {
        childList: true,
        subtree: true
      });
    }
    setInterval(checkLocation, 1200);
  }

  const exported = {
    SWAP_ORIGIN,
    OVERLAY_ID,
    BASE58_MINT_RE,
    isValidSolanaMint,
    extractMintFromUrl,
    extractFallbackMintFromDom,
    buildSafetyApiUrl,
    buildSwapUrl,
    shortMint,
    formatUsd,
    classifyVerdict,
    summarizeSafety,
    renderOverlayContent,
    fetchSafetyReport
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    startContentRuntime();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
