import type { Actor, Workspace } from "./domain.ts";

export const demoActors: Record<Actor["role"], Actor> = {
  manager: {tenantId:"atlas",userId:"demo-manager",name:"Alex Weber",role:"manager"},
  client: {tenantId:"atlas",userId:"demo-client",name:"Robin Klein",role:"client"},
};

export function createDemoWorkspace(): Workspace {
  return {
    tenantId:"atlas",name:"Atlas Studio · Kundenbereich",version:1,
    projects:[
      {id:"atlas-web",name:"Website-Relaunch",description:"Neuer digitaler Auftritt mit einer klaren Nutzerführung und modularen Komponenten.",deadline:"2027-02-19",status:"active",owner:"Alex Weber"},
      {id:"atlas-portal",name:"Partnerportal",description:"Geschützter Arbeitsbereich für digitale Partnerprozesse und Anfragen.",deadline:"2027-03-05",status:"active",owner:"Alex Weber"},
      {id:"atlas-design",name:"Designsystem",description:"Einheitliche Komponenten, Tokens und Dokumentation.",deadline:"2027-01-15",status:"active",owner:"Robin Klein"},
    ],
    milestones:[
      {id:"m1",projectId:"atlas-web",title:"Anforderungen und Sitemap",due:"2026-12-18",done:true},
      {id:"m2",projectId:"atlas-web",title:"UI-Konzept und Komponenten",due:"2027-01-12",done:true},
      {id:"m3",projectId:"atlas-web",title:"Frontend-Implementierung",due:"2027-02-05",done:false},
      {id:"m4",projectId:"atlas-web",title:"Abnahme und Übergabe",due:"2027-02-19",done:false},
      {id:"m5",projectId:"atlas-portal",title:"API- und Datenmodell",due:"2027-01-20",done:false},
      {id:"m6",projectId:"atlas-portal",title:"Testumgebung",due:"2027-02-12",done:false},
      {id:"m7",projectId:"atlas-design",title:"Farben und Typografie",due:"2026-12-22",done:true},
      {id:"m8",projectId:"atlas-design",title:"Komponentendokumentation",due:"2027-01-15",done:false},
    ],
    deliverables:[
      {id:"d1",projectId:"atlas-web",title:"Desktop- und Mobile-Konzept",description:"Finale Wireframes und visuelle Richtung für Start- und Leistungsseiten.",revision:2,status:"pending",due:"2027-01-12",reviewNote:""},
      {id:"d2",projectId:"atlas-web",title:"Navigationsstruktur",description:"Seitenhierarchie und Menüführung für die neue Website.",revision:1,status:"approved",due:"2026-12-18",reviewNote:"Freigegeben für die Umsetzung."},
      {id:"d3",projectId:"atlas-design",title:"Komponentenbibliothek",description:"Interaktive Komponenten mit Varianten und Zuständen.",revision:1,status:"changes_requested",due:"2027-01-15",reviewNote:"Bitte die Fokuszustände und Kontraste überarbeiten."},
      {id:"d4",projectId:"atlas-portal",title:"API-Konzept",description:"Dokumentierte Datenmodelle, Rollen und Endpunkte.",revision:1,status:"pending",due:"2027-01-20",reviewNote:""},
    ],
    requests:[
      {id:"r1",projectId:"atlas-web",title:"Mehrsprachige Navigation prüfen",description:"Für die englische Version werden konsistente Menüs und URL-Strukturen benötigt.",priority:"high",status:"in_progress",createdBy:"Robin Klein",createdAt:"2026-12-28T10:00:00Z"},
      {id:"r2",projectId:"atlas-portal",title:"Rollen für Partner definieren",description:"Die Zugriffsrechte der verschiedenen Rollen sollen schriftlich bestätigt werden.",priority:"normal",status:"open",createdBy:"Alex Weber",createdAt:"2026-12-29T11:00:00Z"},
      {id:"r3",projectId:"atlas-web",title:"Kontrast im Kontaktbereich",description:"Die Sektion soll auch bei schwachem Umgebungslicht gut lesbar sein.",priority:"normal",status:"resolved",createdBy:"Robin Klein",createdAt:"2026-12-26T14:00:00Z"},
    ],
    comments:[{id:"c1",requestId:"r1",author:"Alex Weber",body:"Die URL-Struktur wird gemeinsam mit den Navigationselementen geprüft.",createdAt:"2026-12-29T09:00:00Z"}],
    activity:[
      {id:"a1",projectId:"atlas-web",actor:"Alex Weber",action:"Neue Version eingereicht: Desktop- und Mobile-Konzept",createdAt:"2026-12-29T12:00:00Z"},
      {id:"a2",projectId:"atlas-portal",actor:"Alex Weber",action:"Anfrage erstellt: Rollen für Partner definieren",createdAt:"2026-12-29T11:00:00Z"},
      {id:"a3",projectId:"atlas-design",actor:"Robin Klein",action:"Änderungen angefordert: Komponentenbibliothek",createdAt:"2026-12-28T15:00:00Z"},
    ],
  };
}
