import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import type { Actor } from "../src/domain.ts";
import type { Pool } from "./db.ts";

export const hashPassword=(password:string,salt=randomBytes(16).toString("hex"))=>salt+":"+scryptSync(password,salt,64).toString("hex");
export function verifyPassword(password:string,encoded:string) {
  const [salt,digest]=encoded.split(":");
  if(!salt||!digest||!/^[a-f0-9]{128}$/.test(digest)) return false;
  return timingSafeEqual(Buffer.from(digest,"hex"),scryptSync(password,salt,64));
}
const tokenHash=(token:string)=>createHash("sha256").update(token).digest("hex");
const actorFrom=(row:{id:string;tenant_id:string;display_name:string;role:Actor["role"]}):Actor=>({tenantId:row.tenant_id,userId:row.id,name:row.display_name,role:row.role});
type MemberRow={id:string;tenant_id:string;display_name:string;role:Actor["role"];password_hash:string};
const dummyHash=hashPassword(randomBytes(24).toString("hex"));

export async function login(pool:Pool,email:string,password:string) {
  const found=await pool.query<MemberRow>("SELECT id,tenant_id,display_name,role,password_hash FROM members WHERE email=$1",[email.trim().toLowerCase()]);
  const member=found.rows[0];
  const valid=verifyPassword(password,member?.password_hash??dummyHash);
  if(!valid||!member)return null;
  const token=randomBytes(32).toString("hex");
  await pool.query("DELETE FROM sessions WHERE expires_at<=now()");
  await pool.query("INSERT INTO sessions(token_hash,member_id,expires_at) VALUES($1,$2,now()+interval '8 hours')",[tokenHash(token),member.id]);
  return {actor:actorFrom(member),token};
}
export async function authenticate(pool:Pool,token:string) {
  if(!/^[a-f0-9]{64}$/.test(token))return null;
  const result=await pool.query<MemberRow>("SELECT m.id,m.tenant_id,m.display_name,m.role FROM sessions s JOIN members m ON m.id=s.member_id WHERE s.token_hash=$1 AND s.expires_at>now()",[tokenHash(token)]);
  return result.rows[0]?actorFrom(result.rows[0]):null;
}
export async function logout(pool:Pool,token:string) {
  if(/^[a-f0-9]{64}$/.test(token))await pool.query("DELETE FROM sessions WHERE token_hash=$1",[tokenHash(token)]);
}
