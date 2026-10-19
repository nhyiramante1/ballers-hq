import { getDb } from '@campus-ball/db';
import { adoptOpenEndedMatches } from '../src/server/match/open-ended-rollout';
import { qstashClientFromEnv } from '../src/server/qstash/client';

const apply = process.argv.includes('--apply');
if (process.argv.includes('--help')) {
  console.log('Preview: pnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/adopt-open-ended-matches.ts\nApply after deployment approval: add --apply. Requires DATABASE_URL; apply also requires QStash configuration. Run one instance at a time.');
  process.exit(0);
}
adoptOpenEndedMatches(getDb(), apply ? qstashClientFromEnv() : null, apply)
  .then(result => { console.log(JSON.stringify({ apply, matches: result }, null, 2)); process.exit(0); })
  .catch(error => { console.error(error); process.exit(1); });
