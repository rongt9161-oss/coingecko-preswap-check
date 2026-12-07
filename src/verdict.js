'use strict';
/**
 * Plain-language verdict layer — the new feature built for the Consumer
 * Apps track (Dec 2026, inside the Long Tail build window).
 *
 * Turns a due-diligence memo (score.js checklist over live CoinGecko +
 * Solana data) into one verdict a newcomer can act on, plus at most
 * three short reasons in plain English, no jargon. Every reason is
 * derived mechanically from the memo's own checks — no hand-written
 * copy per token, no invented figures.
 *
 * Bands (fixed, printed on the page) apply to the NORMALISED score:
 * when a section has no data it is excluded and the score is rescaled
 * to 0–100 (the same convention as the Analytics track: safety is the
 * normalised score over the sections actually scored). Missing sections
 * are listed on the verdict so a verdict built without the mint check
 * is visibly provisional.
 *   SAFE     — score >= 70
 *   CAUTION  — score 40–69
 *   AVOID    — score < 40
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

/**
 * One plain-English sentence for a failed or warning check.
 * No jargon: "mint authority" becomes "the creators can print new
 * coins", "top-10 share" becomes "a few wallets hold most of it".
 */
function plainReason(check, memo) {
  const f = memo.facts;
  const hs = memo.holderShares || {};
  switch (check.name) {
    case 'Mint authority':
      return 'The creators can still print new coins whenever they want — your share could be watered down.';
    case 'Freeze authority':
      return 'The creators can freeze your coins, so you might not be able to move or sell them.';
    case 'Top-10 accounts share of supply':
      return `Just 10 wallets hold ${pct(hs.top10Share)} of all the coins — if a few of them sell, the price can crash.`;
    case 'Largest account share':
      return `One single wallet holds ${pct(hs.top1Share)} of all the coins.`;
    case 'Market capitalisation':
      return check.status === 'fail'
        ? `This coin is worth only ${usd(f.marketCapUsd)} in total — very small, so prices swing hard and selling can be difficult.`
        : `This coin is worth ${usd(f.marketCapUsd)} in total — on the smaller side, so expect choppy prices.`;
    case '24h volume / market cap':
      return `Very few people are trading it each day — you might not be able to sell when you want to.`;
    case 'Listed markets (tickers)':
      return `It is only listed on ${check.value} exchange${check.value === 1 ? '' : 's'} — few places to buy or sell.`;
    case 'Annualised volatility (90d)':
      return `Its price swings wildly — at this pace it moves about ${pct(check.value, 0)} in a year.`;
    case 'Max drawdown (90d)':
      return `It has already fallen ${pct(Math.abs(check.value))} from its recent high.`;
    case 'CoinGecko watchlist users':
      return `Hardly anyone is watching this coin on CoinGecko — almost no public scrutiny.`;
    default:
      return String(check.detail || check.name).split('. ')[0] + '.';
  }
}

/** Plain-English reassurance for a check that passed cleanly. */
function plainPositive(check, memo) {
  const hs = memo.holderShares || {};
  switch (check.name) {
    case 'Mint authority':
      return 'Nobody can print new coins — the supply is fixed.';
    case 'Freeze authority':
      return 'Nobody can freeze your coins.';
    case 'Top-10 accounts share of supply':
      return `Ownership is spread out — the 10 biggest wallets hold only ${pct(hs.top10Share)} of all coins.`;
    case 'Market capitalisation':
      return `It is a big, well-traded coin (worth ${usd(memo.facts.marketCapUsd)} in total).`;
    case 'Listed markets (tickers)':
      return `It is listed on ${check.value} exchanges, so it is easy to buy and sell.`;
    case 'Annualised volatility (90d)':
      return `Its price has been fairly steady for the last 90 days.`;
    default:
      return null;
  }
}

function pick(checks, status) {
  const bySection = [...checks].sort(
    (a, b) => SECTION_PRIORITY.indexOf(a.section) - SECTION_PRIORITY.indexOf(b.section),
  );
  return bySection.filter((c) => c.status === status);
}

function bandFor(score) {
  if (score >= 70) return 'SAFE';
  if (score >= 40) return 'CAUTION';
  return 'AVOID';
}

const BAND_LINE = {
  SAFE: 'Looks OK on today\u2019s checks. Still do your own research before buying.',
  CAUTION: 'Some real risks showed up. Read the reasons below and think twice before buying.',
  AVOID: 'Multiple serious risks. For most people, the safer move is not to buy this one.',
};

/**
 * verdictFor(memo) -> { verdict, score, rawScore, scoreOutOf,
 *   missingSections[], line, reasons[], facts }
 * `score` is the normalised 0–100 safety score used for the band;
 * `rawScore` is the engine's raw total over the sections actually
 * scored. Reasons: up to 3. Failed checks first (worst section first),
 * then warnings. If nothing failed or warned, up to 3 positive notes.
 */
function verdictFor(memo) {
  const scoreOutOf = memo.scoreOutOf || 100;
  const score = scoreOutOf >= 100 ? memo.score : Math.round((memo.score / scoreOutOf) * 100);
  const verdict = bandFor(score);
  const missingSections = Object.entries(memo.scoreBreakdown || {})
    .filter(([, pts]) => pts == null).map(([s]) => s);
  const reasons = [];
  for (const c of pick(memo.checks, 'fail')) {
    if (reasons.length >= 3) break;
    reasons.push(plainReason(c, memo));
  }
  if (reasons.length < 3) {
    for (const c of pick(memo.checks, 'warn')) {
      if (reasons.length >= 3) break;
      reasons.push(plainReason(c, memo));
    }
  }
  if (!reasons.length) {
    for (const c of pick(memo.checks, 'pass')) {
      if (reasons.length >= 3) break;
      const p = plainPositive(c, memo);
      if (p) reasons.push(p);
    }
  }
  if (!reasons.length) reasons.push('No strong signal either way from today\u2019s checks.');
  const f = memo.facts;
  return {
    verdict,
    score,
    rawScore: memo.score,
    scoreOutOf,
    missingSections,
    line: BAND_LINE[verdict],
    reasons,
    token: { id: f.id, name: f.name, symbol: f.symbol, mint: f.mint },
    facts: {
      priceUsd: f.priceUsd,
      marketCapUsd: f.marketCapUsd,
      volume24hUsd: f.volume24hUsd,
      top10Share: (memo.holderShares || {}).top10Share ?? null,
      mintAuthority: memo.mintInfo && memo.mintInfo.mintAuthority !== undefined
        ? memo.mintInfo.mintAuthority : null,
      freezeAuthority: memo.mintInfo && memo.mintInfo.freezeAuthority !== undefined
        ? memo.mintInfo.freezeAuthority : null,
    },
    generatedAt: memo.generatedAt,
  };
}

module.exports = { verdictFor, bandFor, plainReason, BAND_LINE, pct, usd };
