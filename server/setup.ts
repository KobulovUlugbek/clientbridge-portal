import { readFile } from "node:fs/promises";
import { createPool,inTransaction,writeWorkspace } from "./db.ts";
import { hashPassword } from "./auth.ts";
import { createDemoWorkspace } from "../src/seed.ts";
const password=process.env.DEMO_PASSWORD;
if(!password||password.length<12)throw new Error("DEMO_PASSWORD muss mindestens 12 Zeichen enthalten.");
const pool=createPool();
try {
  await pool.query(await readFile(new URL("./schema.sql",import.meta.url),"utf8"));
  await inTransaction(pool,async client=>{
    for(const tenant of [{id:"atlas",name:"Atlas Studio"},{id:"north",name:"North Studio"}]){
      const seed=createDemoWorkspace();
      seed.tenantId=tenant.id;
      seed.name=tenant.name+" · Kundenbereich";
      const head=await client.query("INSERT INTO workspaces(id,name,version) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",[seed.tenantId,seed.name,seed.version]);
      if(head.rowCount)await writeWorkspace(client,seed);
      for(const role of ["manager","client"] as const){
        await client.query("INSERT INTO members(id,tenant_id,email,display_name,role,password_hash) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING",[tenant.id+"-"+role,tenant.id,role+"@"+tenant.id+".example",role==="manager"?"Alex Weber":"Robin Klein",role,hashPassword(password)]);
      }
    }
  });
  console.log("Zwei isolierte Demo-Arbeitsbereiche eingerichtet. Vorhandene Datensätze unverändert.");
} finally { await pool.end(); }
