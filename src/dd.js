'use strict';
/**
 * Due-diligence pipeline.
 *
 * Given a Solana mint address (or a CoinGecko coin id), gather:
 *   CoinGecko: coin profile + market data, 90d price history, tickers
 *   Solana RPC: mint/freeze authority, total supply, largest accounts
 * then run the transparent checklist in score.js and produce a memo
 * object (JSON) plus a Markdown rendering. Every figure carries its
 * source endpoint and fetch timestamp.
 */
const { cgGet } = require('./coingecko');
const solana = require('./solana');
const S = require('./score');

const iso = (ms) => new Date(ms).toISOString();
const isMint = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '');

function dailyCloses(prices) {
  // prices: [[ms, price], ...] -> one close per UTC day (last point of day)
  const byDay = new Map();
  for (const [ms, p] of prices) {
    const d = new Date(ms).toISOString().slice(0, 10);
    byDay.set(d, p);
  }
  return [...byDay.entries()].sort().map(([day, close]) => ({ day, close }));
}

function priceStats(closes) {
  if (!closes || closes.length < 3) return {};
  const vals = closes.map((c) => c.close);
  const rets = [];
  for (let i = 1; i < vals.length; i++) rets.push(Math.log(vals[i] / vals[i - 1]));
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  const volatility90d = Math.sqrt(variance) * Math.sqrt(365);
  let peak = vals[0], maxDD = 0;
  for (const v of vals) { peak = Math.max(peak, v); maxDD = Math.min(maxDD, v / peak - 1); }
  return { volatility90d, maxDrawdown90d: maxDD, days: vals.length, firstClose: vals[0], lastClose: vals[vals.length - 1] };
}

async function runDueDiligence(input, { force = false } = {}) {
  const sources = [];
  const cite = (label, r) => {
    const s = { label, url: r.url + (r.method ? ` (${r.method})` : ''), fetchedAt: iso(r.fetchedAt), fromCache: !!r.fromCache };
    sources.push(s);
    return s;
  };

  let coin, coinFetched;
  let mint = null;
  if (isMint(input)) {
    mint = input;
    const r = await cgGet(`/coins/solana/contract/${mint}`, { force });
    coin = r.data; coinFetched = cite('CoinGecko coin by Solana contract', r);
  } else {
    const r = await cgGet(`/coins/${encodeURIComponent(input)}?localization=false&tickers=true&market_data=true&community_data=true&developer_data=true&sparkline=false`, { force });
    coin = r.data; coinFetched = cite('CoinGecko coin profile', r);
    mint = (coin.platforms && coin.platforms.solana) || null;
  }
  const md = coin.market_data || {};

  // Note: CoinGecko's legacy community_score / developer_score fields
  // come back null on the current public API, so the Community section
  // scores watchlist/sentiment signals from this same response instead
  // (see score.js). No extra API call is spent on the dead fields.

  let chartStats = {};
  try {
    const r = await cgGet(`/coins/${coin.id}/market_chart?vs_currency=usd&days=90`, { force });
    cite('CoinGecko market_chart 90d', r);
    chartStats = priceStats(dailyCloses(r.data.prices || []));
  } catch (e) {
    chartStats = { error: e.message };
  }

  let mintInfo = null, holdersInfo = null, holdersError = null;
  if (mint) {
    try {
      const r = await solana.getMintInfo(mint);
      cite('Solana RPC getAccountInfo (mint)', r);
      mintInfo = r.info;
    } catch (e) { mintInfo = { error: e.message }; }
    try {
      const r = await solana.getLargestHolders(mint);
      cite('Solana RPC getTokenLargestAccounts', r);
      holdersInfo = r.holders;
    } catch (e) { holdersError = e.message; }
  }

  // CoinGecko Pro onchain top_holders (Analyst/Pro key): ranked holders
  // with supply percentages — the reliable holder source when a key is
  // configured; the Solana RPC largest-accounts call below stays as the
  // keyless fallback.
  let cgShares = null;
  if (mint && process.env.COINGECKO_API_KEY) {
    try {
      const r = await cgGet(`/onchain/networks/solana/tokens/${mint}/top_holders`, { force, ttlMs: 24 * 60 * 60 * 1000 });
      cite('CoinGecko onchain top_holders', r);
      const hs = (r.data && r.data.data && r.data.data.attributes && r.data.data.attributes.holders) || [];
      const pcts = hs.map((h) => Number(h.percentage || 0) / 100).filter((n) => n > 0).sort((a, b) => b - a);
      if (pcts.length) {
        const sum = (n) => pcts.slice(0, n).reduce((a, b) => a + b, 0);
        cgShares = { top1Share: pcts[0], top10Share: sum(10), top20Share: pcts.length >= 20 ? sum(20) : null, accountsSeen: pcts.length, source: 'coingecko-onchain' };
      }
    } catch { /* fall through to the RPC-derived shares */ }
  }

  // Holder concentration from largest accounts vs total supply (ui amounts).
  let holderShares = cgShares || {};
  if (!Object.keys(holderShares).length && holdersInfo && Array.isArray(holdersInfo) && mintInfo && mintInfo.supply) {
    const supplyUi = Number(mintInfo.supply) / 10 ** Number(mintInfo.decimals || 0);
    const amounts = holdersInfo.map((h) => Number(h.uiAmount || 0)).sort((a, b) => b - a);
    const sum = (n) => amounts.slice(0, n).reduce((a, b) => a + b, 0);
    if (supplyUi > 0) {
      holderShares = {
        top1Share: amounts[0] / supplyUi,
        top10Share: sum(10) / supplyUi,
        top20Share: sum(20) / supplyUi,
        accountsSeen: amounts.length,
      };
    }
  }

  const facts = {
    id: coin.id,
    name: coin.name,
    symbol: (coin.symbol || '').toUpperCase(),
    mint: mint || null,
    genesisDate: coin.genesis_date || null,
    marketCapRank: coin.market_cap_rank || null,
    priceUsd: md.current_price ? md.current_price.usd : null,
    marketCapUsd: md.market_cap ? md.market_cap.usd : null,
    fullyDilutedValuationUsd: md.fully_diluted_valuation ? md.fully_diluted_valuation.usd : null,
    volume24hUsd: md.total_volume ? md.total_volume.usd : null,
    circulatingSupply: md.circulating_supply || null,
    totalSupply: md.total_supply || null,
    athUsd: md.ath ? md.ath.usd : null,
    athChangePct: md.ath_change_percentage ? md.ath_change_percentage.usd : null,
    change24hPct: md.price_change_percentage_24h ?? null,
    change30dPct: md.price_change_percentage_30d ?? null,
    marketCount: Array.isArray(coin.tickers) ? coin.tickers.length : null,
    communityScore: coin.community_score ?? null,
    developerScore: coin.developer_score ?? null,
    watchlistUsers: coin.watchlist_portfolio_users ?? null,
    sentimentUpPct: coin.sentiment_votes_up_percentage ?? null,
    homepage: (coin.links && coin.links.homepage && coin.links.homepage[0]) || null,
    ...chartStats,
  };

  const checks = [
    ...S.scoreMarket(facts),
    ...S.scorePrice(facts),
    ...(Object.keys(holderShares).length ? S.scoreHolders(holderShares) : []),
    ...(mintInfo && !mintInfo.error
      ? S.scoreMintSafety({ mintAuthority: mintInfo.mintAuthority, freezeAuthority: mintInfo.freezeAuthority })
      : []),
    ...S.scoreCommunity(facts),
  ];
  if (mint && holdersError && !cgShares) {
    checks.push({
      name: 'Holder concentration data', section: 'Holder concentration', status: 'info', value: null,
      detail: `Largest-accounts lookup unavailable this run (${holdersError}). Free public RPC endpoints throttle getTokenLargestAccounts hard; set a keyed RPC in SOLANA_RPC_URLS to enable this section. Section excluded from the score.`,
      source: 'Solana RPC getTokenLargestAccounts',
    });
  }
  const { total, breakdown, weights, scoredWeight } = S.totalScore(checks);

  const memo = {
    kind: 'token-due-diligence',
    generatedAt: iso(Date.now()),
    subject: { id: facts.id, name: facts.name, symbol: facts.symbol, mint: facts.mint },
    score: total,
    scoreOutOf: scoredWeight,
    verdict: S.verdict(total),
    scoreBreakdown: breakdown,
    scoreWeights: weights,
    facts,
    holderShares,
    mintInfo: mintInfo && !mintInfo.error
      ? { decimals: mintInfo.decimals, supplyRaw: mintInfo.supply, mintAuthority: mintInfo.mintAuthority, freezeAuthority: mintInfo.freezeAuthority }
      : mintInfo,
    checks,
    sources,
    notes: [
      'Largest token accounts include exchange, liquidity-pool and custody wallets; concentration figures are an upper bound, not a count of individual holders.',
      'Scores are a transparent rules checklist over public data — a research aid, not investment advice.',
      'Data: CoinGecko API and Solana mainnet RPC. Figures are as of the fetch timestamps listed under Sources.',
    ],
  };
  memo.markdown = toMarkdown(memo);
  return memo;
}

function fmtUsd(v) {
  if (v == null) return 'n/a';
  if (Math.abs(v) >= 1) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 4 : 2 });
  return '$' + v.toPrecision(3);
}
function fmtPct(v, digits = 1) { return v == null ? 'n/a' : `${v.toFixed(digits)}%`; }
function fmtShare(v) { return v == null ? 'n/a' : `${(v * 100).toFixed(1)}%`; }

function toMarkdown(m) {
  const f = m.facts;
  const lines = [];
  lines.push(`# Due-Diligence Memo — ${f.name} (${f.symbol})`);
  lines.push('');
  lines.push(`Generated: ${m.generatedAt}`);
  if (f.mint) lines.push(`Solana mint: \`${f.mint}\``);
  lines.push(`CoinGecko id: \`${f.id}\`${f.marketCapRank ? ` · market-cap rank #${f.marketCapRank}` : ''}${f.genesisDate ? ` · genesis ${f.genesisDate}` : ''}`);
  lines.push('');
  lines.push(`## Verdict`);
  lines.push(`**Score: ${m.score} points${m.scoreOutOf != null && m.scoreOutOf < 100 ? ` (of ${m.scoreOutOf} available — sections without data are excluded, see checklist)` : ' / 100'} — ${m.verdict}**`);
  lines.push('');
  lines.push(`| Section | Weight | Points |`);
  lines.push(`|---|---|---|`);
  for (const [s, w] of Object.entries(m.scoreWeights)) {
    lines.push(`| ${s} | ${w} | ${m.scoreBreakdown[s] == null ? 'n/a' : m.scoreBreakdown[s]} |`);
  }
  lines.push('');
  lines.push(`## Key figures`);
  lines.push(`- Price: ${fmtUsd(f.priceUsd)} (24h ${fmtPct(f.change24hPct)}, 30d ${fmtPct(f.change30dPct)})`);
  lines.push(`- Market cap: ${fmtUsd(f.marketCapUsd)} · FDV: ${fmtUsd(f.fullyDilutedValuationUsd)} · 24h volume: ${fmtUsd(f.volume24hUsd)}`);
  lines.push(`- ATH: ${fmtUsd(f.athUsd)} (${fmtPct(f.athChangePct)} from ATH)`);
  if (f.volatility90d != null) lines.push(`- 90d annualised volatility: ${(f.volatility90d * 100).toFixed(0)}% · max drawdown 90d: ${(f.maxDrawdown90d * 100).toFixed(1)}% (${f.days} daily closes)`);
  if (m.holderShares.top10Share != null) lines.push(`- Holder concentration: top-1 ${fmtShare(m.holderShares.top1Share)} · top-10 ${fmtShare(m.holderShares.top10Share)}${m.holderShares.top20Share != null ? ` · top-20 ${fmtShare(m.holderShares.top20Share)}` : ` · top-20 n/a (source publishes top ${m.holderShares.accountsSeen} accounts)`} of supply`);
  if (m.mintInfo && m.mintInfo.decimals != null) lines.push(`- Mint authority: ${m.mintInfo.mintAuthority ?? 'renounced (null)'} · Freeze authority: ${m.mintInfo.freezeAuthority ?? 'renounced (null)'} · decimals ${m.mintInfo.decimals}`);
  lines.push('');
  lines.push(`## Checklist`);
  lines.push(`| Check | Section | Status | Detail |`);
  lines.push(`|---|---|---|---|`);
  for (const c of m.checks) {
    lines.push(`| ${c.name} | ${c.section} | ${c.status.toUpperCase()} | ${String(c.detail).replace(/\|/g, '/')} |`);
  }
  lines.push('');
  lines.push(`## Notes & caveats`);
  for (const n of m.notes) lines.push(`- ${n}`);
  lines.push('');
  lines.push(`## Sources`);
  for (const s of m.sources) lines.push(`- ${s.label}: ${s.url} — fetched ${s.fetchedAt}${s.fromCache ? ' (disk cache)' : ''}`);
  lines.push('');
  lines.push(`Data provided by CoinGecko API and Solana mainnet RPC.`);
  return lines.join('\n');
}

module.exports = { runDueDiligence, isMint };
