import { mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import sharp from 'sharp';
import { floodlit } from '@campus-ball/shared/theme';
import { gameTeamPoints, teamOfTheGame } from '@campus-ball/shared/team-of-the-game';
import type { Position } from '@campus-ball/shared';
import type { GameTeamCard } from '@/server/match/team-of-the-game-card';
import { TeamOfTheGamePoster, gameTeamPosterSize } from './TeamOfTheGamePoster';
import { GAME_TEAM_PHONE } from './team-of-the-game-layout';
import { loadGameTeamTurfSource, loadGameTeamFonts } from './team-of-the-game-assets.server';
import { renderGameTeamImage } from '@/server/match/team-of-the-game-image';
import nextConfig from '../../next.config';

function fixture(count: number): GameTeamCard {
  const roles: Position[] = count === 11 ? ['gk', 'def', 'def', 'def', 'mid', 'mid', 'mid', 'mid', 'fwd', 'fwd', 'fwd']
    : count === 7 ? ['gk', 'def', 'def', 'mid', 'mid', 'mid', 'fwd'] : ['gk', 'def', 'mid', 'mid', 'fwd'];
  const names = ['Marcus Hale', 'Theo Brandt', 'Miles Ferreira', 'Jaden MacCarthy', 'Noah Williams', 'Liam Johnson', 'Elijah Brown', 'Oliver Jones', 'James Garcia', 'Lucas Miller', 'Mason Davis'];
  // Double the ranked roster so the unchanged selection rule picks exactly count.
  const players = Array.from({ length: count * 2 }, (_, i) => ({ id: `player-${i}`, userId: `user-${i}`, displayName: names[i % names.length]!,
    lineupSlot: { position: roles[i % roles.length]!, ordinal: i + 1 }, preferredPositions: ['fwd'] as Position[], jerseyNo: i + 1, team: i % 2 ? 'b' as const : 'a' as const }));
  const team = teamOfTheGame({ status: 'settled', ratingsRevealedAt: '2026-10-19T20:00:00.000Z', players,
    dayRanking: players.map((p, i) => ({ matchPlayerId: p.id, displayName: p.displayName, userId: p.userId, rank: i + 1, score: i === 1 ? null : (86 - i) / 10, hidden: i === 1, isViewer: false })) })!;
  return { version: 'fixture', matchId: 'synthetic-turf-proof', squad: 'Jama Black Stars', kickoffAt: '2026-10-19T17:00:00.000Z', timezone: 'America/New_York', venue: 'Phi Chi',
    players: gameTeamPoints(team).map(p => ({ id: p.player.id, name: p.player.displayName, number: p.player.jerseyNo, colour: p.player.team === 'a' ? 'green' : 'white',
      position: p.position, score: p.score, xPercent: p.xPercent, yPercent: p.yPercent, hasPreferredPosition: true })) };
}

it('measures real cache-miss renders and optionally captures share posters', async () => {
  const samples: { count: number; theme: string; wallMs: number; cpuMs: number; bytes: number }[] = [];
  for (const count of [2, 5, 7, 11]) for (const theme of ['light', 'dark'] as const) {
    const card = fixture(count);
    const start = performance.now(), cpu = process.cpuUsage();
    const { width, height, pitchTop } = gameTeamPosterSize();
    const bytes = await renderGameTeamImage(card, theme);
    const used = process.cpuUsage(cpu);
    samples.push({ count, theme, wallMs: performance.now() - start, cpuMs: (used.user + used.system) / 1000, bytes: bytes.length });
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(await sharp(bytes).metadata()).toMatchObject({ width, height });
    const raw = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const scale = width / GAME_TEAM_PHONE.width;
    const pixel = (x: number, y: number) => [...raw.data.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)];
    const panel = floodlit[theme].panel.slice(1).match(/../g)!.map(channel => parseInt(channel, 16));
    // Real PNG corner pixels must be the panel, not a square turf image leaking through.
    const corner = pixel(Math.ceil(33 * scale), Math.ceil(pitchTop) + 1);
    expect(corner.reduce((sum, channel, i) => sum + Math.abs(channel - panel[i]!), 0)).toBeLessThan(12);
    expect(pixel(width / 2, Math.ceil(pitchTop) + 2)).not.toEqual(panel);
    // The cached base64 value must fit Next's 2 MiB Data Cache entry limit.
    expect(Buffer.byteLength(JSON.stringify(bytes.toString('base64')))).toBeLessThan(2 * 1024 * 1024);
    if (process.env.TURF_PROOF_DIR) {
      await mkdir(process.env.TURF_PROOF_DIR, { recursive: true });
      await writeFile(`${process.env.TURF_PROOF_DIR}/${count}-${theme}.png`, bytes);
      await writeFile(`${process.env.TURF_PROOF_DIR}/${count}-card.json`, `${JSON.stringify(card, null, 2)}\n`);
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

it('bundles and reuses the real metadata, name and score font weights without runtime HTTP', async () => {
  const pending = loadGameTeamFonts(); expect(loadGameTeamFonts()).toBe(pending);
  const fonts = await pending;
  expect(fonts.map(font => font.weight)).toEqual([500, 800, 900]);
  expect(fonts.every(font => font.data.subarray(0, 4).toString() === 'wOFF')).toBe(true);
  expect(nextConfig.outputFileTracingIncludes!['/api/og/match/*/team-of-the-game']).toContain('./assets/result-card/Inter-*.woff');
});

it.each([2, 5, 7, 11])('keeps native-style box-free labels and all markers in bounds for %i players', async count => {
  const card = fixture(count), { pitchWidth, pitchHeight, scale } = gameTeamPosterSize();
  const f = GAME_TEAM_PHONE.markerFactor * scale, w = GAME_TEAM_PHONE.marker.width * f, h = GAME_TEAM_PHONE.marker.height * f;
  const boxes = card.players.map(player => ({ x: player.xPercent / 100 * pitchWidth - w / 2, y: player.yPercent / 100 * pitchHeight - h / 2, w, h }));
  for (const a of boxes) {
    expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0);
    expect(a.x + a.w).toBeLessThanOrEqual(pitchWidth); expect(a.y + a.h).toBeLessThanOrEqual(pitchHeight);
    for (const b of boxes) if (a !== b) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  }
  for (const theme of ['light', 'dark'] as const) {
    const turfSource = await loadGameTeamTurfSource(theme);
    const html = renderToStaticMarkup(<TeamOfTheGamePoster card={card} theme={theme} shirtSources={{}} turfSource={turfSource} />);
    expect(html).toContain(turfSource);
    expect(html).toContain(`viewBox="0 0 ${pitchWidth} ${pitchHeight}"`);
    expect(html.match(/<path d="M /g)).toHaveLength(4); // Both full penalty boxes and goal boxes, even with two players.
    expect(html).not.toContain('★'); expect(html).not.toContain('game-team-score-player-1"');
    expect(html.match(/data-testid="game-team-name-/g)).toHaveLength(count);
    expect(html.match(/data-testid="game-team-position-/g)).toHaveLength(count);
    expect(html).toContain('Marcus H.'); expect(html).not.toContain('background-color:#123b24');
    expect(html).toContain('shadow:0px 0px');
  }
});

it.each(['black', 'blue', 'green', 'red', 'white', 'yellow'] as const)('loads the byte-identical native shirt art (%s)', async colour => {
  const { loadPodiumShirtSources } = await import('./podium-assets.server');
  const native = readFileSync(`apps/mobile/assets/images/jersey/${colour}.webp`);
  expect(readFileSync(`apps/web/assets/result-card/jersey/${colour}.webp`).equals(native)).toBe(true);
  const sources = await loadPodiumShirtSources([colour]);
  const bytes = Buffer.from(sources[colour]!.split(',')[1]!, 'base64');
  expect(await sharp(bytes).metadata()).toMatchObject({ width: 120, height: 131 });
  expect((await sharp(bytes).raw().toBuffer()).equals(await sharp(native).raw().toBuffer())).toBe(true);
});
