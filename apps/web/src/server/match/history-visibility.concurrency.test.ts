import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { createConcurrentTestDatabase,type ConcurrentTestDatabase } from '@campus-ball/db/concurrency-testing';
import { events } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { HIDDEN_HISTORY_EVENT } from '@campus-ball/shared/history-visibility';
import { historyRemovalWorld } from './testing/history-removal-world';
import { removeMatchFromHistory } from './history-visibility';
describe('concurrent history removal on independent PostgreSQL connections',()=>{
  let h:ConcurrentTestDatabase;
  beforeAll(async()=>{h=await createConcurrentTestDatabase();});afterAll(async()=>h?.close());
  it('serializes controller retries into one audit event',async()=>{
    const a=h.client(),b=h.client(),now=new Date(),w=await historyRemovalWorld(a.db,now);
    await Promise.all([
      removeMatchFromHistory(a.db,{matchId:w.match.id,userId:w.host.id,now}),
      removeMatchFromHistory(b.db,{matchId:w.match.id,userId:w.manager.id,now}),
    ]);
    const rows=await a.db.select().from(events).where(eq(events.kind,HIDDEN_HISTORY_EVENT));
    expect(rows).toHaveLength(1);expect([w.host.id,w.manager.id]).toContain(rows[0]?.userId);
  });
});
