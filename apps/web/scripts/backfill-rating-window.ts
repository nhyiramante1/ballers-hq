import { getDb } from '@campus-ball/db';
import { backfillRatingWindow } from '../src/server/rating/window-backfill';
import { qstashClientFromEnv } from '../src/server/qstash/client';

const flags = process.argv.slice(2);
if (flags.some(flag => !['--apply', '--help'].includes(flag))) throw new Error('Supported flags: --help, --apply');
if (flags.includes('--help')) {
  console.log('Dry run: pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/backfill-rating-window.ts\nOwner only, after main push and server deployment: add --apply. Requires DATABASE_URL; future deadlines require QStash. Run one instance at a time. Interrupted runs can be retried.');
  process.exit(0);
}
const apply = flags.includes('--apply');
const db = getDb();
backfillRatingWindow(db, null)
  .then(async matches => {
    console.log(JSON.stringify({ apply: false, matches }, null, 2));
    if (apply) console.log(JSON.stringify({ apply: true,
      matches: await backfillRatingWindow(db, qstashClientFromEnv(), true) }, null, 2));
    process.exit(0);
  })
  .catch(error => { console.error(error); process.exit(1); });
