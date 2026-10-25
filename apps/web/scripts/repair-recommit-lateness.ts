import { getDb } from '@campus-ball/db';
import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { repairRecommitLateness } from '../src/server/rating/recommit-repair';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Owner-run only. Loads apps/web/.env.local. SELECT-only dry run:\npnpm exec tsx --tsconfig apps/web/tsconfig.json apps/web/scripts/repair-recommit-lateness.ts\nReview every old/new commitment and penalty, then add --apply --expect <fingerprint>. No production execution is authorized by this script.');
  process.exit(0);
}
let expectedFingerprint: string | undefined;
for (let index = 0; index < args.length; index++) {
  if (args[index] === '--expect' && args[index + 1] && !args[index + 1]?.startsWith('--')) expectedFingerprint = args[++index];
  else if (args[index] !== '--apply') throw new Error('Supported flags: --help, --apply, --expect FINGERPRINT');
}
if (args.includes('--apply') && !/^[a-f0-9]{64}$/.test(expectedFingerprint ?? '')) throw new Error('--apply requires a reviewed --expect fingerprint');
loadEnv({ path: fileURLToPath(new URL('../.env.local', import.meta.url)), quiet: true });
repairRecommitLateness(getDb(), { apply: args.includes('--apply'), expectedFingerprint })
  .then(report => { console.log(JSON.stringify(report, null, 2)); process.exit(0); })
  .catch(error => { console.error(error); process.exit(1); });
