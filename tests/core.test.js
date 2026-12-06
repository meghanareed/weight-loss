// Unit tests for milestone, habit, trend and data logic.  Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

const T = '2026-12-06';
const fresh = (o) => C.createProfileState(Object.assign({ startLb: 236, goalLb: 150, units: 'lb' }, o || {}));
function withWeights(s, list) { // list of [daysAgo, lb]
  list.forEach(([ago, lb]) => { s = C.addWeight(s, { date: C.addDays(T, -ago), valueLb: lb }); });
  return s;
}
const reward = (s, id) => s.rewards.find(r => r.id === id);

test('default weight rewards match the spec table for 236 → 150', () => {
  const w = fresh().rewards.filter(r => r.type === 'weight').map(r => r.threshold);
  assert.deepEqual(w, [234, 231, 226, 221, 216, 211, 206, 200, 195, 190, 185, 180, 175, 170, 165, 160, 155, 150]);
  assert.equal(reward(fresh(), 'w-goal').title, 'Nintendo Switch 2');
});

test('weight rewards recalculate from a different starting weight', () => {
  const w = fresh({ startLb: 200, goalLb: 160 }).rewards.filter(r => r.type === 'weight');
  assert.equal(w[0].threshold, 198);
  assert.equal(w[w.length - 1].threshold, 160);
  assert.ok(w.every(r => r.threshold >= 160 && r.threshold < 200));
});

test('equal and reversed goals are handled gracefully', () => {
  assert.equal(fresh({ startLb: 180, goalLb: 180 }).rewards.filter(r => r.type === 'weight').length, 0);
  assert.equal(C.progress(180, 180, 181), 1);
  const up = fresh({ startLb: 120, goalLb: 130 });
  assert.equal(reward(up, 'w-2').threshold, 122);
  assert.equal(C.progress(120, 130, 125), 0.5);
  assert.deepEqual(C.poundTiles(120, 123), [121, 122, 123]);
});

test('progress is clamped to 0..1', () => {
  assert.equal(C.progress(236, 150, 193), 0.5);
  assert.equal(C.progress(236, 150, 240), 0);
  assert.equal(C.progress(236, 150, 140), 1);
  assert.equal(C.progress(236, 150, null), null);
});

test('one tile per whole pound between start and goal', () => {
  const t = C.poundTiles(236, 150);
  assert.equal(t.length, 86);
  assert.equal(t[0], 235);
  assert.equal(t[t.length - 1], 150);
  assert.equal(C.poundTiles(236.4, 150).length, 87);
});

test('trend needs at least three measurements in seven days', () => {
  let s = withWeights(fresh(), [[0, 230], [3, 232]]);
  assert.equal(C.trendAt(s.weights, T), null);
  assert.equal(C.currentStatus(s.weights, T).kind, 'latest');
  s = withWeights(s, [[5, 234]]);
  assert.equal(C.trendAt(s.weights, T).value, 232);
  assert.equal(C.currentStatus(s.weights, T).kind, 'trend');
  // an entry 8 days ago is outside the window
  const s2 = withWeights(fresh(), [[0, 230], [3, 232], [8, 234]]);
  assert.equal(C.trendAt(s2.weights, T), null);
});

test('trend series leaves missing dates as gaps', () => {
  const s = withWeights(fresh(), [[20, 236], [19, 235], [18, 235], [2, 233]]);
  const series = C.trendSeries(s.weights, T);
  assert.equal(series[0].date, C.addDays(T, -20));
  assert.equal(series.find(p => p.date === C.addDays(T, -10)).raw, null);
  assert.equal(series.find(p => p.date === C.addDays(T, -10)).value, null);
});

test('weight milestones confirm only from a 3-measurement 7-day average', () => {
  let s = withWeights(fresh(), [[0, 233]]); // a single low reading
  assert.equal(C.evaluateRewards(s, T).state.rewards.find(r => r.id === 'w-2').status, 'locked');
  s = withWeights(s, [[1, 233.5], [2, 234]]);
  const ev = C.evaluateRewards(s, T);
  assert.equal(reward(ev.state, 'w-2').status, 'available');
  assert.equal(reward(ev.state, 'w-2').earnedVia, 'trend');
  assert.equal(reward(ev.state, 'w-5').status, 'locked');
  assert.deepEqual(ev.newly, ['w-2']);
});

test('milestone evaluation is idempotent', () => {
  const s = withWeights(fresh(), [[0, 233], [1, 233.5], [2, 234]]);
  const a = C.evaluateRewards(s, T);
  const b = C.evaluateRewards(a.state, T);
  assert.deepEqual(b.newly, []);
  assert.deepEqual(b.state.rewards, a.state.rewards);
});

test('weight fluctuation never revokes a claimed or earned reward', () => {
  let s = withWeights(fresh(), [[10, 233], [11, 233.5], [12, 234]]);
  s = C.evaluateRewards(s, T).state;
  s = C.setRewardStatus(s, 'w-2', 'claimed', T);
  s = withWeights(s, [[0, 239], [1, 240], [2, 241]]); // back up
  const ev = C.evaluateRewards(s, T).state;
  assert.equal(reward(ev, 'w-2').status, 'claimed');
  assert.equal(reward(ev, 'w-2').claimedAt, T);
});

test('user can confirm a sustained milestone without frequent weighing', () => {
  const s = C.confirmMilestone(fresh(), 'w-5', T);
  assert.equal(reward(s, 'w-5').status, 'available');
  assert.equal(reward(s, 'w-5').earnedVia, 'user');
});

test('a missed day does not reset cumulative achievements', () => {
  let s = fresh();
  for (let i = 0; i < 10; i++) if (i !== 4) s = C.setHabit(s, 'food', C.addDays(T, -i), true);
  assert.equal(C.consistencyCounts(s).food, 9);
  s = C.evaluateRewards(s, T).state;
  assert.equal(reward(s, 'c-food7').status, 'available');
});

test('repeated logging on one date does not double-count', () => {
  let s = fresh();
  for (let k = 0; k < 5; k++) s = C.setHabit(s, 'food', T, true);
  s = C.setHabit(s, 'move', T, true);
  for (let k = 0; k < 20; k++) s = C.addWater(s, T, 500);
  const c = C.consistencyCounts(s);
  assert.equal(c.food, 1);
  assert.equal(c.habit, 1);
  assert.equal(c.water, 1);
  assert.equal(c.tracking, 1);
  assert.equal(Object.keys(s.habitLogs).length, 2);
});

test('habit day threshold is editable', () => {
  let s = fresh();
  s = C.setHabit(s, 'food', T, true);
  assert.equal(C.consistencyCounts(s).habit, 1);
  s.prefs.habitDayMin = 2;
  assert.equal(C.consistencyCounts(s).habit, 0);
  s = C.setHabit(s, 'move', T, true);
  assert.equal(C.consistencyCounts(s).habit, 1);
});

test('unchecking a habit removes that day from counts', () => {
  let s = C.setHabit(fresh(), 'food', T, true);
  s = C.setHabit(s, 'food', T, false);
  assert.equal(C.consistencyCounts(s).food, 0);
});

test('water: totals, undo, unit conversion and local-date rollover', () => {
  let s = fresh();
  s = C.addWater(s, T, 237, '2026-12-06T10:00:00.000Z');
  s = C.addWater(s, T, 500, '2026-12-06T11:00:00.000Z');
  s = C.addWater(s, C.addDays(T, 1), 300, '2026-12-07T00:05:00.000Z');
  assert.equal(C.waterTotal(s, T), 737);
  assert.equal(C.waterTotal(s, C.addDays(T, 1)), 300);
  s = C.undoWater(s, T);
  assert.equal(C.waterTotal(s, T), 237);
  assert.equal(C.waterTotal(s, C.addDays(T, 1)), 300, 'undo only touches the given day');
  assert.equal(C.fmtWater(C.toMl(8, 'oz'), 'oz'), '8 oz');
  assert.equal(C.fmtWater(C.toMl(1, 'cup'), 'cup'), '1 cup');
  assert.equal(Math.round(C.fromMl(1000, 'oz') * 10) / 10, 33.8);
  // local date of a late-night timestamp
  assert.equal(C.localDate(new Date(2026, 11, 6, 23, 59)), '2026-12-06');
  assert.equal(C.localDate(new Date(2026, 11, 7, 0, 1)), '2026-12-07');
});

test('reaching the water goal counts as the water habit', () => {
  let s = fresh();
  s.prefs.waterGoalMl = 1000;
  s = C.addWater(s, T, 999);
  assert.equal(C.habitDone(s, C.habitByKind(s, 'water'), T), false);
  s = C.addWater(s, T, 1);
  assert.equal(C.habitDone(s, C.habitByKind(s, 'water'), T), true);
});

test('weight units convert for display only', () => {
  assert.equal(C.fmtWeight(220.462262, 'kg'), '100.0 kg');
  assert.equal(C.fmtWeight(150, 'lb'), '150.0 lb');
  assert.ok(Math.abs(C.toLb(100, 'kg') - 220.462262) < 1e-6);
});

test('duplicate detection finds same-date entries', () => {
  const s = withWeights(fresh(), [[0, 230.2]]);
  assert.equal(C.findDuplicates(s.weights, T).length, 1);
  assert.equal(C.findDuplicates(s.weights, T, 230.2).length, 1);
  assert.equal(C.findDuplicates(s.weights, T, 231).length, 0);
  assert.equal(C.findDuplicates(s.weights, C.addDays(T, -1)).length, 0);
});

test('changing start/goal previews changes and preserves earned history', () => {
  let s = withWeights(fresh(), [[0, 233], [1, 233.5], [2, 234]]);
  s = C.evaluateRewards(s, T).state;
  s = C.setRewardStatus(s, 'w-2', 'claimed', T);
  const p = C.previewProfileChange(s, 240, 170);
  assert.ok(p.kept.some(k => k.id === 'w-2'));
  assert.ok(p.changes.some(c => c.id === 'w-5' && c.from === 231 && c.to === 235));
  assert.ok(p.removed.some(r => r.id === 'w-71'));
  const after = C.applyProfileChange(s, 240, 170);
  assert.equal(reward(after, 'w-2').status, 'claimed');
  assert.equal(reward(after, 'w-2').threshold, 234, 'claimed threshold unchanged');
  assert.equal(reward(after, 'w-5').threshold, 235);
  assert.equal(reward(after, 'w-goal').threshold, 170);
  assert.equal(after.profile.startLb, 240);
});

test('hand-edited thresholds survive a goal change', () => {
  const s = fresh();
  reward(s, 'w-10').threshold = 227; reward(s, 'w-10').auto = false;
  const after = C.applyProfileChange(s, 236, 160);
  assert.equal(reward(after, 'w-10').threshold, 227);
});

test('skip and restore keep earned state', () => {
  let s = C.confirmMilestone(fresh(), 'w-2', T);
  s = C.setRewardStatus(s, 'w-2', 'skipped', T);
  assert.equal(reward(s, 'w-2').status, 'skipped');
  s = C.setRewardStatus(s, 'w-2', 'restore', T);
  assert.equal(reward(s, 'w-2').status, 'available');
  // a locked reward cannot be claimed
  s = C.setRewardStatus(s, 'w-5', 'claimed', T);
  assert.equal(reward(s, 'w-5').status, 'locked');
});

test('messages do not repeat within seven days when possible', () => {
  let hist = [];
  const seen = [];
  for (let i = 0; i < 5; i++) {
    const m = C.pickMessage('morning', hist, C.addDays(T, i));
    seen.push(m.id); hist = m.history;
  }
  assert.equal(new Set(seen).size, 5);
  // stable within a day
  const a = C.pickMessage('habit', hist, T); const b = C.pickMessage('habit', a.history, T);
  assert.equal(a.id, b.id);
});

test('message context: return after a break and missed day', () => {
  let s = C.setHabit(fresh(), 'food', C.addDays(T, -6), true);
  assert.equal(C.messageContext(s, T, 9), 'return');
  s = C.setHabit(fresh(), 'food', C.addDays(T, -2), true);
  assert.equal(C.messageContext(s, T, 9), 'missed');
  s = C.setHabit(fresh(), 'food', C.addDays(T, -1), true);
  assert.equal(C.messageContext(s, T, 9), 'morning');
});

test('quiet hours and reminders', () => {
  assert.equal(C.inQuietHours('22:00', '21:30', '07:30'), true);
  assert.equal(C.inQuietHours('06:00', '21:30', '07:30'), true);
  assert.equal(C.inQuietHours('12:00', '21:30', '07:30'), false);
  const n = C.emptyState().prefs.notifications;
  const at = new Date(2026, 11, 6, 9, 0);
  assert.deepEqual(C.dueReminders(n, at), [], 'default off');
  n.enabled = true; n.morning.on = true;
  assert.deepEqual(C.dueReminders(n, at).map(r => r.key), ['morning']);
  n.lastFired.morning = '2026-12-06';
  assert.deepEqual(C.dueReminders(n, at), []);
});

test('weekly summary and neutral comparison', () => {
  let s = fresh();
  const ws = C.weekStart(T);
  s = C.setHabit(s, 'food', ws, true);
  s = C.setHabit(s, 'move', C.addDays(ws, 1), true);
  const w = C.weekSummary(s, ws);
  assert.equal(w.daysLogged, 2);
  assert.equal(w.movementDays, 1);
  assert.equal(C.compareNeutral(3, 5), '2 fewer than last week');
  assert.equal(C.compareNeutral(5, 5), 'same as last week');
  assert.ok(!/worse|fail|bad/i.test(C.compareNeutral(1, 7)));
});

test('export/import round-trips and import validates', () => {
  let s = withWeights(fresh(), [[0, 233], [1, 233.5], [2, 234]]);
  s = C.addWater(s, T, 500);
  s = C.setHabit(s, 'food', T, true);
  s = C.evaluateRewards(s, T).state;
  const v = C.validateBackup(C.exportBackup(s));
  assert.equal(v.ok, true);
  assert.deepEqual(v.data, C.normalize(s));
  assert.equal(C.validateBackup('not json').ok, false);
  assert.equal(C.validateBackup({ app: 'other', data: {} }).ok, false);
  const bad = JSON.parse(C.exportBackup(s)); bad.data.weights[0].weightLb = 'heavy';
  assert.equal(C.validateBackup(bad).ok, false);
  const future = JSON.parse(C.exportBackup(s)); future.schema = 99;
  assert.match(C.validateBackup(future).errors[0], /newer version/);
});

test('migration upgrades unversioned data', () => {
  const old = { profile: { startLb: 236, goalLb: 150, units: 'lb' }, weights: [{ id: 'a', localDate: T, weight: 230 }], waterLog: [{ id: 'b', localDate: T, amountMl: 250, timestamp: '' }] };
  const m = C.migrate(old);
  assert.equal(m.schema, C.SCHEMA);
  assert.equal(m.weights[0].weightLb, 230);
  assert.equal(m.water[0].amountMl, 250);
  assert.ok(m.prefs.notifications);
});

test('CSV export escapes values', () => {
  let s = C.addWeight(fresh(), { date: T, valueLb: 230, note: 'after "brunch", happy' });
  assert.match(C.weightsCSV(s), /"after ""brunch"", happy"/);
  assert.match(C.dailyCSV(s), /^date,water_ml,habit_food/);
});

test('demo data is labelled and never part of a real profile', () => {
  const d = C.demoState(T);
  assert.equal(d.profile.demo, true);
  assert.equal(fresh().weights.length, 0);
  assert.equal(C.emptyState().weights.length, 0);
});

test('MyFitnessPal link opens the Android app with a website fallback', () => {
  const p = C.emptyState().prefs;
  const android = C.mfpLink(p, 'Mozilla/5.0 (Linux; Android 14; SM-S918B) Chrome/120 Mobile');
  assert.equal(android.app, true);
  assert.match(android.href, /^intent:#Intent;.*package=com\.myfitnesspal\.android;/);
  assert.match(android.href, /S\.browser_fallback_url=https%3A%2F%2Fwww\.myfitnesspal\.com%2Ffood%2Fdiary;end$/);
  assert.deepEqual(C.mfpLink(p, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), { href: p.mfpUrl, app: false });
  assert.equal(C.mfpLink(Object.assign({}, p, { mfpOpen: 'web' }), 'Android').app, false);
});
