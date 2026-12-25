import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import https from "node:https";
import { inflateRawSync } from "node:zlib";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentApi = require(join(root, "content.js"));

const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const SOL_MINT = "So11111111111111111111111111111111111111112";
const BONK_MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const WIF_MINT = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

function createMockDocument() {
  function makeNode(tag) {
    const attrs = new Map();
    const node = {
      tagName: String(tag || "div").toUpperCase(),
      className: "",
      textContent: "",
      style: {},
      children: [],
      get firstChild() {
        return this.children[0] || null;
      },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
        return child;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      addEventListener() {}
    };
    return node;
  }
  return { createElement: makeNode };
}

function collectNodes(node, out = []) {
  out.push(node);
  for (const ch of node.children || []) {
    collectNodes(ch, out);
  }
  return out;
}

function readZipEntries(zipBuf) {
  assert.ok(zipBuf.length > 500, "zip must be non-empty");
  assert.equal(zipBuf.readUInt32LE(0), 0x04034b50, "must start with ZIP local file header");
  const entries = new Map();
  let pos = 0;
  while (pos < zipBuf.length - 4) {
    if (zipBuf.readUInt32LE(pos) === 0x02014b50) {
      const method = zipBuf.readUInt16LE(pos + 10);
      const compSize = zipBuf.readUInt32LE(pos + 20);
      const nameLen = zipBuf.readUInt16LE(pos + 28);
      const extraLen = zipBuf.readUInt16LE(pos + 30);
      const commentLen = zipBuf.readUInt16LE(pos + 32);
      const localOffset = zipBuf.readUInt32LE(pos + 42);
      const name = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
      const localNameLen = zipBuf.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBuf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const rawData = zipBuf.subarray(dataStart, dataStart + compSize);
      const content = method === 8 ? inflateRawSync(rawData) : rawData;
      entries.set(name, content);
      pos += 46 + nameLen + extraLen + commentLen;
    } else {
      pos++;
    }
  }
  return entries;
}

// 1. Mint extraction across all 4 supported Solana sites
test("extracts valid base58 Solana mints from DexScreener, Solscan, Birdeye & Pump.fun URLs", () => {
  assert.equal(
    contentApi.extractMintFromUrl(`https://dexscreener.com/solana/${JUP_MINT}`),
    JUP_MINT
  );
  assert.equal(
    contentApi.extractMintFromUrl(`https://solscan.io/token/${BONK_MINT}?cluster=mainnet`),
    BONK_MINT
  );
  assert.equal(
    contentApi.extractMintFromUrl(`https://birdeye.so/token/${WIF_MINT}?chain=solana`),
    WIF_MINT
  );
  assert.equal(
    contentApi.extractMintFromUrl(`https://pump.fun/coin/${SOL_MINT}#trades`),
    SOL_MINT
  );

  // Reject non-base58 (0, O, I, l), wrong lengths, unsupported paths/hosts
  assert.equal(contentApi.extractMintFromUrl("https://dexscreener.com/solana/0OIlnotbase58address1234567890123456"), null);
  assert.equal(contentApi.extractMintFromUrl("https://dexscreener.com/solana/short"), null);
  assert.equal(contentApi.extractMintFromUrl("https://dexscreener.com/ethereum/0x1234567890123456789012345678901234567890"), null);
  assert.equal(contentApi.extractMintFromUrl(`https://example.com/token/${JUP_MINT}`), null);
  assert.equal(contentApi.extractMintFromUrl("not-a-url"), null);
});

// 2. Safe DOM rendering (Verdict, Score, Authorities, Liquidity, Jupiter Safe Swap CTA)
test("renders Safe Swap pill with verdict, score, authorities, liquidity, and Jupiter link via DOM APIs only", () => {
  const summary = contentApi.summarizeSafety({
    mint: {
      address: BONK_MINT,
      symbol: "Bonk",
      name: "Bonk",
      mintAuthority: null,
      freezeAuthority: null,
      isMint: true
    },
    market: {
      liquidityUsd: 212962.32,
      volume24h: 223404.41
    },
    verdict: "SAFE",
    score: 100,
    flags: []
  }, BONK_MINT);

  assert.equal(summary.verdict, "SAFE");
  assert.equal(summary.score, 100);
  assert.equal(summary.mintAuthLabel, "Renounced");
  assert.equal(summary.freezeAuthLabel, "Renounced");
  assert.equal(summary.liquidityLabel, "$213.0k");

  const doc = createMockDocument();
  const rootEl = doc.createElement("aside");
  contentApi.renderOverlayContent(doc, rootEl, {
    collapsed: false,
    loading: false,
    error: null,
    mint: BONK_MINT,
    summary
  });

  const nodes = collectNodes(rootEl);
  const allText = nodes.map((n) => n.textContent).join(" ");
  assert.match(allText, /SAFE/);
  assert.match(allText, /100/);
  assert.match(allText, /Renounced/);
  assert.match(allText, /\$213\.0k/);

  const cta = nodes.find((n) => n.tagName === "A" && n.textContent.includes("Safe Swap (Jupiter)"));
  assert.ok(cta, "must render Safe Swap (Jupiter) link");
  assert.equal(cta.getAttribute("href"), `https://swap.monis.dpdns.org/token/${BONK_MINT}`);
  assert.equal(cta.getAttribute("rel"), "noopener noreferrer");
});

// 3. Static XSS / zero-innerHTML / zero-eval / zero-external-CDN guard
test("extension source files have zero innerHTML, outerHTML, eval, inline scripts, or external CDN references", async () => {
  const sourceFiles = ["content.js", "popup.js", "popup.html", "overlay.css"];
  const forbiddenPatterns = [
    /\.innerHTML\b/,
    /\.outerHTML\b/,
    /insertAdjacentHTML\b/,
    /document\.write\s*\(/,
    /\beval\s*\(/,
    /new\s+Function\s*\(/,
    /https?:\/\/[^"'\s]*(?:cdn\.|unpkg\.com|jsdelivr\.net|googleapis\.com)/i
  ];

  for (const rel of sourceFiles) {
    const src = await readFile(join(root, rel), "utf8");
    for (const pat of forbiddenPatterns) {
      assert.equal(pat.test(src), false, `${rel} matched forbidden pattern ${pat}`);
    }
  }

  const popupHtml = await readFile(join(root, "popup.html"), "utf8");
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(popupHtml), false, "popup.html must not contain inline <script>");
  assert.match(popupHtml, /https:\/\/swap\.monis\.dpdns\.org\//);
  assert.match(popupHtml, /https:\/\/route\.monis\.dpdns\.org\//);
  assert.match(popupHtml, /https:\/\/sharp\.monis\.dpdns\.org\/\?tab=copy/);
});

// 4. Manifest schema & Mozilla data_collection_permissions
test("manifest.json is valid MV3 with minimal permissions, 4 Solana matches, and Mozilla data_collection_permissions", async () => {
  const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, "1.0.0");
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.host_permissions, ["https://swap.monis.dpdns.org/*"]);
  assert.deepEqual(manifest.content_scripts[0].matches, [
    "https://dexscreener.com/solana/*",
    "https://solscan.io/token/*",
    "https://birdeye.so/token/*",
    "https://pump.fun/coin/*"
  ]);
  assert.equal(manifest.browser_specific_settings?.gecko?.id, "solana-rug-shield@monis.dpdns.org");
  assert.equal(manifest.browser_specific_settings?.gecko?.strict_min_version, "109.0");
  assert.deepEqual(
    manifest.browser_specific_settings?.gecko?.data_collection_permissions,
    { required: ["none"] }
  );
});

// 5. Packaged Firefox AMO & Chrome MV3 ZIP archive integrity
test("dist Firefox AMO & Chrome MV3 ZIPs exist, contain exact runtime files, and have valid manifests & PNGs", async () => {
  const expected = [
    "manifest.json",
    "content.js",
    "overlay.css",
    "popup.html",
    "popup.js",
    "icons/icon-16.png",
    "icons/icon-32.png",
    "icons/icon-48.png",
    "icons/icon-128.png"
  ];

  const ffEntries = readZipEntries(await readFile(join(root, "dist/solana-rug-shield-overlay-firefox.zip")));
  assert.deepEqual(Array.from(ffEntries.keys()), expected);
  const ffManifest = JSON.parse(ffEntries.get("manifest.json").toString("utf8"));
  assert.equal(ffManifest.version, "1.0.0");
  assert.equal(ffManifest.browser_specific_settings?.gecko?.id, "solana-rug-shield@monis.dpdns.org");
  assert.deepEqual(ffManifest.browser_specific_settings?.gecko?.data_collection_permissions, { required: ["none"] });

  const chromeEntries = readZipEntries(await readFile(join(root, "dist/solana-rug-shield-overlay-chrome.zip")));
  assert.deepEqual(Array.from(chromeEntries.keys()), expected);
  const chromeManifest = JSON.parse(chromeEntries.get("manifest.json").toString("utf8"));
  assert.equal(chromeManifest.version, "1.0.0");
  assert.equal(chromeManifest.browser_specific_settings, undefined);

  for (const sz of [16, 32, 48, 128]) {
    const png = ffEntries.get(`icons/icon-${sz}.png`);
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), sz);
    assert.equal(png.readUInt32BE(20), sz);
  }
});

function httpsGetJson(urlStr) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      { family: 4, timeout: 15000, headers: { Accept: "application/json", "User-Agent": "solana-rug-shield-test/1.0" } },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              json: JSON.parse(Buffer.concat(chunks).toString("utf8"))
            });
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
  });
}

// 6. Live smoke against swap.monis.dpdns.org/api/safety
test("live smoke: swap.monis.dpdns.org/api/safety returns CORS * and valid Rug-Shield JSON for JUP", async () => {
  const resp = await httpsGetJson(contentApi.buildSafetyApiUrl(JUP_MINT));
  assert.equal(resp.status, 200);
  assert.equal(resp.headers["access-control-allow-origin"], "*");
  const data = resp.json;
  assert.equal(data.mint?.address, JUP_MINT);
  assert.equal(data.mint?.isMint, true);
  assert.ok(["SAFE", "CAUTION", "HIGH RISK"].includes(data.verdict), `unexpected verdict: ${data.verdict}`);
  assert.equal(typeof data.score, "number");
  const summary = contentApi.summarizeSafety(data, JUP_MINT);
  assert.equal(summary.mint, JUP_MINT);
  assert.equal(summary.mintAuthLabel, "Renounced");
  assert.equal(summary.freezeAuthLabel, "Renounced");
});
