import { floodlit } from '@campus-ball/shared/theme';
import { formatRating100 } from '@campus-ball/shared/rating';
import type { GameTeamCard, GameTeamPosterPlayer } from '@/server/match/team-of-the-game-card';
import type { PodiumShirtSources } from './PodiumPoster';
import type { FormDirection } from '@campus-ball/shared/day-ranking';
import { GAME_TEAM_PHONE, GAME_TEAM_NUMBER_INK, compactPosterName, gameTeamPosterSize } from './team-of-the-game-layout';
export { gameTeamPosterSize } from './team-of-the-game-layout';

/** Filled directional shapes, not font glyphs that could trigger a fallback font request. */
function FormTriangle({ direction, width, height }: { direction: Exclude<FormDirection, null>; width: number; height: number }) {
  return <svg width={width} height={height} viewBox="0 0 10 11" aria-label={direction === 'up' ? 'Above overall rating' : 'Below overall rating'}>
    <polygon points={direction === 'up' ? '5,1.5 9.5,9 0.5,9' : '0.5,2 9.5,2 5,9.5'} fill={GAME_TEAM_PHONE.form[direction]} />
  </svg>;
}

/** The native FlatPitchSurface turf and full markings, at the app's full-pitch proportions. */
function FlatPosterPitch({ turfSource }: { turfSource: string }) {
  const { pitchWidth: width, pitchHeight: height, scale } = gameTeamPosterSize();
  const fullHeight = height;
  const inset = 8 * scale, line = 'rgba(245,247,239,0.64)', stroke = 1.5 * scale;
  return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', left: 0, top: 0 }}>
    <defs><clipPath id="turf-card"><rect x="0" y="0" width={width} height={height} rx={GAME_TEAM_PHONE.pitchRadius * scale} /></clipPath></defs>
    <g clipPath="url(#turf-card)">
      <image href={turfSource} x="0" y="0" width={width} height={fullHeight} preserveAspectRatio="xMidYMid slice" />
      <rect x={inset} y={inset} width={width - inset * 2} height={fullHeight - inset * 2} fill="none" stroke={line} strokeWidth={stroke} />
      <line x1={inset} y1={fullHeight / 2} x2={width - inset} y2={fullHeight / 2} stroke={line} strokeWidth={stroke} />
      <circle cx={width / 2} cy={fullHeight / 2} r={38 * scale} fill="none" stroke={line} strokeWidth={stroke} />
      <circle cx={width / 2} cy={fullHeight / 2} r={2.5 * scale} fill={line} />
      {[false, true].map(bottom => <g key={String(bottom)}>
        <path d={`M ${width * .19} ${bottom ? fullHeight - inset : inset} v ${bottom ? -fullHeight * .17 : fullHeight * .17} h ${width * .62} v ${bottom ? fullHeight * .17 : -fullHeight * .17}`} fill="none" stroke={line} strokeWidth={stroke} />
        <path d={`M ${width * .34} ${bottom ? fullHeight - inset : inset} v ${bottom ? -fullHeight * .07 : fullHeight * .07} h ${width * .32} v ${bottom ? fullHeight * .07 : -fullHeight * .07}`} fill="none" stroke={line} strokeWidth={stroke} />
        <circle cx={width / 2} cy={bottom ? fullHeight * .88 : fullHeight * .12} r={2.5 * scale} fill={line} />
      </g>)}
    </g>
  </svg>;
}

function PosterMarker({ player, scale, shirtSource }: { player: GameTeamPosterPlayer; scale: number; shirtSource: string | undefined }) {
  const spec = GAME_TEAM_PHONE, f = spec.markerFactor * scale, px = (n: number) => n * f;
  const artWidth = spec.shirt.height * spec.shirt.artWidth / spec.shirt.artHeight;
  return <div style={{ display: 'flex', position: 'relative', width: px(spec.marker.width), height: px(spec.marker.height) }}>
    <div style={{ display: 'flex', position: 'absolute', left: px(spec.shirt.left), top: px(spec.shirt.top), width: px(spec.shirt.width), height: px(spec.shirt.height) }}>
      <img src={shirtSource} alt="" width={px(artWidth)} height={px(spec.shirt.height)}
        style={{ position: 'absolute', left: px((spec.shirt.width - artWidth) / 2), top: 0 }} />
      {player.number !== null && <div style={{ display: 'flex', position: 'absolute', left: 0, top: px(spec.number.top), width: px(spec.shirt.width), height: px(spec.number.line),
        justifyContent: 'center', alignItems: 'center', color: GAME_TEAM_NUMBER_INK[player.colour], fontWeight: 800, fontSize: px(spec.number.font), lineHeight: 1 }}>{player.number}</div>}
    </div>
    <div data-testid={`game-team-position-${player.id}`} style={{ display: 'flex', position: 'absolute', left: px(spec.position.left), top: px(spec.position.top),
      width: px(spec.position.width), height: px(spec.position.line), alignItems: 'center', color: 'rgba(255,255,255,0.58)', fontWeight: 800,
      fontSize: px(player.hasPreferredPosition === false ? spec.position.fallbackFont : spec.position.font), lineHeight: 1 }}>{player.position.toUpperCase()}</div>
    {player.score !== null && <div data-testid={`game-team-score-${player.id}`} style={{ display: 'flex', position: 'absolute', right: px(spec.score.right), top: px(spec.score.top),
      width: px(spec.score.width), height: px(spec.score.line), justifyContent: 'flex-end', alignItems: 'center', color: '#ffffff', fontWeight: 900,
      fontSize: px(spec.score.font), lineHeight: 1, textShadow: `0px 0px ${px(spec.score.shadow)}px #07180d` }}>{formatRating100(player.score, 'ten')}</div>}
    {player.score !== null && player.formDirection && <div data-testid={`game-team-form-${player.id}`} data-direction={player.formDirection}
      style={{ display: 'flex', position: 'absolute', right: px(spec.form.right), top: px(spec.form.top) }}>
      <FormTriangle direction={player.formDirection} width={px(spec.form.width)} height={px(spec.form.line)} />
    </div>}
    <div data-testid={`game-team-name-${player.id}`} style={{ display: 'flex', position: 'absolute', left: px(spec.name.left), top: px(spec.name.top),
      width: px(spec.name.width), height: px(spec.name.line), justifyContent: 'center', alignItems: 'center', color: '#ffffff', fontWeight: 800,
      fontSize: px(spec.name.font), lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: `0px 0px ${px(spec.name.shadow)}px #07180d` }}>{compactPosterName(player.name)}</div>
  </div>;
}

/** Anonymous export of the native flat TeamOfTheGame design, never a viewer star. */
export function TeamOfTheGamePoster({ card, theme, shirtSources, turfSource }: { card: GameTeamCard; theme: 'light' | 'dark'; shirtSources: PodiumShirtSources; turfSource: string }) {
  const colours = floodlit[theme], spec = GAME_TEAM_PHONE;
  const date = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: card.timezone }).format(new Date(card.kickoffAt));
  const { width, height, pitchWidth, pitchHeight, scale } = gameTeamPosterSize(), f = spec.markerFactor * scale;
  return <div style={{ display: 'flex', flexDirection: 'column', width, height, padding: spec.outerPadding * scale,
    backgroundColor: colours.background, color: colours.foreground, fontFamily: 'Inter', fontWeight: 500 }}>
    <div style={{ display: 'flex', flexDirection: 'column', padding: spec.cardPadding * scale, gap: spec.gap * scale,
      border: `${spec.border * scale}px solid ${colours.border}`, borderRadius: spec.cardRadius * scale, backgroundColor: colours.panel }}>
      <div style={{ display: 'flex', fontSize: spec.title * scale, lineHeight: spec.titleLine / spec.title, height: spec.titleLine * scale, fontWeight: 800 }}>Team of the Game</div>
      <div style={{ display: 'flex', fontSize: spec.small * scale, lineHeight: spec.smallLine / spec.small, height: spec.smallLine * scale, color: colours.foregroundMuted,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{card.squad.slice(0, 55)}</div>
      <div style={{ display: 'flex', fontSize: spec.small * scale, lineHeight: spec.smallLine / spec.small, height: spec.smallLine * scale, color: colours.foregroundMuted,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`${date} · ${card.venue}`.slice(0, 90)}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 * scale, fontSize: spec.small * scale, height: spec.smallLine * scale, color: colours.foregroundMuted }}>
        <span>Day scores vs overall:</span><FormTriangle direction="up" width={10 * scale} height={11 * scale} /><span>Above</span>
        <FormTriangle direction="down" width={10 * scale} height={11 * scale} /><span>Below</span>
      </div>
      <div style={{ display: 'flex', position: 'relative', width: pitchWidth, height: pitchHeight, borderRadius: spec.pitchRadius * scale, overflow: 'hidden' }}>
        {FlatPosterPitch({ turfSource })}
        {card.players.map(player => <div key={player.id} data-testid={`game-team-marker-${player.id}`} style={{ display: 'flex', position: 'absolute',
          left: player.xPercent / 100 * pitchWidth - spec.marker.width * f / 2,
          top: player.yPercent / 100 * pitchHeight - spec.marker.height * f / 2 }}>
          <PosterMarker player={player} scale={scale} shirtSource={shirtSources[player.colour]} />
        </div>)}
      </div>
    </div>
  </div>;
}
