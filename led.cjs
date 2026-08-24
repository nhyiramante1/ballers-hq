require("dotenv").config({path:"../../apps/web/.env.local"});
const postgres=require("postgres");
(async()=>{const sql=postgres(process.env.DATABASE_URL,{ssl:"require",max:1});
try{
const n=await sql`select count(*)::int n from drizzle.__drizzle_migrations`;
const c=await sql`select column_name from information_schema.columns where table_name='squads' and column_name like 'visibility%'`;
console.log("ledger count:", n[0].n, "| squads visibility cols:", JSON.stringify(c.map(x=>x.column_name)));
}catch(e){console.log("ERR",e.message);}finally{await sql.end();}})();
