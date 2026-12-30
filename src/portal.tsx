"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { applyCommand, getMetrics, type Actor, type Command, type Workspace, type Request, type Deliverable, type Role } from "./domain.ts";
import { createDemoWorkspace, demoActors } from "./seed.ts";

type View="overview"|"projects"|"approvals"|"requests"|"activity";
const views: {id:View;name:string;icon:string}[]=[
  {id:"overview",name:"Übersicht",icon:"▦"},{id:"projects",name:"Projekte",icon:"▤"},
  {id:"approvals",name:"Freigaben",icon:"◩"},{id:"requests",name:"Anfragen",icon:"☷"},{id:"activity",name:"Aktivität",icon:"◷"},
];
const statusNames={open:"Offen",in_progress:"In Arbeit",resolved:"Erledigt",pending:"Freigabe ausstehend",changes_requested:"Änderungen gewünscht",approved:"Freigegeben",active:"Aktiv",completed:"Abgeschlossen",normal:"Normal",high:"Hoch",urgent:"Dringend"};
const apiOrigin=process.env.NEXT_PUBLIC_API_ORIGIN??"";
const isApi=Boolean(apiOrigin);
const date=(value:string)=>new Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value.length===10?value+"T00:00:00Z":value));
const dateTime=(value:string)=>new Intl.DateTimeFormat("de-DE",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Berlin"}).format(new Date(value));
const storageKey="clientbridge-demo-v1";
function Badge({value}:{value:keyof typeof statusNames}) {return <span className={"badge "+value}><span aria-hidden="true" className="badge-dot"/>{statusNames[value]}</span>;}
function Progress({value}:{value:number}) {return <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemax={100} aria-valuemin={0} aria-label="Meilensteinfortschritt"><span style={{width:value+"%"}}/></div>;}
function Field({label,children}:{label:string;children:ReactNode}){return <label className="field">{label}{children}</label>;}
async function api(path:string,options:RequestInit={}) {
  const res=await fetch(apiOrigin+path,{...options,credentials:"include",headers:{"Content-Type":"application/json",...options.headers}});
  const body=await res.json();
  if(!res.ok)throw new Error(typeof body.error==="string"?body.error:"Anfrage fehlgeschlagen.");
  return body;
}

export default function Portal() {
  const [workspace,setWorkspace]=useState<Workspace>(createDemoWorkspace);
  const [actor,setActor]=useState<Actor|null>(isApi?null:demoActors.manager);
  const [ready,setReady]=useState(false);
  const [view,setView]=useState<View>("overview");
  const [project,setProject]=useState("");
  const [search,setSearch]=useState("");
  const [requestFilter,setRequestFilter]=useState("all");
  const [selectedRequest,setSelectedRequest]=useState<string|null>(null);
  const [dialog,setDialog]=useState<"request"|"review"|"resubmit"|null>(null);
  const [selectedDelivery,setSelectedDelivery]=useState<Deliverable|null>(null);
  const [decision,setDecision]=useState<"approved"|"changes_requested">("approved");
  const [feedback,setFeedback]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [menu,setMenu]=useState(false);
  const modal=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    if(isApi){api("/api/workspace").then(data=>{setWorkspace(data.workspace);setActor(data.actor);}).catch(()=>setActor(null)).finally(()=>setReady(true));return;}
    try {const saved=localStorage.getItem(storageKey);if(saved){const parsed=JSON.parse(saved) as Workspace;if(parsed.tenantId==="atlas"&&Number.isSafeInteger(parsed.version)&&Array.isArray(parsed.projects)&&Array.isArray(parsed.requests)&&Array.isArray(parsed.milestones)&&Array.isArray(parsed.deliverables)&&Array.isArray(parsed.comments)&&Array.isArray(parsed.activity))setWorkspace(parsed);}}catch{}
    setReady(true);
  },[]);
  useEffect(()=>{if(ready&&!isApi){try{localStorage.setItem(storageKey,JSON.stringify(workspace));}catch{}}},[workspace,ready]);
  useEffect(()=>{if(dialog&&!modal.current?.open)modal.current?.showModal();},[dialog]);

  const metrics=getMetrics(workspace,project||undefined);
  const projectName=(id:string)=>workspace.projects.find(p=>p.id===id)?.name??"Projekt";
  const scoped=<T extends {projectId:string}>(values:T[])=>project?values.filter(v=>v.projectId===project):values;
  const deliveries=scoped(workspace.deliverables);
  const requests=scoped(workspace.requests).filter(r=>(requestFilter==="all"||r.status===requestFilter)&&[r.title,r.description,projectName(r.projectId)].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const activeRequest=workspace.requests.find(r=>r.id===selectedRequest);
  const projects=workspace.projects.filter(p=>!project||p.id===project);
  const activity=scoped(workspace.activity);
  function navigate(next:View){setView(next);setMenu(false);setSearch("");setSelectedRequest(null);setRequestFilter("all");}
  function close(){modal.current?.close();setDialog(null);setSelectedDelivery(null);}
  async function command(cmd:Command,done?:()=>void) {
    if(!actor||busy)return;
    setBusy(true);setError("");setFeedback("");
    try {
      const next=isApi?(await api("/api/commands",{method:"POST",body:JSON.stringify({command:cmd,expectedVersion:workspace.version})})).workspace:applyCommand(workspace,actor,cmd,workspace.version,new Date().toISOString(),()=>crypto.randomUUID());
      setWorkspace(next);setFeedback("Änderung gespeichert.");done?.();
    }catch(e){setError(e instanceof Error?e.message:"Änderung nicht gespeichert.");}
    finally{setBusy(false);}
  }
  async function refresh(){try{const data=await api("/api/workspace");setWorkspace(data.workspace);setActor(data.actor);setError("");setFeedback("Daten aktualisiert.");}catch(e){setError(e instanceof Error?e.message:"Aktualisierung fehlgeschlagen.");}}
  async function signIn(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError("");setBusy(true);
    const data=new FormData(e.currentTarget);
    try{const response=await api("/api/login",{method:"POST",body:JSON.stringify({email:data.get("email"),password:data.get("password")})});setActor(response.actor);setWorkspace(response.workspace);}
    catch(e){setError(e instanceof Error?e.message:"Anmeldung fehlgeschlagen.");}
    finally{setBusy(false);}
  }
  async function signOut(){try{await api("/api/logout",{method:"POST",body:"{}"});setActor(null);setProject("");navigate("overview");}catch(e){setError(e instanceof Error?e.message:"Abmeldung fehlgeschlagen.");}}
  function openReview(delivery:Deliverable){setSelectedDelivery(delivery);setDecision("approved");setError("");setDialog("review");}
  function openResubmit(delivery:Deliverable){setSelectedDelivery(delivery);setError("");setDialog("resubmit");}
  function form(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const d=new FormData(e.currentTarget);const text=(name:string)=>String(d.get(name)??"");
    if(dialog==="request")void command({type:"request.create",projectId:text("project"),title:text("title"),description:text("description"),priority:text("priority") as Request["priority"]},()=>{close();navigate("requests");});
    if(dialog==="review"&&selectedDelivery)void command({type:"deliverable.review",deliverableId:selectedDelivery.id,decision,note:text("note")},close);
    if(dialog==="resubmit"&&selectedDelivery)void command({type:"deliverable.resubmit",deliverableId:selectedDelivery.id,description:text("description")},close);
  }
  const manager=actor?.role==="manager";
  if(!ready)return <main className="login-page"><p role="status">Arbeitsbereich wird geladen …</p></main>;
  if(!actor)return <main className="login-page"><section className="login-card"><div className="brand"><span className="brand-mark">C</span><div>ClientBridge<small>KUNDENPORTAL</small></div></div><h1>Anmelden</h1><p>Lokale PostgreSQL-Demo. Verwende die beim Einrichten definierten Demo-Zugangsdaten.</p><form onSubmit={signIn}><Field label="E-Mail"><input type="email" name="email" placeholder="manager@atlas.example" required/></Field><Field label="Passwort"><input type="password" name="password" required/></Field>{error&&<p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>Anmelden</button></form></section></main>;
  return <div className="app">
    <a className="skip" href="#main">Zum Inhalt springen</a>
    <aside className={"sidebar "+(menu?"menu-open":"")}>
      <div className="brand"><span className="brand-mark">C</span><div>ClientBridge<small>KUNDENPORTAL</small></div></div>
      <div className="workspace-label"><div className="workspace-icon">A</div><div><strong>{workspace.name.split(" · ")[0]}</strong><small>{isApi?"Lokale Datenbank":"Demo-Arbeitsbereich"}</small></div></div>
      <nav aria-label="Hauptnavigation">{views.map(item=><button key={item.id} onClick={()=>navigate(item.id)} className={view===item.id?"active":""} aria-current={view===item.id?"page":undefined}><span aria-hidden="true">{item.icon}</span>{item.name}{item.id==="approvals"&&metrics.pendingReviews>0&&<b>{metrics.pendingReviews}</b>}</button>)}</nav>
      <div className="sidebar-bottom"><span className="live-dot"/><span>{isApi?"Lokaler API-Modus":"Fiktive Demodaten"}</span><a href="https://github.com/KobulovUlugbek/clientbridge-portal" target="_blank" rel="noreferrer">Quellcode ↗</a></div>
    </aside>
    <div className="content">
      <header className="topbar"><div className="breadcrumb"><button className="mobile-toggle secondary" aria-label="Navigation umschalten" aria-expanded={menu} onClick={()=>setMenu(!menu)}>☰</button><span>Arbeitsbereich</span><span aria-hidden="true">/</span><strong>{views.find(v=>v.id===view)?.name}</strong></div><div className="top-actions">{isApi?<button className="secondary" onClick={()=>void refresh()}>Aktualisieren</button>:<label className="role-switch">Demo-Rolle<select aria-label="Demo-Rolle" value={actor.role} onChange={e=>{setActor(demoActors[e.target.value as Role]);setError("");setFeedback("");}}><option value="manager">Agentur</option><option value="client">Kunde</option></select></label>}<div className="avatar" title={actor.name}>{actor.name.split(" ").map(p=>p[0]).join("")}</div>{isApi&&<button className="secondary" onClick={()=>void signOut()}>Abmelden</button>}</div></header>
      <main id="main">
        <div className="page-head"><div><p className="kicker">{workspace.name}</p><h1>{view==="overview"?"Projektübersicht":views.find(v=>v.id===view)?.name}</h1><p className="subtext">{view==="overview"?"Projekte, Freigaben und Anfragen zentral im Blick.":view==="projects"?"Meilensteine, Verantwortliche und Projektfortschritt.":view==="approvals"?"Liefergegenstände prüfen und Versionen nachvollziehen.":view==="requests"?"Anfragen erstellen, besprechen und bearbeiten.":"Nachvollziehbare Änderungen im Arbeitsbereich."}</p></div><button className="primary" onClick={()=>{setError("");setDialog("request");}}>＋ Neue Anfrage</button></div>
        <div className="toolbar"><Field label="Projekt auswählen"><select value={project} onChange={e=>{setProject(e.target.value);setSelectedRequest(null);}}><option value="">Alle Projekte</option>{workspace.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><span className="version">Workspace-Version {workspace.version}</span></div>
        {error&&!dialog&&<p className="error" role="alert">{error}</p>}{feedback&&<p className="notice" role="status">{feedback}</p>}
        {view==="overview"&&<>
          <div className="metrics"><article><span>Aktive Projekte</span><strong>{metrics.activeProjects}</strong><small>Aktueller Arbeitsbereich</small></article><article><span>Offene Anfragen</span><strong>{metrics.openRequests}</strong><small>Offen und in Arbeit</small></article><article><span>Freigaben ausstehend</span><strong>{metrics.pendingReviews}</strong><small>Entscheidung erforderlich</small></article><article><span>Meilensteine</span><strong>{metrics.completeMilestones}<small> / {metrics.totalMilestones}</small></strong><Progress value={metrics.progress}/></article></div>
          <div className="dashboard-grid"><section className="panel"><div className="section-head"><div><h2>Projektfortschritt</h2><p>Abgeschlossene Meilensteine je Projekt</p></div><button className="secondary" onClick={()=>navigate("projects")}>Projekte ansehen →</button></div>{projects.map(p=>{const m=getMetrics(workspace,p.id);return <article className="project-row" key={p.id}><div className="project-icon">{p.name[0]}</div><div><div className="inline"><strong>{p.name}</strong><Badge value={p.status}/></div><small>{m.completeMilestones} von {m.totalMilestones} Meilensteinen · {date(p.deadline)}</small><Progress value={m.progress}/></div><b>{m.progress}%</b></article>;})}</section>
            <section className="panel"><div className="section-head"><div><h2>Freigaben</h2><p>Wartet auf eine Entscheidung</p></div><button className="secondary" onClick={()=>navigate("approvals")}>Alle →</button></div>{deliveries.filter(d=>d.status==="pending").length?deliveries.filter(d=>d.status==="pending").map(d=><div className="review-row" key={d.id}><div><strong>{d.title}</strong><small>{projectName(d.projectId)} · Version {d.revision}</small></div>{!manager?<button className="secondary" onClick={()=>openReview(d)}>Prüfen</button>:<Badge value="pending"/>}</div>):<p className="empty">Keine Freigaben ausstehend.</p>}</section></div>
          <section className="panel"><div className="section-head"><div><h2>Letzte Änderungen</h2><p>Aktivität aus den ausgewählten Projekten</p></div><button className="secondary" onClick={()=>navigate("activity")}>Alle Aktivitäten →</button></div><ActivityList items={activity.slice(0,4)} projectName={projectName}/></section>
        </>}
        {view==="projects"&&<div className="projects-grid">{projects.map(p=>{const m=getMetrics(workspace,p.id);return <section className="panel" key={p.id}><div className="section-head"><div><Badge value={p.status}/><h2>{p.name}</h2><p>{p.description}</p></div><div className="project-icon">{p.name[0]}</div></div><div className="project-meta"><div><small>Verantwortlich</small><strong>{p.owner}</strong></div><div><small>Zieltermin</small><strong>{date(p.deadline)}</strong></div><div><small>Fortschritt</small><strong>{m.progress}%</strong></div></div><Progress value={m.progress}/><h3 className="list-heading">Meilensteine</h3>{workspace.milestones.filter(x=>x.projectId===p.id).map(x=><div className="milestone" key={x.id}><label><input type="checkbox" checked={x.done} disabled={!manager||busy||p.status==="completed"} onChange={e=>void command({type:"milestone.toggle",milestoneId:x.id,done:e.target.checked})}/><span className={x.done?"finished":""}>{x.title}</span></label><small>{date(x.due)}</small></div>)}</section>;})}</div>}
        {view==="approvals"&&<div className="approval-grid">{deliveries.map(d=><article className="panel approval" key={d.id}><div className="inline spread"><Badge value={d.status}/><span className="version">Revision {d.revision}</span></div><p className="kicker">{projectName(d.projectId)}</p><h2>{d.title}</h2><p>{d.description}</p><div className="project-meta"><div><small>Prüftermin</small><strong>{date(d.due)}</strong></div><div><small>Letzte Prüfung</small><strong>{statusNames[d.status]}</strong></div></div>{d.reviewNote&&<blockquote>{d.reviewNote}</blockquote>}{!manager&&d.status==="pending"&&<button className="primary" onClick={()=>openReview(d)}>Version prüfen</button>}{manager&&d.status==="changes_requested"&&<button className="primary" onClick={()=>openResubmit(d)}>Überarbeitete Version einreichen</button>}</article>)}{deliveries.length===0&&<p className="empty">Keine Liefergegenstände für dieses Projekt.</p>}</div>}
        {view==="requests"&&<section className="panel"><div className="section-head"><div><h2>Anfragen</h2><p>{requests.length} Ergebnisse</p></div><div className="filters"><input aria-label="Anfragen durchsuchen" type="search" placeholder="Anfragen suchen" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Status filtern" value={requestFilter} onChange={e=>setRequestFilter(e.target.value)}><option value="all">Alle Status</option><option value="open">Offen</option><option value="in_progress">In Arbeit</option><option value="resolved">Erledigt</option></select></div></div><div className="table-wrap"><table><thead><tr><th>Titel / Projekt</th><th>Priorität</th><th>Status</th><th>Erstellt</th></tr></thead><tbody>{requests.map(r=><tr key={r.id}><td><button className="table-link" onClick={()=>setSelectedRequest(r.id)}>{r.title}</button><small>{projectName(r.projectId)}</small></td><td><Badge value={r.priority}/></td><td><Badge value={r.status}/></td><td>{dateTime(r.createdAt)}</td></tr>)}</tbody></table></div>{requests.length===0&&<p className="empty">Keine passenden Anfragen gefunden.</p>}{activeRequest&&<section className="request-detail" aria-label="Anfragedetails"><div className="section-head"><div><p className="kicker">{projectName(activeRequest.projectId)}</p><h2>{activeRequest.title}</h2></div><button className="secondary" onClick={()=>setSelectedRequest(null)}>Schließen</button></div><p>{activeRequest.description}</p><div className="inline"><Badge value={activeRequest.status}/><span className="muted">{activeRequest.createdBy}</span></div>{manager&&<div className="inline">{(activeRequest.status==="open"||activeRequest.status==="resolved")&&<button className="secondary" disabled={busy} onClick={()=>void command({type:"request.status",requestId:activeRequest.id,status:"in_progress"})}>In Arbeit setzen</button>}{activeRequest.status==="in_progress"&&<><button className="secondary" disabled={busy} onClick={()=>void command({type:"request.status",requestId:activeRequest.id,status:"open"})}>Wieder öffnen</button><button className="primary" disabled={busy} onClick={()=>void command({type:"request.status",requestId:activeRequest.id,status:"resolved"})}>Erledigt markieren</button></>}</div>}<h3>Kommentare</h3>{workspace.comments.filter(c=>c.requestId===activeRequest.id).map(c=><article className="comment" key={c.id}><strong>{c.author}</strong><small>{dateTime(c.createdAt)}</small><p>{c.body}</p></article>)}<form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const d=new FormData(form);void command({type:"request.comment",requestId:activeRequest.id,body:String(d.get("body")??"")},()=>form.reset());}}><Field label="Kommentar hinzufügen"><textarea name="body" required maxLength={1000} rows={3}/></Field><button className="primary" disabled={busy}>Kommentar speichern</button></form></section>}</section>}
        {view==="activity"&&<section className="panel"><div className="section-head"><div><h2>Änderungsverlauf</h2><p>{activity.length} Ereignisse</p></div></div><ActivityList items={activity} projectName={projectName}/></section>}
        <footer>ClientBridge · KI-gestütztes Eigenprojekt von Ulugbek Kobulov · {isApi?"Lokaler Demonstrationsserver":"Keine echten Kundendaten"}</footer>
      </main>
    </div>
    <dialog ref={modal} onClose={()=>{setDialog(null);setSelectedDelivery(null);}} aria-labelledby="modal-title"><form onSubmit={form}><div className="section-head"><div><h2 id="modal-title">{dialog==="request"?"Neue Anfrage":dialog==="review"?"Freigabe entscheiden":"Neue Revision einreichen"}</h2><p>{selectedDelivery?.title??"Beschreibe dein Anliegen."}</p></div><button type="button" className="secondary" onClick={close}>Schließen</button></div>
      {dialog==="request"&&<><Field label="Projekt"><select name="project" defaultValue={project||workspace.projects.find(p=>p.status==="active")?.id} required>{workspace.projects.filter(p=>p.status==="active").map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Titel"><input name="title" required minLength={3} maxLength={120}/></Field><Field label="Beschreibung"><textarea name="description" rows={4} required minLength={10} maxLength={2000}/></Field><Field label="Priorität"><select name="priority"><option value="normal">Normal</option><option value="high">Hoch</option><option value="urgent">Dringend</option></select></Field></>}
      {dialog==="review"&&<><Field label="Entscheidung"><select value={decision} onChange={e=>setDecision(e.target.value as typeof decision)}><option value="approved">Freigeben</option><option value="changes_requested">Änderungen anfordern</option></select></Field><Field label={decision==="changes_requested"?"Begründung (erforderlich)":"Notiz (optional)"}><textarea name="note" rows={4} required={decision==="changes_requested"} minLength={decision==="changes_requested"?5:0} maxLength={1000}/></Field></>}
      {dialog==="resubmit"&&<Field label="Beschreibung der überarbeiteten Version"><textarea name="description" rows={5} required minLength={10} maxLength={2000} defaultValue={selectedDelivery?.description}/></Field>}
      {error&&<p role="alert" className="error">{error}</p>}<div className="inline spread"><button type="button" className="secondary" onClick={close}>Abbrechen</button><button className="primary" disabled={busy}>{busy?"Speichern …":"Speichern"}</button></div></form></dialog>
    </div>;
}
function ActivityList({items,projectName}:{items:Workspace["activity"];projectName:(id:string)=>string}) {return items.length?<ul className="activity-list">{items.map(a=><li key={a.id}><span className="activity-icon" aria-hidden="true">↳</span><div><strong>{a.action}</strong><small>{a.actor} · {projectName(a.projectId)}</small></div><time dateTime={a.createdAt}>{dateTime(a.createdAt)}</time></li>)}</ul>:<p className="empty">Noch keine Aktivitäten.</p>;}
