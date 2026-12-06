import { test, expect } from "@playwright/test";
import { demoScenarios } from "../../src/data/demo-conversations";

const discoveryId="83c8791f-e3c4-4142-bd0e-18b03edf3fd5";
const contextId="d9158d17-ac26-44ea-9b6d-f1ee64441968";
const runId="bc21c424-4d82-4a75-9d55-8d2f2932b997";
const scenario=demoScenarios[0];
const profile={...scenario.guide.scenarioSnapshot.profile,
  actions:[{id:"read",label:"Read repositories",sourceIds:[scenario.guide.sources[0].id]}],
  questions:[{id:"policy",title:"Do customer organizations restrict access?",why:"This synthetic choice tests question continuity.",options:[{id:"yes",label:"Yes, approval is needed"},{id:"no",label:"No restrictions"}],when:[{field:"audience",values:["external"]}],sourceIds:[scenario.guide.sources[0].id]}],
};

test("live flow uses one input, retains decisions and reconnects without a second submission",async({page})=>{
  const requests:{url:string;body:Record<string,unknown>}[]=[];
  await page.route("**/api/**",route=>route.abort());
  await page.route("**/api/discoveries",async route=>{
    requests.push({url:"discovery",body:route.request().postDataJSON()});
    await route.fulfill({json:{id:discoveryId,status:"complete",result:{candidates:[scenario.provider],proposedTask:"Read repository activity"}}});
  });
  await page.route("**/api/provider-contexts",route=>route.fulfill({json:{id:contextId,status:"complete",result:profile}}));
  let attempts=0;
  await page.route("**/api/runs",async route=>{
    const body=route.request().postDataJSON();requests.push({url:"research",body});attempts++;
    if(attempts===1){await route.abort();return;}
    const guide={...scenario.guide,id:runId,reviewStatus:"demo",scenarioSnapshot:{contextId,profile,selection:{actions:body.actions,task:body.task,audience:body.audience,answers:body.answers}}};
    await route.fulfill({json:{id:runId,url:`/guides/${runId}`,status:"partial",guide}});
  });
  await page.goto("/");
  const field=page.getByRole("textbox",{name:"Message composioauth"});
  await field.fill("github.com — keep this exact original text");
  test.skip(await page.getByRole("button",{name:"Send message"}).isDisabled(),"The local server needs generation configuration; all requests are intercepted.");
  await page.getByRole("button",{name:"Send message"}).click();
  await expect(page.locator("textarea")).toHaveCount(1);
  await page.getByRole("button",{name:"Confirm app"}).click();
  await expect(field).toHaveValue("Read repository activity");
  await field.fill("Summarize changes for each customer");
  await page.getByRole("button",{name:"Ask about this step",exact:true}).click();
  await field.fill("Keep this separate question draft");
  await page.getByRole("button",{name:"Back to description"}).click();
  await expect(field).toHaveValue("Summarize changes for each customer");
  await page.getByRole("button",{name:"Use description"}).click();
  await expect(field).toHaveValue("Keep this separate question draft");
  await page.getByRole("button",{name:"External customers",exact:true}).click();
  await page.getByRole("button",{name:"No restrictions",exact:true}).click();
  await page.getByRole("button",{name:"Research this setup"}).click();
  await expect(page.getByRole("alert")).toContainText("Connection interrupted");
  await page.getByRole("button",{name:"Reconnect",exact:true}).click();
  await expect(page.getByRole("heading",{name:"GitHub setup guide",exact:true})).toBeVisible();
  await expect(page.getByText("github.com — keep this exact original text",{exact:true})).toBeVisible();
  await expect(page.getByText("No restrictions",{exact:true})).toBeVisible();
  await expect(page.getByText("What your agent will do",{exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Your setup, step by step"})).toBeVisible();
  const research=requests.filter(request=>request.url==="research");
  expect(research).toHaveLength(2);
  expect(research[0].body.idempotencyKey).toBe(research[1].body.idempotencyKey);
  expect(research[0].body.task).toBe("Summarize changes for each customer");
  expect(requests.filter(request=>request.url==="discovery")).toHaveLength(1);
  await page.reload();
  await expect(field).toHaveValue("Keep this separate question draft");
  await expect(page.getByText("github.com — keep this exact original text",{exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"GitHub setup guide",exact:true})).toBeVisible();
});

test("keyboard controls, short viewport and 200 percent CSS zoom remain usable",async({page})=>{
  await page.setViewportSize({width:640,height:540});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  const demoButton=page.getByRole("button",{name:"Demo",exact:true});
  await expect(demoButton).toBeEnabled();
  await demoButton.focus();
  await expect(demoButton).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("button",{name:/^Gmail /}).focus();await page.keyboard.press("Enter");
  await page.getByRole("button",{name:"Confirm app"}).focus();await page.keyboard.press("Enter");
  await expect(page.getByRole("heading",{name:"What should your agent do?"})).toBeVisible();
  await page.evaluate(()=>document.body.style.zoom="2");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  const composer=await page.getByRole("textbox",{name:"Message composioauth"}).boundingBox();
  expect(composer!.y).toBeGreaterThanOrEqual(0);expect(composer!.y+composer!.height).toBeLessThanOrEqual(540);
  await page.getByRole("button",{name:"Chat history"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Chat history"})).toBeFocused();
});
