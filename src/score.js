'use strict';
/**
 * Transparent scoring model for the due-diligence memo.
 *
 * Every check is a plain rule over a cited figure: name, measured value,
 * threshold, status (pass / warn / fail / info) and the source the figure
 * came from. Section weights are fixed and printed in the memo, so any
 * reader can recompute the total by hand. This is a research aid, not
 * investment advice.
 */

function check(name, section, status, value, detail, source) {
  return { name, section, status, value, detail, source };
}

function scoreMarket({ marketCapUsd, volume24hUsd, marketCount }) {
  const out = [];
  const src = 'CoinGecko coin data (market_data)';
  if (marketCapUsd == null) {
    out.push(check('Market capitalisation', 'Market & liquidity', 'info', null, 'Not reported by CoinGecko.', src));
  } else if (marketCapUsd >= 1e9) {
    out.push(check('Market capitalisation', 'Market & liquidity', 'pass', marketCapUsd, '≥ $1B — large-cap for a Solana token.', src));
  } else if (marketCapUsd >= 1e8) {
    out.push(check('Market capitalisation', 'Market & liquidity', 'warn', marketCapUsd, '$100M–$1B — mid-cap, thinner books.', src));
  } else {
    out.push(check('Market capitalisation', 'Market & liquidity', 'fail', marketCapUsd, '< $100M — small-cap, high slippage risk.', src));
  }
  if (volume24hUsd != null && marketCapUsd) {
    const ratio = volume24hUsd / marketCapUsd;
    const status = ratio >= 0.05 ? 'pass' : ratio >= 0.01 ? 'warn' : 'fail';
    out.push(check('24h volume / market cap', 'Market & liquidity', status, ratio,
      `${(ratio * 100).toFixed(2)}% daily turnover (pass ≥ 5%, warn ≥ 1%).`, src));
  }
  if (marketCount != null) {
    const status = marketCount >= 50 ? 'pass' : marketCount >= 10 ? 'warn' : 'fail';
    out.push(check('Listed markets (tickers)', 'Market & liquidity', status, marketCount,
      'Distinct trading pairs reported by CoinGecko (pass ≥ 50, warn ≥ 10).', 'CoinGecko tickers'));
  }
  return out;
}

function scorePrice({ volatility90d, maxDrawdown90d, change30dPct }) {
  const out = [];
  const src = 'CoinGecko market_chart, 90d daily prices';
  if (volatility90d != null) {
    const status = volatility90d <= 0.8 ? 'pass' : volatility90d <= 1.5 ? 'warn' : 'fail';
    out.push(check('Annualised volatility (90d)', 'Price behaviour', status, volatility90d,
      `${(volatility90d * 100).toFixed(0)}% annualised from daily log returns (pass ≤ 80%, warn ≤ 150%).`, src));
  }
  if (maxDrawdown90d != null) {
    const status = maxDrawdown90d >= -0.3 ? 'pass' : maxDrawdown90d >= -0.6 ? 'warn' : 'fail';
    out.push(check('Max drawdown (90d)', 'Price behaviour', status, maxDrawdown90d,
      `${(maxDrawdown90d * 100).toFixed(1)}% peak-to-trough in the last 90 days (pass ≥ −30%, warn ≥ −60%).`, src));
  }
  if (change30dPct != null) {
    out.push(check('30d price change', 'Price behaviour', 'info', change30dPct,
      `${change30dPct >= 0 ? '+' : ''}${change30dPct.toFixed(1)}% over 30 days (informational, not scored as good/bad).`,
      'CoinGecko coin data (market_data)'));
  }
  return out;
}

function scoreHolders({ top1Share, top10Share, top20Share }) {
  const out = [];
  const src = 'Solana RPC getTokenLargestAccounts';
  const caveat = 'Largest *accounts* include exchange, LP and custody wallets — an upper bound on holder concentration, not a count of people.';
  if (top10Share != null) {
    const status = top10Share <= 0.35 ? 'pass' : top10Share <= 0.6 ? 'warn' : 'fail';
    out.push(check('Top-10 accounts share of supply', 'Holder concentration', status, top10Share,
      `${(top10Share * 100).toFixed(1)}% of supply sits in the 10 largest token accounts (pass ≤ 35%, warn ≤ 60%). ${caveat}`, src));
  }
  if (top1Share != null) {
    const status = top1Share <= 0.15 ? 'pass' : top1Share <= 0.3 ? 'warn' : 'fail';
    out.push(check('Largest account share', 'Holder concentration', status, top1Share,
      `${(top1Share * 100).toFixed(1)}% in the single largest account (pass ≤ 15%, warn ≤ 30%). ${caveat}`, src));
  }
  if (top20Share != null) {
    out.push(check('Top-20 accounts share', 'Holder concentration', 'info', top20Share,
      `${(top20Share * 100).toFixed(1)}% in the 20 largest accounts (informational).`, src));
  }
  return out;
}

function scoreMintSafety({ mintAuthority, freezeAuthority }) {
  const out = [];
  const src = 'Solana RPC getAccountInfo (mint)';
  out.push(check('Mint authority', 'Mint & freeze safety',
    mintAuthority == null ? 'pass' : 'fail', mintAuthority,
    mintAuthority == null
      ? 'Renounced — no one can mint new supply.'
      : `ACTIVE (${mintAuthority}) — supply can be inflated by the authority holder.`, src));
  out.push(check('Freeze authority', 'Mint & freeze safety',
    freezeAuthority == null ? 'pass' : 'warn', freezeAuthority,
    freezeAuthority == null
      ? 'Renounced — holders cannot be frozen out of their tokens.'
      : `ACTIVE (${freezeAuthority}) — the authority can freeze token accounts.`, src));
  return out;
}

function scoreCommunity({ watchlistUsers, sentimentUpPct }) {
  // Note: CoinGecko's legacy community_score / developer_score and the
  // community_data / developer_data blocks come back null on the current
  // public API for most tokens, so this section scores the interest
  // signals the API actually returns today.
  const out = [];
  const src = 'CoinGecko coin data';
  if (watchlistUsers != null) {
    const status = watchlistUsers >= 100000 ? 'pass' : watchlistUsers >= 10000 ? 'warn' : 'fail';
    out.push(check('CoinGecko watchlist users', 'Community interest', status, watchlistUsers,
      `${watchlistUsers.toLocaleString('en-US')} users track this token on CoinGecko (pass ≥ 100k, warn ≥ 10k).`, src));
  }
  if (sentimentUpPct != null) {
    out.push(check('CoinGecko sentiment votes (up)', 'Community interest', 'info', sentimentUpPct,
      `${sentimentUpPct}% of CoinGecko votes are positive (informational — vote counts can be small).`, src));
  }
  return out;
}

const SECTION_WEIGHTS = {
  'Market & liquidity': 30,
  'Price behaviour': 20,
  'Holder concentration': 25,
  'Mint & freeze safety': 15,
  'Community interest': 10,
};
const STATUS_POINTS = { pass: 1, warn: 0.5, fail: 0 };

/** Weighted 0–100 total; `info` checks are listed but not scored. */
function totalScore(checks) {
  const perSection = {};
  for (const c of checks) {
    if (c.status === 'info') continue;
    perSection[c.section] = perSection[c.section] || { got: 0, max: 0 };
    perSection[c.section].max += 1;
    perSection[c.section].got += STATUS_POINTS[c.status] ?? 0;
  }
  let total = 0, scoredWeight = 0;
  const breakdown = {};
  for (const [section, w] of Object.entries(SECTION_WEIGHTS)) {
    const s = perSection[section];
    if (!s || s.max === 0) { breakdown[section] = null; continue; }
    const pts = (s.got / s.max) * w;
    breakdown[section] = Math.round(pts * 10) / 10;
    total += pts;
    scoredWeight += w;
  }
  return { total: Math.round(total), breakdown, weights: SECTION_WEIGHTS, scoredWeight };
}

function verdict(total) {
  if (total >= 75) return 'LOWER RISK PROFILE — passes most checks; still verify the flagged items yourself.';
  if (total >= 50) return 'MIXED PROFILE — material risks flagged below; deeper manual review warranted.';
  return 'HIGHER RISK PROFILE — multiple failed checks; treat with caution.';
}

module.exports = { scoreMarket, scorePrice, scoreHolders, scoreMintSafety, scoreCommunity, totalScore, verdict };
