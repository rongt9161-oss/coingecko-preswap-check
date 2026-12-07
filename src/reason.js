'use strict';
/**
 * One-line reason generator for the leaderboard / digest.
 *
 * The digest is meant to be shared, so every row needs a single plain
 * sentence that says *why* the token sits where it sits. Reasons are
 * derived mechanically from the memo's own checklist: the most severe
 * failed check wins (mint/freeze control first — an issuer who can
 * print or freeze is the risk readers most often miss), then failed
 * holder/market/price checks, then warnings. No hand-written copy per
 * token, no invented figures — every number comes from the memo.
 */

const pct = (v, d = 1) => (v == null ? 'n/a' : `${(v * 100).toFixed(d)}%`);
const usd = (v) => {
  if (v == null) return 'n/a';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
};

const SECTION_PRIORITY = [
  'Mint & freeze safety',
  'Holder concentration',
  'Market & liquidity',
  'Price behaviour',
  'Community interest',
];

function shortReason(check, memo) {
  const f = memo.facts;
  const hs = memo.holderShares || {};
  switch (check.name) {
    case 'Mint authority':
      return 'Mint authority is still active — the issuer can print new supply at will.';
    case 'Freeze authority':
      return 'Freeze authority is still active — the issuer can freeze holder accounts.';
    case 'Top-10 accounts share of supply':
      return `Top-10 accounts hold ${pct(hs.top10Share)} of supply — heavy concentration in a few wallets.`;
    case 'Largest account share':
      return `A single account holds ${pct(hs.top1Share)} of supply.`;
    case 'Market capitalisation':
      return check.status === 'fail'
        ? `Market cap is only ${usd(f.marketCapUsd)} — small-cap, thin books, high slippage risk.`
        : `Market cap ${usd(f.marketCapUsd)} — mid-cap with thinner books.`;
    case '24h volume / market cap':
      return `Daily turnover is just ${pct(check.value, 2)} of market cap — hard to exit a position.`;
    case 'Listed markets (tickers)':
      return `Only ${check.value} listed markets on CoinGecko — few places to trade or exit.`;
    case 'Annualised volatility (90d)':
      return `90-day volatility annualises to ${pct(check.value, 0)} — extreme price swings.`;
    case 'Max drawdown (90d)':
      return `Down ${pct(Math.abs(check.value))} from its 90-day peak.`;
    case 'CoinGecko watchlist users':
      return `Only ${(check.value || 0).toLocaleString('en-US')} CoinGecko users track it — little community scrutiny.`;
    default:
      return String(check.detail || check.name).split('. ')[0] + '.';
  }
}

function pick(checks, status) {
  const bySection = [...checks].sort(
    (a, b) => SECTION_PRIORITY.indexOf(a.section) - SECTION_PRIORITY.indexOf(b.section),
  );
  return bySection.find((c) => c.status === status) || null;
}

/** The single most important reason this token ranks where it does. */
function reasonFor(memo) {
  const fail = pick(memo.checks, 'fail');
  if (fail) return shortReason(fail, memo);
  const warn = pick(memo.checks, 'warn');
  if (warn) return shortReason(warn, memo);
  return 'Passes every scored check today — the cleanest profile on the board.';
}

/** Worst-scoring section name, for the safest rows' context line. */
function weakestSection(memo) {
  let worst = null;
  for (const [section, pts] of Object.entries(memo.scoreBreakdown || {})) {
    if (pts == null) continue;
    const w = (memo.scoreWeights || {})[section] || 0;
    if (!w) continue;
    const ratio = pts / w;
    if (!worst || ratio < worst.ratio) worst = { section, ratio };
  }
  return worst ? worst.section : null;
}

module.exports = { reasonFor, weakestSection, pct, usd };
