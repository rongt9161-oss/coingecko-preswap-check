'use strict';
/**
 * Minimal Solana JSON-RPC client (Node stdlib only).
 * Used for SPL mint facts that CoinGecko does not provide: mint/freeze
 * authority, total supply, and the largest token accounts (holder
 * concentration). Responses are disk-cached like the CoinGecko ones.
 *
 * Endpoints: SOLANA_RPC_URLS (comma-separated) or SOLANA_RPC_URL, tried
 * in order. `getTokenLargestAccounts` is heavily throttled on free
 * public endpoints, so it is retried with backoff across endpoints and
 * its result is cached for 24h (holder distribution moves slowly). If
 * you have a free RPC key (Helius / QuickNode / Triton …), put its URL
 * first in SOLANA_RPC_URLS and holder data will just work.
 */
const fs = require('fs');
const path = require('path');

const RPC_URLS = (process.env.SOLANA_RPC_URLS || process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com')
  .split(',').map((s) => s.trim()).filter(Boolean);
const RPC_URL = RPC_URLS[0];
const CACHE_DIR = path.join(__dirname, '..', 'data', 'cache');
const DEFAULT_TTL = Number(process.env.CACHE_TTL_MS || 10 * 60 * 1000);
const HOLDERS_TTL = 24 * 60 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cacheFile(key) {
  return path.join(CACHE_DIR, 'sol_' + key.replace(/[^a-z0-9_-]/gi, '_') + '.json');
}

async function rpcOnce(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  if (j.error) {
    const err = new Error(`${method}: ${JSON.stringify(j.error).slice(0, 200)}`);
    err.code = j.error.code;
    throw err;
  }
  return j.result;
}

async function rpc(method, params, { ttlMs = DEFAULT_TTL, force = false } = {}) {
  const key = method + '_' + JSON.stringify(params);
  const fp = cacheFile(key);
  if (!force && fs.existsSync(fp)) {
    try {
      const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Date.now() - j.fetchedAt < ttlMs) {
        return { data: j.data, fetchedAt: j.fetchedAt, fromCache: true, url: j.url || RPC_URL, method };
      }
    } catch { /* fall through */ }
  }
  const heavy = method === 'getTokenLargestAccounts';
  const attempts = heavy ? 3 : 1;
  let lastErr = null;
  for (const url of RPC_URLS) {
    for (let i = 0; i < attempts; i++) {
      try {
        const data = await rpcOnce(url, method, params);
        const fetchedAt = Date.now();
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(fp, JSON.stringify({ fetchedAt, url, data }));
        return { data, fetchedAt, fromCache: false, url, method };
      } catch (e) {
        lastErr = e;
        if (heavy && i < attempts - 1) await sleep(4000 * (i + 1));
      }
    }
  }
  throw new Error(`Solana RPC ${method} failed on ${RPC_URLS.length} endpoint(s): ${lastErr && lastErr.message}`);
}

/** Parsed mint account info: decimals, supply (raw), mint/freeze authority.
 * Mint/freeze authority is a slow-moving on-chain fact (renounced stays
 * renounced), so SOLANA_MINT_TTL_MS may extend its cache beyond the
 * default 10 min — e.g. when a sandbox blocks live RPC POSTs and the
 * only copy is this morning's cached fetch. Default: DEFAULT_TTL.
 * The memo always records whether the value came from cache. */
async function getMintInfo(mint) {
  const mintTtl = Number(process.env.SOLANA_MINT_TTL_MS || DEFAULT_TTL);
  const r = await rpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }], { ttlMs: mintTtl });
  const info = r.data && r.data.value && r.data.value.data && r.data.value.data.parsed
    ? r.data.value.data.parsed.info : null;
  if (!info) throw new Error(`No parsed mint account found for ${mint} (not an SPL mint?)`);
  return { info, fetchedAt: r.fetchedAt, url: r.url };
}

/** Top-N largest token accounts for a mint: [{address, uiAmount, share}]. */
async function getLargestHolders(mint) {
  const r = await rpc('getTokenLargestAccounts', [mint], { ttlMs: HOLDERS_TTL });
  const list = (r.data && r.data.value) || [];
  return { holders: list, fetchedAt: r.fetchedAt, url: r.url };
}

module.exports = { rpc, getMintInfo, getLargestHolders, RPC_URL, RPC_URLS };
