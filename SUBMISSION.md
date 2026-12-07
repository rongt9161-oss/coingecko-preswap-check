# Superteam Earn submission — Long Tail: Consumer Apps

**Status:** Built + verified locally 2026-12-07. GitHub repo NOT yet
created, Pages NOT enabled, video NOT yet on YouTube — all pending the
user's go-ahead (see RESULTS.md). Latest-submit target: 2026-12-14.
Listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/
Submit via the human account @courageous-maroon-33.

---

## Project name
Check Before You Buy

## Title / one-liner
A one-screen pre-swap safety check for Solana tokens: paste an
address, get a plain-language SAFE / CAUTION / AVOID verdict with three
reasons anyone can understand — before you buy.

## Description
Every day, people buy Solana tokens they have never checked. The facts
that actually sink holders — an issuer who can still print supply, ten
wallets holding most of the float, a $124K market cap with no exit
liquidity — are scattered across an API and a blockchain nobody checks
before swapping.

Check Before You Buy checks them, in seconds, on one screen:

1. **Paste** — a single input takes any Solana token address. No
   wallet, no signup, no charts.
2. **Check** — the token runs through a published, fixed checklist
   over live CoinGecko API data and Solana mainnet facts: market &
   liquidity (30), 90-day price behaviour (20), holder concentration
   (25), mint & freeze authority (15), community interest (10). Every
   figure carries its source endpoint and fetch timestamp; sections
   without data are excluded, the score is rescaled, and the page says
   the verdict is provisional — nothing is invented.
3. **Verdict** — one word a newcomer can act on: SAFE (≥70), CAUTION
   (40–69) or AVOID (<40), plus at most three short reasons in plain
   English — "the creators can still print new coins whenever they
   want", never "mint authority active".

From the first real run (2026-12-07): Jimmy Rustles, a token from
today's trending pools, scores AVOID 34 — worth only $124.5K, listed
on 5 exchanges, price swinging ~695% a year. USDC scores SAFE 76, but
its top reasons still show the caveat: mint and freeze authorities are
ACTIVE — SAFE does not mean risk-free. AVA scores CAUTION 41 (top-10
wallets hold 77.0%). Calibration anchors BONK (79) and JUP (66)
reproduce exactly the scores our AI Agents track entry published for
them.

This is a separate project from our AI Agents track entry: that one
writes a due-diligence memo for a single token you ask about; this one
is a use-it-before-you-buy tool — a verdict layer and a one-screen UI
built new for this track (verdict layer, check CLI, one-screen UI and
server are new code from 7 Dec; the scoring engine is forked from our
own track-1 project and credited in the README).

Data provided by CoinGecko API and Solana mainnet RPC. A research aid,
not investment advice.

## How it meets the five criteria
1. **Usefulness** — a real problem for a specific user: anyone about to
   swap into a Solana token they have not checked. The demo flow is
   the use case (paste → verdict → decide), and the risky example comes
   from today's actual trending pools, not a staged token.
2. **CoinGecko data at work** — CoinGecko data drives the product:
   coin profile + market data, 90-day price history, on-chain top
   holders, and trending pools for discovery. Without the API there is
   no score and no verdict.
3. **Execution** — it works end to end: `npm start`, open
   http://localhost:8791, paste an address, get a verdict in seconds;
   `node src/check.js <mint>` does the same from the CLI. The README
   setup was run verbatim on a clean checkout of this repo.
4. **Solana integration** — meaningful on-chain use: mint/freeze
   authority and largest accounts are read directly from Solana
   mainnet via JSON-RPC, and the mint/freeze check is what flags even
   USDC.
5. **Design and demo** — one screen, one input, one verdict; the
   3-minute story is paste a risky mint → AVOID → paste USDC → SAFE.

**Track lens — "Could someone new to crypto use it without help?"**
Yes, by design: no wallet, no jargon (reasons are plain sentences),
no numbers to interpret (one word + a 0–100 score), and the page
explains the bands and says when a check could not run.

## Links
- **Live demo:** https://rongt9161-oss.github.io/coingecko-preswap-check/
  (TO FILL after Pages is enabled — hosted demo with three pre-run
  example verdicts; live checks run from the local server.)
- **GitHub repo:** https://github.com/rongt9161-oss/coingecko-preswap-check
  (TO FILL after the repo is created and pushed.)
- **Demo video (≤3 min):** (TO FILL after YouTube upload — local file:
  `video/preswap-check-demo.mp4`, 114 s, 1280×720; risky mint →
  AVOID → USDC → SAFE → AVA CAUTION. Currently captioned, no narration
  track — narration script in `video/narration-script.md`.)
- **Today's checks (in repo):**
  https://github.com/rongt9161-oss/coingecko-preswap-check/blob/main/reports/2026-12-07/checks/
  (TO FILL after push — 6 memos + 6 verdicts, JSON.)

## Tech
Node.js (standard library only, zero dependencies) · CoinGecko API
(coins, market_chart, onchain trending pools + top holders) · Solana
JSON-RPC (getAccountInfo, getTokenLargestAccounts) · static one-screen
UI + local server.
