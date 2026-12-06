#!/usr/bin/env node
/* End-to-end smoke test in a real (headless) browser.

     node tests/e2e.js [--shots DIR]

   Serves the app on a local port, walks through onboarding, logs habits, water
   and weigh-ins, earns and claims a reward, checks everything survives a reload
   and an offline reload (service worker), round-trips export → import, checks
   weight hiding, keyboard navigation, and fails on any console error.
   Needs Playwright (set PW_CHROMIUM=/path/to/chromium if its browser is elsewhere). */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright')); }

const ROOT = path.resolve(__dirname, '..');
const shotsIdx = process.argv.indexOf('--shots');
const shots = shotsIdx > 0 ? path.resolve(process.argv[shotsIdx + 1]) : null;
const fails = [];
const ok = (c, m) => { if (!c) { fails.push(m); console.log('  ✖ ' + m); } else console.log('  ✓ ' + m); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const opts = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
  const browser = await chromium.launch(opts);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', x => errors.push(String(x)));
  const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png'), fullPage: false }); };
  const S = () => page.evaluate(() => window.P150.state);
  const openAcc = id => page.evaluate(id => { const d = document.querySelector(`details[data-acc=${id}]`); if (!d.open) d.open = true; }, id);
  if (shots) fs.mkdirSync(shots, { recursive: true });

  console.log('Onboarding');
  await page.goto(url);
  await page.waitForSelector('.onb');
  ok(await page.locator('#tabbar').isHidden(), 'chrome hidden during onboarding');
  await shot('01-welcome');
  await page.click('text=Let’s begin');
  await page.click('text=Continue');                                   // units (lb / oz)
  ok(await page.inputValue('#onb-start') === '236', 'start weight prefilled with 236');
  await page.click('text=Continue');
  ok(await page.inputValue('#onb-goal') === '150', 'goal prefilled with 150');
  await page.click('text=Continue');
  await shot('02-habits');
  await page.click('text=Continue');
  await page.click('text=Start my journey');
  await page.waitForSelector('#tabbar:not([hidden])');
  let st = await S();
  ok(st.profile.onboarded && st.weights.length === 0, 'real profile created with no weigh-ins seeded');
  ok(st.rewards.filter(r => r.type === 'weight').length === 18, '18 weight milestones generated');

  console.log('Today');
  await page.waitForTimeout(3300); // let the welcome toast clear
  await shot('03-today');
  await page.click('[data-act=habit][data-id=protein]');
  await page.click('[data-act=water]'); await page.click('[data-act=water]');
  await page.click('[data-act=waterUndo]');
  st = await S();
  ok(st.water.length === 1, 'water add ×2 then undo leaves one entry');
  ok(Object.values(st.habitLogs).filter(l => l.completed).length === 1, 'habit check saved');
  await page.click('[data-act=habit][data-id=protein]'); await page.click('[data-act=habit][data-id=protein]'); // off, on again
  st = await S();
  ok(page.evaluate && (await page.evaluate(() => P150.C.consistencyCounts(P150.state).habit)) === 1, 'toggling on one date counts one habit day');
  await page.reload(); await page.waitForSelector('#tabbar:not([hidden])');
  st = await S();
  ok(st.water.length === 1 && st.habitLogs[Object.keys(st.habitLogs)[0]].completed, 'reload keeps water and habits');

  console.log('Weigh-ins and rewards');
  const logWeight = async (val, daysAgo) => {
    await page.click('#q-weight');
    await page.fill('.overlay input[name=weight]', String(val));
    const d = await page.evaluate(n => P150.C.addDays(P150.C.localDate(), -n), daysAgo);
    await page.fill('.overlay input[name=date]', d);
    await page.click('.overlay button:has-text("Save")');
  };
  await logWeight(234.2, 2); await logWeight(233.8, 1);
  ok((await page.locator('.celebrate').count()) === 0, 'no reward from fewer than three weigh-ins');
  await logWeight(233.4, 0);
  await page.waitForSelector('.celebrate');
  ok(true, 'milestone celebrated after three weigh-ins in a week');
  await shot('04-celebrate');
  await page.click('.celebrate [data-act=claim]');
  st = await S();
  ok(st.rewards.find(r => r.id === 'w-2').status === 'claimed', 'reward claimed');
  // duplicate guard
  await page.click('#q-weight'); await page.fill('.overlay input[name=weight]', '233.4'); await page.click('.overlay button:has-text("Save")');
  ok(await page.locator('text=double tap').count() === 1, 'duplicate weigh-in is caught');
  await page.click('[data-act=dupChoice][data-v=cancel]');
  // fluctuation upward never revokes
  await logWeight(239, 0); await page.click('[data-act=dupChoice][data-v=replace]');
  await page.waitForTimeout(100);
  st = await S();
  ok(st.weights.length === 3 && st.rewards.find(r => r.id === 'w-2').status === 'claimed', 'replacing with a higher weight keeps the claimed reward');

  console.log('Tabs');
  for (const t of ['Journey', 'Rewards', 'Insights', 'Settings', 'Today']) {
    await page.click(`#tabbar >> text=${t}`);
    ok((await page.locator('#app h1').count()) >= 1, `${t} renders`);
    await shot('05-' + t.toLowerCase());
  }
  await page.click('#tabbar >> text=Journey');
  ok(await page.locator('.tile').count() > 10 && await page.locator('.tile').count() < 86, 'pound board renders a virtualized window of tiles');
  for (const v of ['chart', 'log', 'wins']) { await page.click(`[data-act=sub][data-v=${v}]`); await shot('06-journey-' + v); }
  await page.click('[data-act=sub][data-v=chart]');
  ok(await page.locator('svg.chart').count() === 1, 'chart renders');

  console.log('Hide weight');
  await page.click('#tabbar >> text=Settings');
  await openAcc('privacy');
  await page.click('[data-path="profile.hideWeight"]');
  await page.click('#tabbar >> text=Today');
  const txt = await page.locator('#app').innerText();
  ok(!/\d{3}\.\d (lb|kg)/.test(txt) && txt.includes('•••'), 'weights masked on Today');
  await page.click('#tabbar >> text=Rewards');
  ok(!/\d{3}\.\d (lb|kg)/.test(await page.locator('#app').innerText()), 'weights masked on Rewards');
  await page.click('#tabbar >> text=Journey'); await page.click('[data-act=sub][data-v=chart]');
  ok(await page.locator('svg.chart').count() === 0, 'chart hidden when weight is hidden');
  await page.click('#tabbar >> text=Settings'); await openAcc('privacy');
  await page.click('[data-path="profile.pauseWeight"]');
  ok(await page.locator('#q-weight').isHidden(), 'pausing weight hides the Log weight action');
  await page.click('[data-path="profile.pauseWeight"]'); await page.click('[data-path="profile.hideWeight"]');

  console.log('Craving support');
  await page.click('.q-crave');
  await page.click('[data-act=craveType][data-v=sweet]');
  const crave = await page.locator('.overlay').innerText();
  ok(/without guilt/i.test(crave) && !/skip (a |your )?meal|fast(ing)?\b|burn it off/i.test(crave.replace(/never need to skip a meal/i, '')), 'sweet response is guilt-free with no restriction advice');
  await page.click('summary:has-text("journal")');
  await page.fill('.overlay input[name=trigger]', 'After dinner');
  await page.click('.overlay button:has-text("Save note")');
  ok((await S()).journal.length === 1, 'journal entry saved');

  console.log('Keyboard');
  await page.keyboard.press('Escape');
  await page.focus('#tabbar button[data-tab=insights]');
  await page.keyboard.press('Enter');
  ok(await page.locator('#tabbar [aria-current=page]').innerText() === 'Insights', 'tabs work from the keyboard');
  await page.click('.q-crave');
  await page.keyboard.press('Escape');
  ok(await page.locator('.overlay').count() === 0, 'Escape closes dialogs');

  console.log('Export / import');
  await page.click('#tabbar >> text=Settings');
  await openAcc('data');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Export full backup')]);
  const file = path.join(os.tmpdir(), 'p150-e2e-backup.json');
  await dl.saveAs(file);
  const before = await S();
  await page.evaluate(() => { const s = P150.state; s.weights = []; localStorage.setItem('p150:data', JSON.stringify(s)); });
  await page.reload(); await page.waitForSelector('#tabbar:not([hidden])');
  ok((await S()).weights.length === 0, 'data cleared before import');
  await page.click('#tabbar >> text=Settings'); await openAcc('data');
  await page.setInputFiles('input[data-change=import]', file);
  await page.click('text=Replace with backup');
  const after = await S();
  ok(JSON.stringify(after.weights) === JSON.stringify(before.weights) && JSON.stringify(after.rewards) === JSON.stringify(before.rewards), 'import restores the exported data exactly');
  await page.setInputFiles('input[data-change=import]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"nope"}') });
  ok(await page.locator('text=not a Project 150 backup').count() === 1, 'invalid import is rejected');
  await page.keyboard.press('Escape');

  console.log('Offline');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); await page.waitForTimeout(400); // let the worker control the page
  await ctx.setOffline(true);
  await page.reload(); await page.waitForSelector('#tabbar:not([hidden])', { timeout: 5000 }).catch(() => {});
  ok((await page.locator('#tabbar button').count()) === 5 && (await S()).weights.length === 3, 'app and data load offline');
  await ctx.setOffline(false);

  console.log('Version');
  await page.click('#tabbar >> text=Settings'); await openAcc('about');
  const ver = await page.evaluate(() => window.APP_VERSION.version);
  ok(/^\d+\.\d+\.\d+$/.test(ver) && (await page.locator('.vnum').innerText()) === ver, 'version shown in Settings');
  ok((await page.evaluate(() => caches.keys())).includes('p150-' + ver), 'offline cache is named after the version');
  await page.evaluate(() => localStorage.setItem('p150:seenVersion', '0.9.0'));
  await page.reload(); await page.waitForSelector('text=Updated to ' + ver, { timeout: 3000 }).catch(() => {});
  ok(await page.locator('text=Updated to ' + ver).count() === 1, '“What’s new” appears once after an update');
  await page.keyboard.press('Escape');
  await page.reload(); await page.waitForTimeout(900);
  ok(await page.locator('text=Updated to ' + ver).count() === 0, '…and not again');

  console.log('Demo mode');
  await page.click('#tabbar >> text=Settings'); await openAcc('demo');
  await page.click('text=Explore demo data');
  ok(await page.locator('.demo-banner').count() === 1 && (await S()).weights.length > 10, 'demo data is clearly labelled');
  await shot('07-demo-today');
  await page.click('#tabbar >> text=Journey'); await shot('08-demo-board');
  await page.click('[data-act=sub][data-v=chart]'); await shot('09-demo-chart');
  await page.click('#tabbar >> text=Rewards'); await shot('10-demo-rewards');
  await page.click('#tabbar >> text=Insights'); await shot('11-demo-insights');
  await page.evaluate(() => { P150.state.profile.theme = 'dark'; P150.render(); });
  await page.click('#tabbar >> text=Today'); await shot('12-demo-dark');
  await page.click('.demo-banner button');
  ok((await S()).weights.length === 3, 'exiting demo returns to the untouched real profile');

  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await browser.close(); server.close();
  console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nAll checks passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
