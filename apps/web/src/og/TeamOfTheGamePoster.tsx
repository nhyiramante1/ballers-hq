import { floodlit } from '@campus-ball/shared/theme';
import { formatRating100 } from '@campus-ball/shared/rating';
import type { GameTeamCard } from '@/server/match/team-of-the-game-card';
import type { PodiumShirtSources } from './PodiumPoster';

export function gameTeamPosterSize(half: boolean) {
  const pitchWidth = 984;
  // Same aspect ratios as the in-app TeamOfTheGame flat pitch, not a squashed full pitch.
  const pitchHeight = Math.round(pitchWidth / (half ? 1.15 : 0.7));
  return { width: 1080, height: pitchHeight + 290, pitchWidth, pitchHeight };
}

/** FlatPitchSurface's markings at 3x phone scale, with the same lower-half crop. */
function FlatPosterPitch({ half, turfSource }: { half: boolean; turfSource: string }) {
  const { pitchWidth: width, pitchHeight: height } = gameTeamPosterSize(half);
  const fullHeight = half ? height * 2 : height;
  const inset = 24, line = 'rgba(245,247,239,0.64)';
  return <div style={{ display: 'flex', position: 'absolute', inset: 0 }}>
    <img src={turfSource} alt="" width={width} height={fullHeight}
      style={{ position: 'absolute', left: 0, top: half ? -height : 0, objectFit: 'cover' }} />
    <svg width={width} height={height} viewBox={`0 ${half ? height : 0} ${width} ${height}`} style={{ position: 'absolute', left: 0, top: 0 }}>
      <rect x={inset} y={inset} width={width - inset * 2} height={fullHeight - inset * 2} fill="none" stroke={line} strokeWidth="4.5" />
      <line x1={inset} y1={fullHeight / 2} x2={width - inset} y2={fullHeight / 2} stroke={line} strokeWidth="4.5" />
      <circle cx={width / 2} cy={fullHeight / 2} r="114" fill="none" stroke={line} strokeWidth="4.5" />
      <circle cx={width / 2} cy={fullHeight / 2} r="7.5" fill={line} />
      {[false, true].map(bottom => <g key={String(bottom)}>
        <path d={`M ${width * .19} ${bottom ? fullHeight - inset : inset} v ${bottom ? -fullHeight * .17 : fullHeight * .17} h ${width * .62} v ${bottom ? fullHeight * .17 : -fullHeight * .17}`} fill="none" stroke={line} strokeWidth="4.5" />
        <path d={`M ${width * .34} ${bottom ? fullHeight - inset : inset} v ${bottom ? -fullHeight * .07 : fullHeight * .07} h ${width * .32} v ${bottom ? fullHeight * .07 : -fullHeight * .07}`} fill="none" stroke={line} strokeWidth="4.5" />
        <circle cx={width / 2} cy={bottom ? fullHeight * .88 : fullHeight * .12} r="7.5" fill={line} />
      </g>)}
    </svg>
  </div>;
}

/** Anonymous public snapshot. There is deliberately no viewer star. */
export function TeamOfTheGamePoster({ card, theme, shirtSources, turfSource }: { card: GameTeamCard; theme: 'light' | 'dark'; shirtSources: PodiumShirtSources; turfSource: string }) {
  const colours = floodlit[theme];
  const date = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: card.timezone }).format(new Date(card.kickoffAt));
  const { width, height, pitchWidth, pitchHeight } = gameTeamPosterSize(card.half);
  return <div style={{ display: 'flex', flexDirection: 'column', width, height, padding: 48, gap: 16,
    backgroundColor: colours.panel, color: colours.foreground, fontFamily: 'Inter', fontWeight: 700 }}>
    <div style={{ display: 'flex', fontSize: 46 }}>Team of the Game</div>
    <div style={{ display: 'flex', fontSize: 28 }}>{card.squad.slice(0, 55)}</div>
    <div style={{ display: 'flex', fontSize: 20, color: colours.foregroundMuted }}>{`${date} · ${card.venue}`.slice(0, 90)}</div>
    <div style={{ display: 'flex', position: 'relative', width: pitchWidth, height: pitchHeight, backgroundColor: '#174a2b', borderRadius: 20, overflow: 'hidden' }}>
      <FlatPosterPitch half={card.half} turfSource={turfSource} />
      {card.players.map(player => <div key={player.id} style={{ display: 'flex', flexDirection: 'column', position: 'absolute',
        left: player.xPercent / 100 * 984 - 130, top: player.yPercent / 100 * pitchHeight - 72, width: 260, alignItems: 'center', gap: 4 }}>
        <div style={{ display: 'flex', position: 'relative', width: 114, height: 99, alignItems: 'center', justifyContent: 'center' }}>
          <img src={shirtSources[player.colour]} width={114} height={99} alt="" style={{ position: 'absolute', left: 0, top: 0 }} />
          {player.number !== null && <div style={{ display: 'flex', marginTop: 6, color: player.colour === 'white' || player.colour === 'yellow' ? '#12331e' : '#ffffff', fontSize: 39 }}>{player.number}</div>}
        </div>
        <div data-testid={`game-team-label-${player.id}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
          maxWidth: 260, padding: '4px 8px', borderRadius: 6, backgroundColor: '#123b24', color: '#ffffff' }}>
          <div style={{ display: 'flex', fontSize: 22 }}>{player.name.slice(0, 21)}</div>
          <div style={{ display: 'flex', fontSize: 20 }}>{player.position.toUpperCase()}{player.score === null ? '' : ` · ${formatRating100(player.score, 'ten')}`}</div>
        </div>
      </div>)}
    </div>
  </div>;
}
