require("dotenv").config({path:"../../apps/web/.env.local"});
const postgres=require("postgres");
(async()=>{const sql=postgres(process.env.DATABASE_URL,{ssl:"require",max:1});
try{
const r=await sql`select m.status, v.name as venue, m.kickoff_at, s.name as squad
 from matches m join venues v on v.id=m.venue_id join squads s on s.id=m.squad_id
 order by m.kickoff_at desc limit 8`;
r.forEach(x=>console.log(` ${x.status} | ${x.venue} | ${x.squad} | ${new Date(x.kickoff_at).toISOString().slice(0,16)}`));
const c=await sql`select count(*)::int n from matches`; console.log(" total matches:", c[0].n);
const p=await sql`select count(*)::int n from profiles where claimed_shadow_at is null`; console.log(" profiles:", p[0].n);
}catch(e){console.log("ERR",e.message);}finally{await sql.end();}})();
