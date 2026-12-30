import test from "node:test";
import assert from "node:assert/strict";
import { applyCommand, getMetrics, DomainError, parseCommand } from "../src/domain.ts";
import { createDemoWorkspace, demoActors } from "../src/seed.ts";
const now="2027-01-01T10:00:00Z";
const ids=()=>{let n=0;return ()=>"new-"+(++n)};
const run=(state:ReturnType<typeof createDemoWorkspace>,role:"client"|"manager",cmd:unknown,version=state.version)=>applyCommand(state,demoActors[role],cmd,version,now,ids());
const error=(code:DomainError["code"])=>(e:unknown)=>e instanceof DomainError&&e.code===code;

test("create request, audit and immutable input",()=>{
 const initial=createDemoWorkspace();
 const next=run(initial,"client",{type:"request.create",projectId:"atlas-web",title:"Neue Anfrage",description:"Konkrete technische Anfrage",priority:"high"});
 assert.equal(next.requests.length,initial.requests.length+1);
 assert.equal(next.version,2);assert.equal(next.activity[0].actor,"Robin Klein");assert.equal(initial.version,1);
});
test("cross-tenant access rejected",()=>{
 const initial=createDemoWorkspace();
 assert.throws(()=>applyCommand(initial,{...demoActors.manager,tenantId:"another"}, {type:"milestone.toggle",milestoneId:"m3",done:true},1,now,ids()),error("forbidden"));
});
test("client cannot change milestones or request status",()=>{
 const initial=createDemoWorkspace();
 assert.throws(()=>run(initial,"client",{type:"milestone.toggle",milestoneId:"m3",done:true}),error("forbidden"));
 assert.throws(()=>run(initial,"client",{type:"request.status",requestId:"r2",status:"in_progress"}),error("forbidden"));
});
test("manager cannot approve a deliverable",()=>{
 assert.throws(()=>run(createDemoWorkspace(),"manager",{type:"deliverable.review",deliverableId:"d1",decision:"approved",note:""}),error("forbidden"));
});
test("review and revision state transitions",()=>{
 const initial=createDemoWorkspace();
 const reviewed=run(initial,"client",{type:"deliverable.review",deliverableId:"d1",decision:"changes_requested",note:"Bitte mobil prüfen"});
 assert.equal(reviewed.deliverables[0].status,"changes_requested");
 const next=run(reviewed,"manager",{type:"deliverable.resubmit",deliverableId:"d1",description:"Mobilansicht verbessert"});
 assert.equal(next.deliverables[0].revision,3);
 assert.equal(next.deliverables[0].status,"pending");
 const approved=run(next,"client",{type:"deliverable.review",deliverableId:"d1",decision:"approved",note:""});
 assert.equal(approved.deliverables[0].status,"approved");
 assert.throws(()=>run(approved,"client",{type:"deliverable.review",deliverableId:"d1",decision:"approved",note:""}),error("conflict"));
});
test("optimistic locking rejects stale writes",()=>{
 assert.throws(()=>run(createDemoWorkspace(),"manager",{type:"milestone.toggle",milestoneId:"m3",done:true},0),error("conflict"));
});
test("validation and missing resources",()=>{
 assert.throws(()=>parseCommand({type:"request.create",projectId:"atlas-web",title:"x",description:"xx",priority:"invalid"}),error("invalid"));
 assert.throws(()=>run(createDemoWorkspace(),"manager",{type:"milestone.toggle",milestoneId:"missing",done:true}),error("not_found"));
 assert.throws(()=>parseCommand({type:"deliverable.review",deliverableId:"d1",decision:"changes_requested",note:""}),error("invalid"));
});
test("request state machine and comments",()=>{
 const initial=createDemoWorkspace();
 assert.throws(()=>run(initial,"manager",{type:"request.status",requestId:"r2",status:"resolved"}),error("conflict"));
 const next=run(initial,"manager",{type:"request.status",requestId:"r2",status:"in_progress"});
 const resolved=run(next,"manager",{type:"request.status",requestId:"r2",status:"resolved"});
 assert.equal(resolved.requests.find(r=>r.id==="r2")?.status,"resolved");
 const commented=run(resolved,"client",{type:"request.comment",requestId:"r2",body:"Vielen Dank"});
 assert.equal(commented.comments.at(-1)?.body,"Vielen Dank");
});
test("metrics are derived from actual state",()=>{
 const initial=createDemoWorkspace();
 assert.deepEqual(getMetrics(initial,"atlas-web"),{activeProjects:1,openRequests:1,pendingReviews:1,completeMilestones:2,totalMilestones:4,progress:50});
 const next=run(initial,"manager",{type:"milestone.toggle",milestoneId:"m3",done:true});
 assert.equal(getMetrics(next,"atlas-web").progress,75);
});
