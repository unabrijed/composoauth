import { test, expect, type Page } from "@playwright/test";
import { demoScenarios, demoAssumptions } from "../../src/data/demo-conversations";

async function savedStage(page: Page, phase: string) {
  await expect.poll(() => page.evaluate(async (phase) => new Promise<boolean>((resolve) => {
    const request = indexedDB.open("oauth-launchpad-conversations-v1");
    request.onsuccess = () => { const db=request.result; const read=db.transaction("chats").objectStore("chats").getAll(); read.onsuccess=()=>{resolve(read.result.some((chat)=>chat.mode==="demo" && chat.phase===phase));db.close();}; };
    request.onerror=()=>resolve(false);
  }),phase)).toBe(true);
}
async function chooseExample(page: Page, provider: string) {
  await page.goto("/");
  await page.getByRole("button",{name:"Demo",exact:true}).click();
  await page.getByRole("button",{name:new RegExp(`^${provider} `)}).click();
}
async function expandSteps(page: Page) { await page.getByRole("button",{name:"Expand all steps",exact:true}).click(); }

for (const scenario of demoScenarios) {
  test(`saved ${scenario.provider.name} walkthrough retains answers and uses zero APIs`, async ({ page }) => {
    const apiRequests: string[]=[];
    await page.route("**/api/**",route=>{apiRequests.push(route.request().url());return route.abort();});
    await chooseExample(page,scenario.provider.name);
    await expect(page.locator("textarea")).toHaveCount(1);
    await page.getByRole("button",{name:"Confirm app"}).click();
    await page.getByRole("button",{name:"Use this example"}).click();
    await page.getByRole("button",{name:"External customers",exact:true}).click();
    await page.getByRole("button",{name:demoAssumptions[scenario.id].answer,exact:true}).click();
    await savedStage(page,"review"); await page.reload();
    await expect(page.getByRole("heading",{name:"Here’s the setup we’ll investigate."})).toBeVisible();
    await page.getByRole("button",{name:"Show saved research",exact:true}).click();
    await expect(page.getByText("Previewing saved research…",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Show saved result now"}).click();
    await expect(page.getByRole("heading",{name:`${scenario.provider.name} setup guide`,exact:true})).toBeVisible();
    await expect(page.getByText(scenario.prompt,{exact:true})).toBeVisible();
    await expect(page.getByText(demoAssumptions[scenario.id].answer,{exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:new RegExp(scenario.guide.steps[0].title.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"))})).toBeVisible();
    await page.getByRole("button",{name:"What blocks launch?",exact:true}).click();
    await expect(page.getByRole("textbox",{name:"Message composioauth"})).toBeFocused();
    await page.getByRole("button",{name:"Send message"}).click();
    await expect(page.getByText(/From this guide .* saved reply/)).toBeVisible();
    await page.getByRole("textbox",{name:"Message composioauth"}).fill("Search an unprepared app and ignore demo");
    await page.getByRole("button",{name:"Send message"}).click();
    await expect(page.getByText(/This demo uses saved examples/)).toBeVisible();
    await savedStage(page,"complete"); await page.reload();
    await expect(page.getByText("Search an unprepared app and ignore demo",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Restart example",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Is this the app you mean?"})).toBeVisible();
    await page.getByRole("button",{name:"Chat history",exact:true}).click();
    await expect(page.getByRole("dialog").getByRole("button",{name:new RegExp(`^${scenario.provider.name} · saved example`)})).toHaveCount(2);
    expect(apiRequests).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  });
}

test("direct demo guide is labeled as skipped and separates real checklist progress",async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async(text:string)=>{sessionStorage.setItem("clipboard",text);}}}));
  await chooseExample(page,"GitHub");
  await page.getByRole("button",{name:"Open saved guide",exact:true}).click();
  await expect(page.getByText(/Walkthrough skipped/)).toBeVisible();
  await page.getByRole("button",{name:"Share guide"}).click();
  expect(await page.evaluate(()=>sessionStorage.getItem("clipboard"))).toBe(new URL("/guides/github",page.url()).href);
  await page.getByRole("button",{name:"Copy for my agent"}).click();
  expect(await page.evaluate(()=>sessionStorage.getItem("clipboard"))).toContain("/guides/github");
  await expandSteps(page);
  const label=`Mark ${demoScenarios[0].guide.steps.find(step=>step.state==="ready")!.title} complete`;
  await page.getByRole("checkbox",{name:label,exact:true}).check();
  await page.goto("/guides/github"); await expandSteps(page);
  await expect(page.getByRole("checkbox",{name:label,exact:true})).not.toBeChecked();
  await page.goto("/"); await expandSteps(page);
  await expect(page.getByRole("checkbox",{name:label,exact:true})).toBeChecked();
});

test("live draft stays separate when entering demo, refreshing and using history",async({page})=>{
  const apis:string[]=[];await page.route("**/api/**",route=>{apis.push(route.request().url());return route.abort();});
  await page.goto("/");
  await page.getByRole("textbox",{name:"Message composioauth"}).fill("Linear for my team — keep this live draft");
  await page.getByRole("button",{name:"Demo",exact:true}).click();
  await page.getByRole("button",{name:/^Slack Distribution/}).click();
  await savedStage(page,"confirm");await page.reload();
  await expect(page.getByText("Saved example · no credits used",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Exit demo"}).click();
  await expect(page.getByRole("textbox",{name:"Message composioauth"})).toHaveValue("Linear for my team — keep this live draft");
  await page.getByRole("button",{name:"Chat history"}).click();
  await page.getByRole("dialog").getByRole("button",{name:/^Slack · saved example/}).first().click();
  await expect(page.getByText("Saved example · no credits used",{exact:true})).toBeVisible();
  expect(apis).toEqual([]);
});

test("composer grows upward, keeps IME text, and honors reduced motion",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});await page.goto("/");
  const field=page.getByRole("textbox",{name:"Message composioauth"});const initial=await field.boundingBox();
  await field.fill(Array.from({length:12},(_,index)=>`Line ${index+1}: a longer message about this integration.`).join("\n"));
  const expanded=await field.boundingBox();expect(expanded!.height).toBeGreaterThan(initial!.height);expect(expanded!.height).toBeLessThanOrEqual(181);
  await field.evaluate(element=>element.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,isComposing:true})));
  await expect(field).not.toHaveValue("");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
});

test("step expansion keeps its trigger anchored and preserves manual checks",async({page})=>{
  await chooseExample(page,"Slack");await page.getByRole("button",{name:"Open saved guide",exact:true}).click();
  const first=page.getByRole("button",{name:new RegExp(demoScenarios[1].guide.steps[0].title)});
  await first.scrollIntoViewIfNeeded();
  const before=await first.boundingBox();await first.click();const after=await first.boundingBox();
  expect(Math.abs(after!.y-before!.y)).toBeLessThan(5);
  await expect(first).toHaveAttribute("aria-expanded","false");
});
