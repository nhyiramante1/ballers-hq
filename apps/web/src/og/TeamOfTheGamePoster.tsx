import { floodlit } from '@campus-ball/shared/theme';
import { formatRating100 } from '@campus-ball/shared/rating';
import type { GameTeamCard } from '@/server/match/team-of-the-game-card';
import type { PodiumShirtSources } from './PodiumPoster';

/** Anonymous public snapshot. There is deliberately no viewer star. */
export function TeamOfTheGamePoster({ card, theme, shirtSources }: { card: GameTeamCard; theme: 'light' | 'dark'; shirtSources: PodiumShirtSources }) {
  const colours = floodlit[theme];
  const date = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: card.timezone }).format(new Date(card.kickoffAt));
  const pitchHeight = 790;
  return <div style={{ display: 'flex', flexDirection: 'column', width: 1080, height: 1080, padding: 48, gap: 16,
    backgroundColor: colours.panel, color: colours.foreground, fontFamily: 'Inter', fontWeight: 700 }}>
    <div style={{ display: 'flex', fontSize: 46 }}>Team of the Game</div>
    <div style={{ display: 'flex', fontSize: 28 }}>{card.squad.slice(0, 55)}</div>
    <div style={{ display: 'flex', fontSize: 20, color: colours.foregroundMuted }}>{`${date} · ${card.venue}`.slice(0, 90)}</div>
    <div style={{ display: 'flex', position: 'relative', width: 984, height: pitchHeight, backgroundColor: '#174a2b', borderRadius: 20, overflow: 'hidden' }}>
      <svg width="984" height={pitchHeight} viewBox={`0 0 984 ${pitchHeight}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        <rect x="18" y="18" width="948" height={pitchHeight - 36} fill="none" stroke="#dae6dc" strokeWidth="3" />
        {!card.half && <g><line x1="18" y1={pitchHeight / 2} x2="966" y2={pitchHeight / 2} stroke="#dae6dc" strokeWidth="3" /><circle cx="492" cy={pitchHeight / 2} r="80" fill="none" stroke="#dae6dc" strokeWidth="3" /><rect x="230" y="18" width="524" height="125" fill="none" stroke="#dae6dc" strokeWidth="3" /></g>}
        <rect x="230" y={pitchHeight - 145} width="524" height="127" fill="none" stroke="#dae6dc" strokeWidth="3" />
        <rect x="345" y={pitchHeight - 70} width="294" height="52" fill="none" stroke="#dae6dc" strokeWidth="3" />
      </svg>
      {card.players.map(player => <div key={player.id} style={{ display: 'flex', flexDirection: 'column', position: 'absolute',
        left: player.xPercent / 100 * 984 - 130, top: player.yPercent / 100 * pitchHeight - 72, width: 260, alignItems: 'center', gap: 4 }}>
        <div style={{ display: 'flex', position: 'relative', width: 114, height: 99, alignItems: 'center', justifyContent: 'center' }}>
          <img src={shirtSources[player.colour]} width={114} height={99} alt="" style={{ position: 'absolute', left: 0, top: 0 }} />
          {player.number !== null && <div style={{ display: 'flex', marginTop: 6, color: player.colour === 'white' || player.colour === 'yellow' ? '#12331e' : '#ffffff', fontSize: 39 }}>{player.number}</div>}
        </div>
        <div style={{ display: 'flex', color: '#ffffff', fontSize: 22 }}>{player.name.slice(0, 21)}</div>
        <div style={{ display: 'flex', color: '#ffffff', fontSize: 20 }}>{player.position.toUpperCase()}{player.score === null ? '' : ` · ${formatRating100(player.score, 'ten')}`}</div>
      </div>)}
    </div>
  </div>;
}
