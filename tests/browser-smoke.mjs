import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const browser=await chromium.launch({headless:true});
await mkdir("qa-screenshots",{recursive:true});
try{
 for(const width of [390,768,1024,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const failures=[];page.on("pageerror",error=>failures.push(error.message));
  await page.goto("http://127.0.0.1:8765/clientbridge-portal/",{waitUntil:"networkidle"});
  await page.getByRole("heading",{name:"Projektübersicht"}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(width===1440||width===390)await page.screenshot({path:"qa-screenshots/dashboard-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Neue Anfrage"}).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByLabel("Titel").fill("Testanfrage");
  await dialog.getByLabel("Beschreibung").fill("Eine neue Anfrage für den automatisierten Test.");
  await dialog.getByRole("button",{name:"Speichern",exact:true}).click();
  await page.getByRole("button",{name:"Testanfrage",exact:true}).waitFor();
  await page.getByRole("button",{name:"Testanfrage",exact:true}).click();
  await page.getByLabel("Kommentar hinzufügen").fill("Testkommentar");
  await page.getByRole("button",{name:"Kommentar speichern"}).click();
  await page.getByText("Testkommentar",{exact:true}).waitFor();
  await page.getByLabel("Demo-Rolle").selectOption("client");
  if(width<=760)await page.getByRole("button",{name:"Navigation umschalten"}).click();
  await page.getByRole("button",{name:/^Freigaben/}).click();
  await page.getByRole("button",{name:"Version prüfen"}).first().click();
  await page.getByRole("dialog").getByRole("button",{name:"Speichern",exact:true}).click();
  await page.getByRole("dialog").waitFor({state:"hidden"});
  await page.reload({waitUntil:"networkidle"});
  await page.getByRole("heading",{name:"Projektübersicht"}).waitFor();
  if(width<=760)await page.getByRole("button",{name:"Navigation umschalten"}).click();
  await page.getByRole("button",{name:"Anfragen",exact:true}).click();
  await page.getByRole("button",{name:"Testanfrage",exact:true}).waitFor();
  assert.deepEqual(failures,[]);
  console.log(width+"px: navigation, request, comment, review and persistence OK");
  await page.close();
 }
} finally {await browser.close();}
