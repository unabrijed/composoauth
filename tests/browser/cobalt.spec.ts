import { test, expect } from '@playwright/test';
test('cobalt composition preserves one composer across demo and history', async ({ page }, testInfo) => {
  await page.goto('/');
  const field = page.getByRole('textbox', {name:'Message composioauth'});
  await expect(field).toBeEnabled();
  await field.evaluate(el => el.setAttribute('data-persistent-composer','true'));
  for (const width of [320,375,640,768,900,1280,1512]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.screenshot({path:testInfo.outputPath('hero.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Demo',exact:true}).click();
  await page.getByRole('button',{name:/^GitHub /}).click();
  await expect(field).toHaveAttribute('data-persistent-composer','true');
  await expect(page.getByRole('heading',{name:'Is this the app you mean?'})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('setup.png'),animations:'disabled'});
  await page.getByRole('button',{name:'Open saved guide',exact:true}).click();
  await expect(page.getByRole('heading',{name:'GitHub setup guide',exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('guide.png'),animations:'disabled'});
});

test('answered questions remain in the thread and the next question scrolls above the composer', async ({page}) => {
 await page.goto('/');
 await page.getByRole('button',{name:'Demo',exact:true}).click();
 await page.getByRole('button',{name:/^GitHub /}).click();
 await page.getByRole('button',{name:'Confirm app',exact:true}).click();
 await expect(page.getByRole('region',{name:'Previous setup question'}).getByText('Is this the app you mean?',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Use this example',exact:true}).click();
 const heading=page.getByRole('heading',{name:'Whose accounts will connect?',exact:true});
 await expect(heading).toBeVisible();
 await expect.poll(async()=>{const box=await heading.boundingBox();const composer=await page.getByRole('form',{name:'Conversation composer'}).boundingBox();return !!box && !!composer && box.y>=60 && box.y+box.height<composer.y;}).toBe(true);
 await expect(page.getByRole('region',{name:'Previous setup question'}).getByText('What should your agent do?',{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('region',{name:'Previous setup question'})).toHaveCount(2);
});
