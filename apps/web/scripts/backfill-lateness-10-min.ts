import { getDb } from '@campus-ball/db';
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { backfillOwnerLateness, OWNER_LATENESS_MATCH_ID } from '../src/server/rating/lateness-owner-backfill';

const flags = process.argv.slice(2);
let matchId: string | undefined;
for (let index = 0; index < flags.length; index++) {
  if (flags[index] === '--match' && flags[index + 1] && !flags[index + 1]!.startsWith('--')) matchId = flags[++index];
  else if (!['--apply', '--help'].includes(flags[index]!)) throw new Error('Supported flags: --help, --match ID, --apply');
}
if (flags.includes('--help')) {
  console.log(`Owner only. Loads apps/web/.env.local. Dry run (SELECTs only):
pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/backfill-lateness-10-min.ts --match ${OWNER_LATENESS_MATCH_ID}
Review the per-player old/new deductions, day scores and engine-scale overall ratings. Add --apply to commit through the normal correction path. Only this match is allowed. Run after server deployment; safe to retry.`);
  process.exit(0);
}
if (matchId !== OWNER_LATENESS_MATCH_ID) throw new Error('--match must be ' + OWNER_LATENESS_MATCH_ID);
loadEnv({ path: fileURLToPath(new URL('../.env.local', import.meta.url)), quiet: true });
backfillOwnerLateness(getDb(), { matchId, apply: flags.includes('--apply') })
  .then(report => { console.log(JSON.stringify(report, null, 2)); process.exit(0); })
  .catch(error => { console.error(error); process.exit(1); });
