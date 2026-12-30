import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createPool,executeCommand,loadWorkspace } from "./db.ts";
import { login,authenticate,logout } from "./auth.ts";
import { DomainError } from "../src/domain.ts";
const pool=createPool();
const allowedOrigin=process.env.UI_ORIGIN??"http://127.0.0.1:3000";
if(!["http://127.0.0.1:3000","http://localhost:3000"].includes(allowedOrigin))throw new Error("Nur lokale UI-Ursprünge sind in diesem Demo-Server erlaubt.");
const port=Number(process.env.API_PORT??8787);
const attempts=new Map<string,{count:number;reset:number}>();
const cookie=(token:string,maxAge:number)=>`clientbridge_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
const getToken=(request:IncomingMessage)=>request.headers.cookie?.split(";").map(s=>s.trim()).find(s=>s.startsWith("clientbridge_session="))?.slice("clientbridge_session=".length)??"";
const send=(res:ServerResponse,status:number,body:unknown)=>{res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.end(JSON.stringify(body));};
async function body(req:IncomingMessage) {
  if(!req.headers["content-type"]?.startsWith("application/json"))throw new DomainError("invalid","JSON erwartet.");
  const chunks:Buffer[]=[];let size=0;
  for await(const chunk of req){const value=Buffer.from(chunk);size+=value.length;if(size>16000)throw new DomainError("invalid","Anfrage zu groß.");chunks.push(value);}
  let parsed:unknown;
  try {parsed=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw new DomainError("invalid","Ungültiges JSON.");}
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new DomainError("invalid","Objekt erwartet.");
  return parsed as Record<string,unknown>;
}
function limited(key:string) {
  const now=Date.now();
  for(const [id,value] of attempts)if(value.reset<=now)attempts.delete(id);
  const old=attempts.get(key);
  if(old&&old.count>=8)return true;
  attempts.set(key,{count:(old?.count??0)+1,reset:old?.reset??now+60000});
  return false;
}
const server=createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const origin=req.headers.origin;
  if(origin===allowedOrigin){res.setHeader("Access-Control-Allow-Origin",allowedOrigin);res.setHeader("Access-Control-Allow-Credentials","true");res.setHeader("Vary","Origin");}
  if(req.method==="OPTIONS"){if(origin!==allowedOrigin)return send(res,403,{error:"Ursprung nicht erlaubt."});res.setHeader("Access-Control-Allow-Methods","GET, POST, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Content-Type");res.writeHead(204);return res.end();}
  if(req.method==="POST"&&origin!==allowedOrigin)return send(res,403,{error:"Ursprung nicht erlaubt."});
  if(origin&&origin!==allowedOrigin)return send(res,403,{error:"Ursprung nicht erlaubt."});
  const path=new URL(req.url??"/","http://127.0.0.1").pathname;
  try{
    if(path==="/api/login"&&req.method==="POST"){
      if(limited(req.socket.remoteAddress??"local"))return send(res,429,{error:"Bitte warte eine Minute."});
      const data=await body(req);
      if(typeof data.email!=="string"||data.email.length>254||typeof data.password!=="string"||data.password.length>256)return send(res,400,{error:"E-Mail oder Passwort ungültig."});
      const result=await login(pool,data.email,data.password);
      if(!result)return send(res,401,{error:"Anmeldung nicht möglich."});
      res.setHeader("Set-Cookie",cookie(result.token,28800));
      return send(res,200,{actor:result.actor,workspace:await loadWorkspace(pool,result.actor)});
    }
    const token=getToken(req);
    const actor=await authenticate(pool,token);
    if(!actor)return send(res,401,{error:"Bitte anmelden."});
    if(path==="/api/workspace"&&req.method==="GET")return send(res,200,{actor,workspace:await loadWorkspace(pool,actor)});
    if(path==="/api/logout"&&req.method==="POST"){await logout(pool,token);res.setHeader("Set-Cookie",cookie("",0));return send(res,200,{ok:true});}
    if(path==="/api/commands"&&req.method==="POST"){
      const data=await body(req);
      if(typeof data.expectedVersion!=="number")return send(res,400,{error:"Versionsnummer fehlt."});
      return send(res,200,{workspace:await executeCommand(pool,actor,data.command,data.expectedVersion)});
    }
    return send(res,404,{error:"Nicht gefunden."});
  }catch(error){
    if(error instanceof DomainError){const status={invalid:400,forbidden:403,not_found:404,conflict:409}[error.code];return send(res,status,{error:error.message});}
    console.error("API error",error instanceof Error?error.name:"unknown");
    return send(res,500,{error:"Interner Fehler."});
  }
});
server.listen(port,"127.0.0.1",()=>console.log("Lokale Demo-API: http://127.0.0.1:"+port));
const shutdown=()=>server.close(()=>void pool.end());
process.once("SIGINT",shutdown);process.once("SIGTERM",shutdown);
