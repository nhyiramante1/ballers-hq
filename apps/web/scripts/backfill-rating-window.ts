import { getDb } from '@campus-ball/db';
import { backfillRatingWindow } from '../src/server/rating/window-backfill';
import { qstashClientFromEnv } from '../src/server/qstash/client';
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { ratingBackfillDestination, validateRatingBackfillBase } from '../src/server/rating/backfill-destination';

const flags = process.argv.slice(2);
let baseUrl: string | undefined;
for (let index = 0; index < flags.length; index++) {
  if (flags[index] === '--base-url' && flags[index + 1] && !flags[index + 1]!.startsWith('--')) baseUrl = flags[++index];
  else if (!['--apply', '--help'].includes(flags[index]!)) throw new Error('Supported flags: --help, --apply, --base-url URL');
}
if (flags.includes('--help')) {
  console.log('Dry run: pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/backfill-rating-window.ts --base-url https://ball.nhyiramante.com\nLoads apps/web/.env.local. Owner only, after main push and server deployment: add --apply. Requires DATABASE_URL, QStash, and an explicit public HTTPS callback base (--base-url or QSTASH_CALLBACK_BASE_URL). Overdue reveals run in production, not on this laptop. Run one instance at a time. Interrupted runs can be retried.');
  process.exit(0);
}
const apply = flags.includes('--apply');
loadEnv({ path: fileURLToPath(new URL('../.env.local', import.meta.url)), quiet: true });
if (baseUrl) process.env.QSTASH_CALLBACK_BASE_URL = validateRatingBackfillBase(baseUrl);
const destination = ratingBackfillDestination(apply);
console.log(JSON.stringify({ destination, apply }, null, 2));
const db = getDb();
backfillRatingWindow(db, null)
  .then(async matches => {
    console.log(JSON.stringify({ apply: false, matches }, null, 2));
    if (apply) console.log(JSON.stringify({ apply: true,
      matches: await backfillRatingWindow(db, qstashClientFromEnv(), true) }, null, 2));
    process.exit(0);
  })
  .catch(error => { console.error(error); process.exit(1); });
