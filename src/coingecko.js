'use strict';
/**
 * Minimal CoinGecko API client (Node stdlib only).
 *
 * - Works keyless against the free public API (api.coingecko.com/api/v3).
 * - If COINGECKO_API_KEY is set it is sent as the `x-cg-demo-api-key`
 *   header against the public base, or as `x-cg-pro-api-key` when
 *   COINGECKO_API_BASE points at the Pro base (pro-api.coingecko.com).
 *   The hackathon Analyst key is a Pro key (per the grant email).
 * - Every response is cached on disk under data/cache/ with its fetch
 *   timestamp, so the dashboard can be demoed offline from samples and
 *   we stay well inside the free rate limits.
 */
const fs = require('fs');
const path = require('path');

const BASE = (process.env.COINGECKO_API_BASE || 'https://api.coingecko.com/api/v3').replace(/\/$/, '');
const KEY = process.env.COINGECKO_API_KEY || '';
const CACHE_DIR = path.join(__dirname, '..', 'data', 'cache');
const DEFAULT_TTL = Number(process.env.CACHE_TTL_MS || 10 * 60 * 1000);

function cacheFile(key) {
  return path.join(CACHE_DIR, 'cg_' + key.replace(/[^a-z0-9_-]/gi, '_') + '.json');
}

async function cgGet(pathname, { cacheKey, ttlMs = DEFAULT_TTL, force = false } = {}) {
  const key = cacheKey || pathname;
  const fp = cacheFile(key);
  if (!force && fs.existsSync(fp)) {
    try {
      const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Date.now() - j.fetchedAt < ttlMs) {
        return { data: j.data, fetchedAt: j.fetchedAt, fromCache: true, url: BASE + pathname };
      }
    } catch { /* fall through to network */ }
  }
  const headers = { accept: 'application/json' };
  if (KEY) headers[BASE.includes('pro-api.coingecko.com') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = KEY;
  const res = await fetch(BASE + pathname, { headers });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`CoinGecko API ${res.status} for ${pathname}: ${body}`);
  }
  const data = await res.json();
  const fetchedAt = Date.now();
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(fp, JSON.stringify({ fetchedAt, data }));
  return { data, fetchedAt, fromCache: false, url: BASE + pathname };
}

module.exports = { cgGet, BASE };
