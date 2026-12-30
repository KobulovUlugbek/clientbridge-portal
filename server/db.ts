import pg from "pg";
import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { applyCommand, DomainError, type Actor, type Workspace } from "../src/domain.ts";

export function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL fehlt.");
  return new pg.Pool({connectionString,max:5,connectionTimeoutMillis:5000,idleTimeoutMillis:10000});
}
export type Pool = ReturnType<typeof createPool>;
const tables = ["projects","milestones","deliverables","requests","comments","activity"] as const;
type Table = typeof tables[number];

export async function inTransaction<T>(pool: Pool, action: (client: PoolClient)=>Promise<T>): Promise<T> {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const result=await action(client);
    await client.query("COMMIT");
    return result;
  } catch(error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {client.release();}
}

export async function readWorkspace(client: PoolClient, tenantId: string, lock=false): Promise<Workspace> {
  const head=await client.query<{id:string;name:string;version:number}>("SELECT id,name,version FROM workspaces WHERE id=$1"+(lock?" FOR UPDATE":" FOR SHARE"),[tenantId]);
  if(!head.rows[0]) throw new DomainError("not_found","Arbeitsbereich nicht gefunden.");
  const workspace={tenantId:head.rows[0].id,name:head.rows[0].name,version:head.rows[0].version} as Workspace;
  for(const table of tables) {
    const order=table==="activity"||table==="requests"?"payload->>'createdAt' DESC,id":table==="comments"?"payload->>'createdAt' ASC,id":"id";
    const result=await client.query<{payload:Workspace[Table][number]}>(`SELECT payload FROM ${table} WHERE tenant_id=$1 ORDER BY ${order}`,[tenantId]);
    (workspace as unknown as Record<Table,unknown>)[table]=result.rows.map(row=>row.payload);
  }
  return workspace;
}

export async function writeWorkspace(client: PoolClient, state: Workspace) {
  await client.query("UPDATE workspaces SET version=$2 WHERE id=$1",[state.tenantId,state.version]);
  for(const table of tables) {
    for(const entity of state[table]) {
      if(table==="projects") {
        await client.query("INSERT INTO projects(tenant_id,id,payload) VALUES($1,$2,$3) ON CONFLICT(tenant_id,id) DO UPDATE SET payload=EXCLUDED.payload",[state.tenantId,entity.id,JSON.stringify(entity)]);
      } else {
        const relation=table==="comments"?"request_id":"project_id";
        const parent="requestId" in entity?entity.requestId:"projectId" in entity?entity.projectId:null;
        if(!parent) throw new Error("Fehlende Beziehung.");
        await client.query(`INSERT INTO ${table}(tenant_id,id,${relation},payload) VALUES($1,$2,$3,$4) ON CONFLICT(tenant_id,id) DO UPDATE SET payload=EXCLUDED.payload,${relation}=EXCLUDED.${relation}`,[state.tenantId,entity.id,parent,JSON.stringify(entity)]);
      }
    }
  }
}

export function loadWorkspace(pool: Pool, actor: Actor) {
  return inTransaction(pool,client=>readWorkspace(client,actor.tenantId));
}
export function executeCommand(pool: Pool, actor: Actor, command: unknown, expectedVersion: number) {
  return inTransaction(pool,async client=>{
    const current=await readWorkspace(client,actor.tenantId,true);
    const next=applyCommand(current,actor,command,expectedVersion,new Date().toISOString(),randomUUID);
    await writeWorkspace(client,next);
    return next;
  });
}
