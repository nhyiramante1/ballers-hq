import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import sharp from 'sharp';
import { gameTeamPoints, teamOfTheGame } from '@campus-ball/shared/team-of-the-game';
import type { Position } from '@campus-ball/shared';
import type { GameTeamCard } from '@/server/match/team-of-the-game-card';
import { TeamOfTheGamePoster, gameTeamPosterSize } from './TeamOfTheGamePoster';
import { loadGameTeamTurfSource } from './team-of-the-game-assets.server';
import { renderGameTeamImage } from '@/server/match/team-of-the-game-image';
import nextConfig from '../../next.config';

function fixture(count: number): GameTeamCard {
  const roles: Position[] = count === 11 ? ['gk', 'def', 'def', 'def', 'mid', 'mid', 'mid', 'mid', 'fwd', 'fwd', 'fwd']
    : count === 7 ? ['gk', 'def', 'def', 'mid', 'mid', 'mid', 'fwd'] : ['gk', 'def', 'mid', 'mid', 'fwd'];
  const names = ['Marcus Hale', 'Theo Brandt', 'Miles Ferreira', 'Jaden MacCarthy', 'Noah Williams', 'Liam Johnson', 'Elijah Brown', 'Oliver Jones', 'James Garcia', 'Lucas Miller', 'Mason Davis'];
  // Double the ranked roster so the unchanged selection rule picks exactly count.
  const players = Array.from({ length: count * 2 }, (_, i) => ({ id: `player-${i}`, userId: `user-${i}`, displayName: names[i % names.length]!,
    lineupSlot: { position: roles[i % roles.length]!, ordinal: i + 1 }, preferredPositions: [], jerseyNo: i + 1, team: i % 2 ? 'b' as const : 'a' as const }));
  const team = teamOfTheGame({ status: 'settled', ratingsRevealedAt: '2026-10-19T20:00:00.000Z', players,
    dayRanking: players.map((p, i) => ({ matchPlayerId: p.id, displayName: p.displayName, userId: p.userId, rank: i + 1, score: i === 1 ? null : (86 - i) / 10, hidden: i === 1, isViewer: false })) })!;
  return { version: 'fixture', matchId: 'synthetic-turf-proof', squad: 'Jama Black Stars', kickoffAt: '2026-10-19T17:00:00.000Z', timezone: 'America/New_York', venue: 'Phi Chi', half: count <= 5,
    players: gameTeamPoints(team).map(p => ({ id: p.player.id, name: p.player.displayName, number: p.player.jerseyNo, colour: p.player.team === 'a' ? 'green' : 'white',
      position: p.position, score: p.score, xPercent: p.xPercent, yPercent: p.yPercent })) };
}

it('measures real cache-miss renders and optionally captures share posters', async () => {
  const samples: { count: number; theme: string; wallMs: number; cpuMs: number; bytes: number }[] = [];
  for (const count of [2, 5, 7, 11]) for (const theme of ['light', 'dark'] as const) {
    const card = fixture(count);
    const start = performance.now(), cpu = process.cpuUsage();
    const { width, height } = gameTeamPosterSize(card.half);
    const bytes = await renderGameTeamImage(card, theme);
    const used = process.cpuUsage(cpu);
    samples.push({ count, theme, wallMs: performance.now() - start, cpuMs: (used.user + used.system) / 1000, bytes: bytes.length });
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(await sharp(bytes).metadata()).toMatchObject({ width, height });
    // The cached base64 value must fit Next's 2 MiB Data Cache entry limit.
    expect(Buffer.byteLength(JSON.stringify(bytes.toString('base64')))).toBeLessThan(2 * 1024 * 1024);
    if (process.env.TURF_PROOF_DIR) {
      await mkdir(process.env.TURF_PROOF_DIR, { recursive: true });
      await writeFile(`${process.env.TURF_PROOF_DIR}/${count}-${theme}.png`, bytes);
    }
  }
  if (process.env.TURF_PROOF_DIR) await writeFile(`${process.env.TURF_PROOF_DIR}/render-time.json`, `${JSON.stringify(samples, null, 2)}\n`);
}, 60000);

it.each(['light', 'dark'] as const)('uses the exact native turf at original dimensions and traces it (%s)', async theme => {
  const native = readFileSync(`apps/mobile/assets/images/pitch-turf-${theme}.webp`);
  const bundled = readFileSync(`apps/web/assets/result-card/pitch-turf-${theme}.webp`);
  expect(bundled.equals(native)).toBe(true);
  const pending = loadGameTeamTurfSource(theme);
  expect(loadGameTeamTurfSource(theme)).toBe(pending);
  const decoded = Buffer.from((await pending).split(',')[1]!, 'base64');
  expect(await sharp(decoded).metadata()).toMatchObject({ width: 620, height: 957 });
  expect((await sharp(decoded).raw().toBuffer()).equals(await sharp(native).raw().toBuffer())).toBe(true);
  expect(nextConfig.outputFileTracingIncludes!['/api/og/match/*/team-of-the-game']).toContain('./assets/result-card/pitch-turf-*.webp');
});

it.each([2, 5, 7, 11])('keeps every label readable and all markers in bounds for %i players', async count => {
  const card = fixture(count), { pitchWidth, pitchHeight } = gameTeamPosterSize(card.half);
  const boxes = card.players.map(player => ({ x: player.xPercent / 100 * pitchWidth - 130, y: player.yPercent / 100 * pitchHeight - 72, w: 260, h: 190 }));
  for (const a of boxes) {
    expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0);
    expect(a.x + a.w).toBeLessThanOrEqual(pitchWidth); expect(a.y + a.h).toBeLessThanOrEqual(pitchHeight);
    for (const b of boxes) if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  }
  for (const theme of ['light', 'dark'] as const) {
    const turfSource = await loadGameTeamTurfSource(theme);
    const html = renderToStaticMarkup(<TeamOfTheGamePoster card={card} theme={theme} shirtSources={{}} turfSource={turfSource} />);
    expect(html).toContain(turfSource);
    expect(html).toContain(`viewBox="0 ${card.half ? pitchHeight : 0} ${pitchWidth} ${pitchHeight}"`);
    expect(html).not.toContain('★'); expect(html).not.toContain('DEF · 85');
    expect(html.match(/data-testid="game-team-label-/g)).toHaveLength(count);
    expect(html.match(/background-color:#123b24/g)).toHaveLength(count);
  }
});
