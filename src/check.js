'use strict';
/**
 * CLI: one-token pre-swap check.
 *   node src/check.js <solana-mint-or-coingecko-id> [--out <dir>]
 * Prints the plain-language verdict + reasons, and (with --out) saves
 * the full memo + verdict JSON for the run log.
 */
require('./env');
const fs = require('fs');
const path = require('path');
const { runDueDiligence } = require('./dd');
const { verdictFor } = require('./verdict');

async function main() {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith('--'));
  const outIdx = args.indexOf('--out');
  const outDir = outIdx >= 0 ? args[outIdx + 1] : null;
  if (!input) {
    console.error('usage: node src/check.js <solana-mint-or-coingecko-id> [--out <dir>]');
    process.exit(2);
  }
  const memo = await runDueDiligence(input);
  const v = verdictFor(memo);
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    const base = path.join(outDir, `${memo.subject.id}`);
    fs.writeFileSync(`${base}-memo.json`, JSON.stringify(memo, null, 2));
    fs.writeFileSync(`${base}-verdict.json`, JSON.stringify(v, null, 2));
  }
  console.log(`${v.token.name} (${v.token.symbol}) — safety ${v.score}/100 (raw ${v.rawScore}/${v.scoreOutOf}) — ${v.verdict}`);
  console.log(v.line);
  for (const r of v.reasons) console.log(`  • ${r}`);
  if (v.missingSections.length) {
    console.log(`  (could not check this run: ${v.missingSections.join(', ')} — verdict is provisional)`);
  }
  console.log(JSON.stringify(v, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
