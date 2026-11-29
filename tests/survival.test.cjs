const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { after, before, test } = require('node:test');
const { chromium, devices } = require('playwright');

const url = 'http://127.0.0.1:4173';
let server;
let browser;

before(async () => {
  server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1', '--directory', 'build'], {
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  let serverError;
  server.once('error', (error) => { serverError = error; });
  for (let attempt = 0; attempt < 50; attempt++) {
    if (serverError) throw serverError;
    assert.equal(server.exitCode, null, 'Le serveur du jeu a quitté prématurément');
    const response = await fetch(url).catch(() => null);
    if (response?.ok) {
      browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
      return;
    }
    await delay(100);
  }
  assert.fail('Le serveur du jeu ne répond pas');
});

after(async () => {
  try {
    await browser?.close();
  } finally {
    server?.kill();
  }
});

for (const [name, options] of [
  ['ordinateur', { viewport: { width: 1280, height: 800 } }],
  ['mobile en portrait', devices['Pixel 7']],
]) {
  test(`Survie : lancer une partie à la Ferme sur ${name}`, { timeout: 60_000 }, async () => {
    const page = await browser.newPage({ ...options, locale: 'fr-FR' });
    page.setDefaultTimeout(15_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      assert.equal(await page.title(), 'Cinderdelve');
      await page.getByRole('button', { name: /touche l'écran pour entrer/ }).click();
      await page.getByRole('button', { name: 'Passer', exact: true }).click();
      await page.getByRole('button', { name: /^Mode Survie/ }).click();
      await page.locator('.hp-card:not(.locked)').first().click();
      await page.getByRole('button', { name: 'Choisir', exact: true }).click();
      await page.getByRole('button', { name: /^Ferme/ }).click();
      await page.locator('body.surv #cv').waitFor();
      await page.locator('#home').waitFor({ state: 'hidden' });
      assert.deepEqual(errors, [], 'Erreurs JavaScript pendant le lancement');
    } finally {
      await page.close();
    }
  });
}
