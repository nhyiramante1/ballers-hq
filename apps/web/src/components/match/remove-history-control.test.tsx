import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('next/navigation',()=>({useRouter:()=>({refresh:vi.fn()})}));
import { RemoveHistoryControl } from './remove-history-control';
describe('history removal offer',()=>{
  it('waits for the server-provided deadline, omits unauthorized/old payloads, and keeps a retained-record notice',()=>{
    const render=(props:Partial<Parameters<typeof RemoveHistoryControl>[0]>)=>renderToStaticMarkup(
      <RemoveHistoryControl matchId="match-id" cancelled {...props}/>);
    expect(render({})).toBe('');
    expect(render({availableAt:new Date(Date.now()+60_000).toISOString()})).toBe('');
    expect(render({availableAt:new Date(Date.now()-1).toISOString()})).toContain('Remove from history');
    expect(render({cancelled:false,availableAt:new Date(Date.now()-1).toISOString()})).toBe('');
    const hidden=render({hiddenAt:new Date().toISOString()});
    expect(hidden).toContain('Removed from history. The match record is kept.');
    expect(hidden).not.toContain('<button');
  });
});
