import { APP_NAME, LOCALE } from '@campus-ball/shared/config';
import { initialsFor } from '@campus-ball/shared/avatar';
import { floodlit, radii, spacing } from '@campus-ball/shared/theme';
import { formatRating100, latenessSummary, latenessDetails } from '@campus-ball/shared/rating';
import { podiumShirtPairs, type PodiumShirtPair } from '@campus-ball/shared/mvp';
import type { TeamColour } from '@campus-ball/shared/contract';
import type { PodiumCardData, PodiumPlayer } from '@/server/match/podium-card';

export type PodiumShirtSources = Partial<Record<TeamColour, string>>;
// Third's reviewed Option A, rendered at 2x on a portrait share canvas. These are the
// component's logical sizes, not a second, newly designed poster layout.
export const PODIUM_OPTION_A = { scale: 2, panelWidth: 500, shirtScale: 2.4,
  winnerHeight: 212, secondHeight: 190, thirdHeight: 168 } as const;
const px = (value: number) => value * PODIUM_OPTION_A.scale;
const short = (text: string, limit: number) => text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
function Shirt({ player, sources, pair }: { player: PodiumPlayer; sources: PodiumShirtSources; pair: PodiumShirtPair }) {
  const scale = PODIUM_OPTION_A.shirtScale;
  const ink = pair.ink;
  const nickname = (player.nickname ?? player.name.split(/\s+/)[0] ?? player.name).trim().replace(/\s+/g, ' ').toUpperCase();
  const nicknameSize = Math.min(px(3.8 * scale), px(38 * scale) * 0.56 / Math.max(1, nickname.length));
  return <div style={{ display: 'flex', width: px(38 * scale), height: px(33 * scale), position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
    <img src={sources[pair.colour]} width={px(38 * scale)} height={px(33 * scale)} style={{ position: 'absolute', left: 0, top: 0, objectFit: 'contain' }} alt="" />
    <div style={{ display: 'flex', position: 'absolute', top: px(5 * scale), width: '58%', justifyContent: 'center', color: ink, fontSize: nicknameSize, lineHeight: 5 / 3.8 }}>{nickname}</div>
    <div style={{ display: 'flex', justifyContent: 'center', color: ink, fontSize: px(13 * scale), lineHeight: 16 / 13, marginTop: px(2 * scale) }}>{player.number ?? initialsFor(player.name)}</div>
  </div>;
}

/** Faithful HTML/Satori port of Third's RevealPodiumCard design A, not a redesigned poster. */
export function PodiumPoster({ card, theme, shirtSources }: { card: PodiumCardData; theme: 'dark' | 'light'; shirtSources: PodiumShirtSources }) {
  const colours = floodlit[theme];
  const date = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', timeZone: card.timezone }).format(new Date(card.kickoffAt));
  const score = card.score ? `${card.score.home}–${card.score.away}${card.score.pending ? ' (pending)' : ''}` : 'v';
  // Keep the score in the matchup line, exactly where the reviewed component places it.
  const matchup = card.matchup.includes(' v ') ? card.matchup.replace(' v ', ` ${score} `) : card.matchup;
  const caption = { display: 'flex' as const, fontSize: px(11), lineHeight: 15 / 11, letterSpacing: px(0.8) };
  const pairs = podiumShirtPairs(card.matchId);
  const slots = [1, 0, 2].map(index => ({ player: card.players[index], pair: pairs[index]! }));
  return <div style={{ display: 'flex', width: 1080, height: 1040, backgroundColor: colours.panel, color: colours.foreground, fontFamily: 'Inter', fontWeight: 700 }}>
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', boxSizing: 'border-box', padding: px(spacing.lg), gap: px(spacing.sm), backgroundColor: colours.panel }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: px(spacing.xs) }}>
        <div style={{ ...caption, color: colours.primary }}>{APP_NAME.toUpperCase()} · MATCH PODIUM</div>
        {/* Bound the header within the compact canvas, including unbroken titles. */}
        <div style={{ display: 'block', lineClamp: card.title.length > 32 ? 2 : 1, wordBreak: 'break-word', fontSize: px(card.title.length > 32 ? 16 : 24), lineHeight: 30 / 24 }}>{short(card.title, 54)}</div>
        <div style={{ display: 'block', lineClamp: 2, wordBreak: 'break-word', fontSize: px(14), lineHeight: 20 / 14 }}>{short(matchup, 68)}</div>
        <div style={{ ...caption, display: 'block', lineClamp: 1, color: colours.foregroundMuted }}>{`${date} · ${short(card.venue, 42)}`.toUpperCase()}</div>
      </div>
      <div style={{ display: 'flex', fontSize: px(14), lineHeight: 20 / 14, color: colours.primary }}>{card.source}</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: px(spacing.sm), marginTop: px(spacing.lg) }}>
        {slots.map(({ player, pair }, index) => {
          const winner = player?.rank === 1;
          const height = winner ? PODIUM_OPTION_A.winnerHeight : player?.rank === 2 ? PODIUM_OPTION_A.secondHeight : PODIUM_OPTION_A.thirdHeight;
          const foreground = winner ? colours.onPrimary : colours.foreground;
          const secondary = winner ? colours.onPrimary : colours.foregroundMuted;
          return <div key={index} style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, alignItems: 'center', gap: px(spacing.sm) }}>
            {player ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: px(spacing.xs) }}>
              <Shirt player={player} sources={shirtSources} pair={pair} />
              <div style={{ display: 'flex', fontSize: px(10), lineHeight: 1.2, color: player.source === 'MVP vote' ? colours.primary : colours.foregroundMuted }}>{player.source.toUpperCase()}</div>
            </div> : <div style={{ display: 'flex', height: px(33 * PODIUM_OPTION_A.shirtScale + 16) }} />}
            <div style={{ display: 'flex', flexDirection: 'column', width: '100%', minHeight: px(height), alignItems: 'center', padding: px(spacing.xs), gap: px(spacing.sm),
              border: `${px(1)}px solid ${winner ? colours.primary : colours.border}`, borderTopLeftRadius: px(radii.md), borderTopRightRadius: px(radii.md),
              backgroundColor: winner ? colours.primary : colours.panelRaised, color: foreground }}>
              <div style={{ display: 'flex', fontSize: px(24), lineHeight: 30 / 24 }}>{player ? `${player.rank}` : '—'}</div>
              <div style={{ display: 'flex', fontSize: px(14), lineHeight: 20 / 14, textAlign: 'center' }}>{player ? short(player.name, 24) : 'Not enough data'}</div>
              {player && <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: px(spacing.sm), width: '100%' }}>
                <div style={{ display: 'flex', fontSize: px(player.ratingHidden ? 20 : 28), lineHeight: 34 / 28 }}>{player.ratingHidden ? 'Hidden' : formatRating100(player.dayRating, 'ten')}</div>
                <div style={{ ...caption, textAlign: 'center', color: secondary }}>ON THE DAY</div>
                <div style={{ display: 'flex', fontSize: px(14), lineHeight: 20 / 14 }}>Current {formatRating100(player.currentRating)}</div>
                {latenessSummary(player.adjustment) && <div style={{display:'flex',fontSize:px(9),lineHeight:1.25,textAlign:'center',color:secondary}}>{latenessSummary(player.adjustment)}</div>}
                {latenessDetails(player.adjustment) && <div style={{display:'flex',fontSize:px(7),lineHeight:1.3,textAlign:'center',color:secondary}}>{latenessDetails(player.adjustment)}</div>}
              </div>}
            </div>
          </div>;
        })}
      </div>
      <div style={{ ...caption, color: colours.foregroundMuted }}>ON THE DAY · CURRENT OVERALL</div>
    </div>
  </div>;
}
