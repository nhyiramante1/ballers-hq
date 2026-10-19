import type { TeamColour } from '@campus-ball/shared/contract';

export type KitShirtSources = Partial<Record<TeamColour,string>>;

/** Exact in-app artwork, decoded losslessly for the server renderer. Never substitute a generic glyph. */
export function KitShirt({ colour, source, size=150 }: { colour: TeamColour; source?: string; size?: number }) {
  if (!source) return null;
  return <div style={{display:'flex',padding:12,borderRadius:22,backgroundColor:colour==='black'?'rgba(255,255,255,.26)':'rgba(5,15,10,.24)',border:'1px solid rgba(255,255,255,.18)'}}>
    <img alt={`Kit shirt: ${colour}`} src={source} width={size} height={size*33/38} style={{objectFit:'contain'}} />
  </div>;
}
