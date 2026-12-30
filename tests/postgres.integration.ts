import test from "node:test";
import assert from "node:assert/strict";
import { createPool, executeCommand, loadWorkspace } from "../server/db.ts";
import { login,authenticate,logout } from "../server/auth.ts";
import { DomainError } from "../src/domain.ts";
test("PostgreSQL login, tenant separation, write conflicts and durable state",async()=>{
 const pool=createPool();
 try{
  const password=process.env.DEMO_PASSWORD;
  assert.ok(password);
  const a=await login(pool,"manager@atlas.example",password);
  const n=await login(pool,"manager@north.example",password);
  assert.ok(a&&n);
  const actor=await authenticate(pool,a.token);assert.equal(actor?.tenantId,"atlas");
  const atlas=await loadWorkspace(pool,a.actor);
  const north=await loadWorkspace(pool,n.actor);
  const cmd={type:"request.create",projectId:"atlas-web",title:"Integrationstest",description:"Persistenter Test für Mandantentrennung",priority:"normal"};
  const results=await Promise.allSettled([executeCommand(pool,a.actor,cmd,atlas.version),executeCommand(pool,a.actor,cmd,atlas.version)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  const failed=results.find(r=>r.status==="rejected");
  assert.ok(failed&&failed.reason instanceof DomainError&&failed.reason.code==="conflict");
  assert.equal((await loadWorkspace(pool,a.actor)).requests.length,atlas.requests.length+1);
  assert.equal((await loadWorkspace(pool,n.actor)).requests.length,north.requests.length);
  await logout(pool,a.token);
  assert.equal(await authenticate(pool,a.token),null);
  await logout(pool,n.token);
 }finally{await pool.end();}
});
