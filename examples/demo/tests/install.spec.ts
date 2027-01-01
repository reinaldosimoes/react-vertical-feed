import { expect, test } from '@playwright/test';

test('opens and dismisses installation help from the keyboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  const install = page.getByRole('button', { name: 'Install' });
  await install.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'React Vertical Feed' });
  await dialog.getByRole('button', { name: 'Copy command' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'npm install react-vertical-feed'
  );
  await page.keyboard.press('Escape');
  await expect(install).toBeFocused();
});

test('offers manual copy on a phone and opens the working example', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('./');
  await page.getByRole('button', { name: 'Install' }).click();
  await page.getByRole('button', { name: 'Copy command' }).click();
  const command = page.getByLabel('Install command');
  await expect(command).toBeFocused();
  expect(await command.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const selection = await command.evaluate((el: HTMLInputElement) =>
    el.value.slice(el.selectionStart!, el.selectionEnd!)
  );
  expect(selection).toEqual('npm install react-vertical-feed');
  await page.getByRole('link', { name: 'Run the two-video example' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  const first = page.locator('video').first();
  await expect.poll(() => first.evaluate(el => el.readyState)).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole('link', { name: 'View source' })).toHaveAttribute(
    'href',
    /examples\/demo\/src\/starter\.tsx$/
  );
});
