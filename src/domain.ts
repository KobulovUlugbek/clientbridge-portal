export type Role = "manager" | "client";
export type RequestStatus = "open" | "in_progress" | "resolved";
export type Priority = "normal" | "high" | "urgent";
export type DeliverableStatus = "pending" | "changes_requested" | "approved";
export type Actor = { tenantId: string; userId: string; name: string; role: Role };
export type Project = { id: string; name: string; description: string; deadline: string; status: "active" | "completed"; owner: string };
export type Milestone = { id: string; projectId: string; title: string; due: string; done: boolean };
export type Deliverable = { id: string; projectId: string; title: string; description: string; revision: number; status: DeliverableStatus; due: string; reviewNote: string };
export type Request = { id: string; projectId: string; title: string; description: string; priority: Priority; status: RequestStatus; createdBy: string; createdAt: string };
export type Comment = { id: string; requestId: string; author: string; body: string; createdAt: string };
export type Activity = { id: string; projectId: string; actor: string; action: string; createdAt: string };
export type Workspace = {
  tenantId: string; name: string; version: number; projects: Project[]; milestones: Milestone[];
  deliverables: Deliverable[]; requests: Request[]; comments: Comment[]; activity: Activity[];
};
export type Command =
  | { type: "request.create"; projectId: string; title: string; description: string; priority: Priority }
  | { type: "request.status"; requestId: string; status: RequestStatus }
  | { type: "request.comment"; requestId: string; body: string }
  | { type: "deliverable.review"; deliverableId: string; decision: "changes_requested" | "approved"; note: string }
  | { type: "deliverable.resubmit"; deliverableId: string; description: string }
  | { type: "milestone.toggle"; milestoneId: string; done: boolean };

export class DomainError extends Error {
  code: "invalid" | "forbidden" | "not_found" | "conflict";
  constructor(code: DomainError["code"], message: string) {
    super(message);
    this.code = code;
    this.name = "DomainError";
  }
}
const fail = (code: DomainError["code"], message: string): never => { throw new DomainError(code, message); };
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("invalid", "Ungültige Eingabe.");
  return value as Record<string, unknown>;
};
const str = (v: unknown, min: number, max: number, label: string): string => {
  if (typeof v !== "string" || v.trim().length < min || v.trim().length > max) return fail("invalid", label + " ist ungültig.");
  return v.trim();
};
const key = (v: unknown) => str(v, 1, 100, "ID");
const oneOf = <T extends string>(v: unknown, values: readonly T[], label: string): T => {
  if (typeof v !== "string" || !values.includes(v as T)) return fail("invalid", label + " ist ungültig.");
  return v as T;
};
export function parseCommand(value: unknown): Command {
  const d = object(value);
  switch (d.type) {
    case "request.create": return {type:d.type, projectId:key(d.projectId), title:str(d.title,3,120,"Titel"), description:str(d.description,10,2000,"Beschreibung"), priority:oneOf(d.priority,["normal","high","urgent"],"Priorität")};
    case "request.status": return {type:d.type, requestId:key(d.requestId), status:oneOf(d.status,["open","in_progress","resolved"],"Status")};
    case "request.comment": return {type:d.type, requestId:key(d.requestId), body:str(d.body,1,1000,"Kommentar")};
    case "deliverable.review": {
      const decision = oneOf(d.decision,["changes_requested","approved"],"Entscheidung");
      return {type:d.type, deliverableId:key(d.deliverableId), decision, note:str(d.note,decision==="changes_requested"?5:0,1000,"Prüfnotiz")};
    }
    case "deliverable.resubmit": return {type:d.type, deliverableId:key(d.deliverableId), description:str(d.description,10,2000,"Beschreibung")};
    case "milestone.toggle": {
      if(typeof d.done!=="boolean") return fail("invalid","Meilensteinstatus ist ungültig.");
      return {type:d.type,milestoneId:key(d.milestoneId),done:d.done};
    }
    default: return fail("invalid","Unbekannte Aktion.");
  }
}

export function applyCommand(state: Workspace, actor: Actor, raw: unknown, expectedVersion: number, now: string, id: () => string): Workspace {
  if (actor.tenantId !== state.tenantId) return fail("forbidden","Kein Zugriff auf diesen Arbeitsbereich.");
  if (!["manager","client"].includes(actor.role)) return fail("forbidden","Unbekannte Rolle.");
  if (!Number.isSafeInteger(expectedVersion) || state.version !== expectedVersion) return fail("conflict","Die Daten wurden geändert. Bitte neu laden.");
  const command = parseCommand(raw);
  const next = structuredClone(state);
  const requireManager = () => { if(actor.role !== "manager") fail("forbidden","Nur Projektverantwortliche können diese Aktion ausführen."); };
  const requireClient = () => { if(actor.role !== "client") fail("forbidden","Nur die Kundenseite kann eine Freigabe erteilen."); };
  const activeProject = (projectId: string) => {
    const p = next.projects.find(p => p.id === projectId);
    if(!p) return fail("not_found","Projekt nicht gefunden.");
    if(p.status !== "active") return fail("conflict","Das Projekt ist abgeschlossen.");
    return p;
  };
  const log = (projectId: string, action: string) => next.activity.unshift({id:id(),projectId,actor:actor.name,action,createdAt:now});
  const getRequest = (requestId: string) => next.requests.find(r=>r.id===requestId) ?? fail("not_found","Anfrage nicht gefunden.");
  const getDeliverable = (deliverableId: string) => next.deliverables.find(d=>d.id===deliverableId) ?? fail("not_found","Liefergegenstand nicht gefunden.");
  switch(command.type) {
    case "request.create": {
      activeProject(command.projectId);
      next.requests.unshift({id:id(),projectId:command.projectId,title:command.title,description:command.description,priority:command.priority,status:"open",createdBy:actor.name,createdAt:now});
      log(command.projectId,"Anfrage erstellt: "+command.title);
      break;
    }
    case "request.status": {
      requireManager();
      const request=getRequest(command.requestId);
      activeProject(request.projectId);
      if(request.status===command.status) return fail("conflict","Status ist bereits gesetzt.");
      const transitions: Record<RequestStatus,RequestStatus[]>={open:["in_progress"],in_progress:["open","resolved"],resolved:["in_progress"]};
      if(!transitions[request.status].includes(command.status)) return fail("conflict","Dieser Statuswechsel ist nicht möglich.");
      request.status=command.status;
      log(request.projectId,"Anfragestatus geändert: "+request.title);
      break;
    }
    case "request.comment": {
      const request=getRequest(command.requestId);
      activeProject(request.projectId);
      next.comments.push({id:id(),requestId:request.id,author:actor.name,body:command.body,createdAt:now});
      log(request.projectId,"Kommentar zu "+request.title);
      break;
    }
    case "deliverable.review": {
      requireClient();
      const delivery=getDeliverable(command.deliverableId);
      activeProject(delivery.projectId);
      if(delivery.status!=="pending") return fail("conflict","Diese Version wartet nicht auf eine Freigabe.");
      delivery.status=command.decision;
      delivery.reviewNote=command.note;
      log(delivery.projectId,(command.decision==="approved"?"Freigegeben: ":"Änderungen angefordert: ")+delivery.title);
      break;
    }
    case "deliverable.resubmit": {
      requireManager();
      const delivery=getDeliverable(command.deliverableId);
      activeProject(delivery.projectId);
      if(delivery.status!=="changes_requested") return fail("conflict","Nur eine beanstandete Version kann erneut vorgelegt werden.");
      delivery.revision+=1;
      delivery.description=command.description;
      delivery.status="pending";
      delivery.reviewNote="";
      log(delivery.projectId,"Neue Version eingereicht: "+delivery.title);
      break;
    }
    case "milestone.toggle": {
      requireManager();
      const milestone=next.milestones.find(m=>m.id===command.milestoneId) ?? fail("not_found","Meilenstein nicht gefunden.");
      activeProject(milestone.projectId);
      if(milestone.done===command.done) return fail("conflict","Status ist bereits gesetzt.");
      milestone.done=command.done;
      log(milestone.projectId,(command.done?"Meilenstein abgeschlossen: ":"Meilenstein wieder geöffnet: ")+milestone.title);
      break;
    }
  }
  next.version+=1;
  return next;
}

export function getMetrics(workspace: Workspace, projectId?: string) {
  const inProject = <T extends {projectId:string}>(values:T[])=>projectId?values.filter(v=>v.projectId===projectId):values;
  const milestones=inProject(workspace.milestones);
  const requests=inProject(workspace.requests);
  const deliveries=inProject(workspace.deliverables);
  return {
    activeProjects:workspace.projects.filter(p=>p.status==="active"&&(!projectId||p.id===projectId)).length,
    openRequests:requests.filter(r=>r.status!=="resolved").length,
    pendingReviews:deliveries.filter(d=>d.status==="pending").length,
    completeMilestones:milestones.filter(m=>m.done).length,
    totalMilestones:milestones.length,
    progress:milestones.length?Math.round(milestones.filter(m=>m.done).length/milestones.length*100):0,
  };
}
