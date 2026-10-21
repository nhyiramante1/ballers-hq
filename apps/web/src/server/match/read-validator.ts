import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { getDb, type Db } from '@campus-ball/db';
import { controllerLineupClosesAt, FULL_TIME_UNDO_MS, LINEUP_GRACE_MS } from '@campus-ball/shared/match-rules';
import { CHECKIN_OPENS_MINUTES_BEFORE } from '@campus-ball/shared';
import { NOT_PLAYED_UNDO_MS } from '@campus-ball/shared/history-visibility';
import { RESULT_WINDOW_MS } from './result';
import { apiResponse, requireUserId } from '../http';

const localKey = randomBytes(32).toString('hex');
export const MAX_VALIDATOR_MS = 5 * 60_000;
const headers = {
  'Cache-Control': 'private, no-cache, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
  Vary: 'Cookie, Authorization, X-Client-Build, X-Client-Platform, X-Client-Capabilities, X-App-Bundle-Sequence',
};

function queryRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result;
  if (result && typeof result === 'object' && 'rows' in result && Array.isArray(result.rows)) return result.rows;
  throw new Error('Invalid match validator query result');
}

export async function matchReadGeneration(db: Db): Promise<string> {
  const result = await db.execute(sql`select pg_current_snapshot()::text as generation`);
  const generation = queryRows(result)[0]?.generation;
  if (typeof generation !== 'string' || !/^\d+:\d+:(?:\d+(?:,\d+)*)?$/.test(generation)) throw new Error('Invalid match read generation');
  return generation;
}

function context(request: Request, userId: string) {
  const capabilities = [...request.headers.entries()].filter(([name]) => name.startsWith('x-client-') || name.startsWith('x-app-')).sort();
  return Buffer.from(JSON.stringify(['match-read-v1', process.env.VERCEL_GIT_COMMIT_SHA ?? 'local',
      process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_URL ?? 'local',
      request.url, userId, capabilities]));
}

function validatorKey() {
  return createHash('sha256').update('match-read-v1:').update(process.env.BETTER_AUTH_SECRET || localKey).digest();
}

export function matchReadTag(request: Request, userId: string, generation: string, expires: number) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', validatorKey(), nonce);
  cipher.setAAD(context(request, userId));
  const digest = createHash('sha256').update(generation).digest('base64url');
  const encrypted = Buffer.concat([cipher.update(JSON.stringify([digest, expires])), cipher.final()]);
  return `W/"mr1.${Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64url')}"`;
}

export function matchingReadTag(request: Request, userId: string, generation: string, now = Date.now()) {
  return (request.headers.get('If-None-Match') ?? '').split(',').find(value => {
    const parsed = /^(?:W\/)?"mr1\.([\w-]+)"$/.exec(value.trim());
    if (!parsed || parsed[1]!.length > 512) return false;
    try {
      const token = Buffer.from(parsed[1]!, 'base64url');
      const cipher = createDecipheriv('aes-256-gcm', validatorKey(), token.subarray(0, 12));
      cipher.setAuthTag(token.subarray(12, 28)); cipher.setAAD(context(request, userId));
      const decoded: unknown = JSON.parse(Buffer.concat([cipher.update(token.subarray(28)), cipher.final()]).toString());
      if (!Array.isArray(decoded)) return false;
      const [storedGeneration, expires] = decoded;
      return storedGeneration === createHash('sha256').update(generation).digest('base64url') &&
        Number.isSafeInteger(expires) && expires > now && expires <= now + MAX_VALIDATOR_MS;
    } catch {
      return false;
    }
  })?.trim();
}

export function clockExpiry(payload: unknown, metadata: unknown, now: number) {
  let expires = now + MAX_VALIDATOR_MS;
  const offsets = new Set([-CHECKIN_OPENS_MINUTES_BEFORE * 60_000, 0, FULL_TIME_UNDO_MS,
    LINEUP_GRACE_MS, RESULT_WINDOW_MS, NOT_PLAYED_UNDO_MS]);
  function visit(value: unknown) {
    if (value instanceof Date || (typeof value === 'string' && /^\d{4}-\d\d-\d\d[T ]\d\d:/.test(value))) {
      const at = new Date(value).getTime();
      for (const offset of offsets) {
        for (const edge of [at + offset, at + offset + 1]) if (edge > now) expires = Math.min(expires, edge);
      }
    } else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') {
      const row = value as Record<string, unknown>;
      const kickoff = row.kickoffAt ?? row.kickoff_at;
      const duration = row.durationMin ?? row.duration_min;
      if (typeof kickoff === 'string' && typeof duration === 'number') {
        const ended = row.endedAt ?? row.ended_at;
        const end = ended ? new Date(String(ended)) : new Date(Date.parse(kickoff) + duration * 60_000);
        visit(end);
        visit(controllerLineupClosesAt({ kickoffAt: new Date(kickoff), durationMin: duration,
          endedAt: ended ? end : null, status: String(row.status),
          ratingsRevealAt: row.ratings_reveal_at ? new Date(String(row.ratings_reveal_at)) : null }));
      }
      Object.values(row).forEach(visit);
    }
  }
  visit(payload);
  visit(metadata);
  return expires;
}

export async function matchClockMetadata(db: Db, payload: unknown, now: Date) {
  const rows = Array.isArray(payload) ? payload : [payload];
  const ids = rows.flatMap(row => row && typeof row === 'object' && 'id' in row && typeof row.id === 'string' ? [row.id] : []);
  if (!ids.length) return null;
  const list = sql.join(ids.map(id => sql`${id}::uuid`), sql`, `);
  const result = await db.execute(sql`
    with selected as (select * from matches where id in (${list})),
    related_squads as (select squad_id as id from selected union select away_squad_id from selected),
    participants as (
      select user_id from match_players where match_id in (select id from selected)
      union select claimed_by from match_roles where match_id in (select id from selected)
      union select host_id from selected
    )
    select (select jsonb_agg(to_jsonb(selected)) from selected) as clocks,
      (select min(coalesce(history_match.ended_at, history_match.kickoff_at + history_match.duration_min * interval '1 minute'))
       from match_players history_player join matches history_match on history_match.id = history_player.match_id
       where history_player.user_id in (select user_id from participants) and history_player.attendance <> 'unknown'
         and history_match.cancelled_at is null
         and coalesce(history_match.ended_at, history_match.kickoff_at + history_match.duration_min * interval '1 minute') > ${now.toISOString()}::timestamptz
      ) as history_end,
      (select min(boundary.at) from matches squad_match cross join lateral (values
         (squad_match.result_challenge_closes_at),
         (coalesce(squad_match.ended_at, squad_match.kickoff_at + squad_match.duration_min * interval '1 minute') + ${RESULT_WINDOW_MS} * interval '1 millisecond')
       ) boundary(at)
       where (squad_match.squad_id in (select id from related_squads) or squad_match.away_squad_id in (select id from related_squads))
         and boundary.at > ${now.toISOString()}::timestamptz
      ) as squad_result_boundary`);
  return queryRows(result)[0];
}

export async function matchReadResponse(request: Request, build: (userId: string) => Promise<unknown>, database?: Db) {
  let response: Response | undefined;
  const failure = await apiResponse(async () => {
    const userId = await requireUserId(request);
    const now = Date.now();
    let db: Db | undefined;
    let generation: string | undefined;
    try {
      db = database ?? getDb();
      generation = await matchReadGeneration(db);
    } catch {
      generation = undefined;
    }
    const matching = generation ? matchingReadTag(request, userId, generation) : undefined;
    if (matching) {
      response = new Response(null, { status: 304, headers: { ...headers, ETag: matching } });
      return null;
    }
    const payload = await build(userId);
    let tag: string | undefined;
    if (generation && db) {
      try {
        const metadata = await matchClockMetadata(db, payload, new Date(now));
        tag = matchReadTag(request, userId, generation, clockExpiry(payload, metadata, now));
      } catch {
        tag = undefined;
      }
    }
    response = new Response(request.headers.get('If-None-Match')?.trim() === '*' ? null : JSON.stringify(payload), {
      status: request.headers.get('If-None-Match')?.trim() === '*' ? 304 : 200,
      headers: { ...headers, 'Content-Type': 'application/json', ...(tag ? { ETag: tag } : {}) },
    });
    return null;
  });
  if (response) return response;
  for (const [name, value] of Object.entries(headers)) failure.headers.set(name, value);
  failure.headers.set('Cache-Control', 'private, no-store');
  return failure;
}
