# Check Before You Buy

A **one-screen pre-swap safety check for Solana tokens**, built for the
**CoinGecko “Long Tail” hackathon**, track **“Consumer Apps”**
(Superteam Earn).

Paste a Solana token address before you swap. In a few seconds you get
a plain-language verdict — **SAFE**, **CAUTION** or **AVOID** — and up
to three reasons in plain English. No jargon, no charts, no wallet
needed. It is built to answer the track's own question: *could someone
new to crypto use it without help?*

> Research aid only. Nothing here is investment advice.

## Demo

- **Hosted demo (read-only):** https://rongt9161-oss.github.io/coingecko-preswap-check/
  — the one-screen UI with three pre-run example verdicts (Jimmy
  Rustles AVOID, AVA CAUTION, USDC SAFE) from the real run on
  2026-12-07. The hosted page has no backend, so it shows the pre-run
  examples; the local server below checks any address live.
- **Local server:** `npm start`, then open http://localhost:8791
  (paste any Solana token address → live verdict;
  `/api/check?mint=<address>` returns the verdict + full memo as JSON;
  `/api/health` returns `{"ok":true}`).
- **Demo video (≤ 3 min):** [video/preswap-check-demo.mp4](video/preswap-check-demo.mp4)
  — screen walkthrough (risky mint → AVOID → USDC → SAFE → AVA
  CAUTION), with burned-in captions. Not yet on YouTube; upload as
  unlisted before filing. Narration script:
  [video/narration-script.md](video/narration-script.md) (narration
  audio pending — see RESULTS.md).
- **Screenshots:** see below.

## Screenshots

Captured 2026-12-07 from the local server (http://localhost:8791),
all showing real verdicts from the real run that day.

![One-screen UI — paste an address, get a verdict](assets/screenshots/01-input.png)

*The whole product: one input, one button, three example tokens to try.*

![Jimmy Rustles — AVOID 34](assets/screenshots/02-avoid-jimmy.png)

*Jimmy Rustles: AVOID 34. Worth only $124.5K, listed on 5 exchanges, price swings ~695% a year — and the page says the mint check could not run, so the verdict is provisional.*

![USDC — SAFE 76](assets/screenshots/03-safe-usdc.png)

*USDC: SAFE 76 — but the reasons still show the caveat: mint and freeze authorities are ACTIVE. SAFE does not mean risk-free.*

![AVA — CAUTION 41](assets/screenshots/04-caution-ava.png)

*AVA: CAUTION 41. Top-10 wallets hold 77.0% of supply; mint and freeze both renounced.*

## Today's checks (real run, 2026-12-07)

Run with `node src/check.js <mint>` (09:35–09:37 UTC). CoinGecko data
fetched live; holder data from CoinGecko on-chain top holders; mint /
freeze facts from Solana mainnet (see RESULTS.md for the cache note on
the two newest tokens).

| Token | Safety | Verdict | Why (plain English) |
|---|---|---|---|
| Jimmy Rustles (JIMMY) | 34 | **AVOID** | Worth only $124.5K; listed on 5 exchanges; price swings ~695%/yr |
| pqc.market (PQC) | 27 | **AVOID** | Worth only $142.8K; listed on 5 exchanges; price swings ~1192%/yr |
| AVA (Ava AI) | 41 | **CAUTION** | Top-10 wallets hold 77.0% of supply |
| JUP (Jupiter) | 66 | **CAUTION** | Top-10 wallets hold 64.7% of supply |
| USDC | 76 | **SAFE** | Mint + freeze authorities ACTIVE (the caveat, not the headline) |
| BONK | 79 | **SAFE** | Top-10 wallets hold 40.8% |

The anchors calibrate the verdicts: BONK (79), JUP (66) and USDC (76)
reproduce exactly the scores our AI Agents track entry published for
them — same engine, same data, same numbers.

## How the verdict works

Every token runs through the same transparent checklist (see
“Scoring model” below). The safety score is 0–100:

- **SAFE ≥ 70** — looks OK on today's checks; still do your own research.
- **CAUTION 40–69** — some real risks showed up; think twice before buying.
- **AVOID < 40** — multiple serious risks; for most people, the safer move is not to buy.

The verdict layer (`src/verdict.js`) turns the checklist into at most
three short reasons in plain English — "the creators can still print
new coins whenever they want", never "mint authority active". Reasons
come from the token's own checks: failed checks first (mint/freeze
control first — the risk newcomers most often miss), then warnings; if
nothing failed or warned, the reasons are the positives ("Nobody can
print new coins"). If a section has no data it is left out, the score
is rescaled to 0–100, and the page says the verdict is provisional.

## How it differs from our AI Agents track entry

Our other Long Tail entry (track “AI Agents with CoinGecko Data”) is a
**single-token due-diligence agent**: you give it one token, it writes
one research memo. This project reuses that scoring engine but is a
different product for a different user:

- **A verdict, not a memo:** the output is one word a newcomer can act
  on, plus three plain sentences — the Consumer track's question is
  whether someone new to crypto can use it without help.
- **One screen, nothing else:** a single input, a verdict, the reasons.
  No tables, no charts, no wallet.
- **New code (built 7 Dec, inside the build window):** the verdict
  layer (`src/verdict.js`), the check CLI (`src/check.js`), the
  one-screen UI and server (`docs/index.html`, `src/server.js`). The
  scoring engine (`src/score.js`), pipeline (`src/dd.js`) and API/RPC
  clients are forked unchanged from track 1 (one documented
  environment-driven exception in `src/solana.js`, see below) and
  credited as such.

## Install & run

Requirements: Node.js ≥ 18 (no npm dependencies — standard library only).

```bash
git clone https://github.com/rongt9161-oss/coingecko-preswap-check && cd coingecko-preswap-check
cp .env.example .env        # optional: add your CoinGecko API key
npm start                   # serve the UI on http://localhost:8791
```

Check one token from the command line:

```bash
node src/check.js 38M2z4UCfZEkUHFzD48vhKQhFhNyRGto8pZbLjNipump   # Jimmy Rustles → AVOID
node src/check.js EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v   # USDC → SAFE
```

Without any API key the app uses the free public CoinGecko API and the
public Solana RPC; responses are cached on disk (10 min; holder data
24h) to respect rate limits.

## How CoinGecko API is used

CoinGecko data drives every part of this product:

- `GET /coins/solana/contract/{mint}` — per-token profile + market data
  (price, market cap, FDV, 24h volume, ATH, supplies, tickers, watchlist
  and sentiment stats).
- `GET /coins/{id}/market_chart?vs_currency=usd&days=90` — 90 days of
  prices → annualised volatility and max drawdown.
- `GET /onchain/networks/solana/tokens/{mint}/top_holders` — ranked
  holder percentages (Analyst/Pro key), the primary holder-concentration
  source; Solana RPC is the keyless fallback.
- `GET /onchain/networks/solana/trending_pools` — where the demo's
  risky examples come from: the base tokens of today's trending Solana
  pools (GeckoTerminal data served by the CoinGecko API).

Every figure carries its source endpoint and fetch timestamp in the
full memo (`/api/check` returns it alongside the verdict). Data
provided by CoinGecko — attribution is printed on the page, under every
verdict.

## How Solana is used

Solana supplies the on-chain facts CoinGecko does not have, read
directly from mainnet via JSON-RPC (`src/solana.js`):

- `getAccountInfo` (jsonParsed) on the mint account — decimals, supply,
  and the **mint authority** and **freeze authority**: whether anyone can
  still inflate the supply or freeze holders. This is the check that
  flags even USDC.
- `getTokenLargestAccounts` — the 20 largest token accounts, converted
  into top-1/10/20 shares of supply when CoinGecko's holder data is
  unavailable. Verdicts always note these are *accounts* (exchanges, LPs,
  custody), so concentration is an upper bound, not a headcount.

One documented adaptation of the forked client: `getMintInfo` reads an
optional `SOLANA_MINT_TTL_MS` env var (default: the standard 10-min
cache TTL). Mint/freeze authority changes rarely, so a longer TTL is
safe — and it is what let the 2026-12-07 run complete when live Solana
RPC POSTs were blocked in the build sandbox (see RESULTS.md). The memo
always records whether the value came from cache, with its fetch time.

## Scoring model

Fixed, published ruleset (`src/score.js`): Market & liquidity 30 ·
Price behaviour 20 · Holder concentration 25 · Mint & freeze safety 15 ·
Community interest 10. Pass = full points, warn = half, fail = zero;
informational checks are listed but not scored. Sections without data
are excluded and the safety score is rescaled to 0–100 over the
sections actually scored (the same convention as our Analytics track
entry). **Verdict bands: SAFE ≥ 70 · CAUTION 40–69 · AVOID < 40.**

## What was built from 1 Dec

This repo was created on **7 December 2026**, inside the Long Tail build
window. New for this track: the plain-language verdict layer
(`src/verdict.js` — SAFE / CAUTION / AVOID + max 3 plain-English
reasons), the check CLI (`src/check.js`), the one-screen UI
(`docs/index.html`, with three pre-run example verdicts for the hosted
demo) and its server (`src/server.js`, port 8791). Forked from our own
track-1 project (same team, disclosed above): the scoring ruleset, the
memo pipeline, and the CoinGecko / Solana clients (plus the one
documented `SOLANA_MINT_TTL_MS` addition in `src/solana.js`).

## Project structure

```
src/verdict.js     Plain-language verdict layer (NEW: bands + reasons)
src/check.js       CLI: one-token check → verdict + reasons (NEW)
src/server.js      Local server: UI + /api/check + /api/health (NEW, port 8791)
src/dd.js          Pipeline: gather → score → memo (JSON + Markdown) [forked]
src/score.js       Transparent checklist + weighted scoring model [forked]
src/coingecko.js   CoinGecko client (keyless or keyed, disk cache) [forked]
src/solana.js      Solana JSON-RPC client (multi-endpoint, cache) [forked*]
src/reason.js      One-line reason helpers shared with the verdict layer [forked]
src/cli.js         Command-line single-token memo (engine) [forked]
docs/index.html    One-screen UI + pre-run example verdicts (GitHub Pages)
reports/<date>/    checks/*.json — full memo + verdict per checked token
assets/screenshots/  4 verified screenshots (input, AVOID, SAFE, CAUTION)
video/             demo video + narration script + build script
```
\* `src/solana.js`: one addition only — `SOLANA_MINT_TTL_MS` env override
for the mint-account cache TTL (see “How Solana is used”).

## License

MIT — see `LICENSE`.
