'use strict';
/** CLI: node src/cli.js <solana-mint | coingecko-id> — single-token memo (engine reuse). */
require('./env');
const { runDueDiligence } = require('./dd');

(async () => {
  const input = process.argv[2];
  if (!input) { console.error('usage: node src/cli.js <mint|id>'); process.exit(2); }
  const memo = await runDueDiligence(input);
  console.log(memo.markdown);
})().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
