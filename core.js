/* Project 150 — core logic.
 *
 * Pure functions only: no DOM, no storage, no clock unless a date is passed in.
 * The page (app.js) and the tests (tests/core.test.js) both load this file, so
 * every rule the spec cares about — trends, milestones, consistency counts,
 * water totals, migrations, import validation — is decided here and tested here.
 *
 * Canonical units: weights are stored in pounds (`weightLb`, `startLb`, ...),
 * water in millilitres (`amountMl`). Conversion happens only for display.
 * Dates are local calendar dates as 'YYYY-MM-DD' strings.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const APP_ID = 'project-150';
  const SCHEMA = 1;

  /* ───────────────────────── dates ───────────────────────── */
  const pad = n => String(n).padStart(2, '0');
  function localDate(d) {
    d = d ? new Date(d) : new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  // Noon avoids DST edges when stepping through days.
  function parseDate(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); }
  function addDays(iso, n) { const d = parseDate(iso); d.setDate(d.getDate() + n); return localDate(d); }
  function diffDays(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 864e5); }
  function weekStart(iso) { const d = parseDate(iso); const wd = (d.getDay() + 6) % 7; return addDays(iso, -wd); } // Monday
  function isISODate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && localDate(parseDate(s)) === s; }
  function hhmm(d) { d = d ? new Date(d) : new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  /* ───────────────────────── units ───────────────────────── */
  const LB_PER_KG = 2.20462262;
  const ML = { ml: 1, oz: 29.5735, cup: 236.588, l: 1000 };
  const round1 = n => Math.round(n * 10) / 10;
  const toLb = (v, unit) => unit === 'kg' ? v * LB_PER_KG : v;
  const fromLb = (lb, unit) => unit === 'kg' ? lb / LB_PER_KG : lb;
  const fmtWeight = (lb, unit) => lb == null || isNaN(lb) ? '—' : round1(fromLb(lb, unit)).toFixed(1) + ' ' + (unit === 'kg' ? 'kg' : 'lb');
  const toMl = (v, unit) => v * (ML[unit] || 1);
  const fromMl = (ml, unit) => ml / (ML[unit] || 1);
  function fmtWater(ml, unit) {
    const v = fromMl(ml, unit);
    const r = unit === 'ml' ? Math.round(v) : unit === 'l' ? Math.round(v * 100) / 100 : round1(v);
    return r + ' ' + (unit === 'cup' ? (r === 1 ? 'cup' : 'cups') : unit === 'l' ? 'L' : unit);
  }
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const uid = (p) => (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);

  /* ───────────────────────── defaults ───────────────────────── */
  const DEFAULT_HABITS = [
    { id: 'food', kind: 'food', icon: '📝', title: 'Food logged in MyFitnessPal' },
    { id: 'water', kind: 'water', icon: '💧', title: 'Water goal' },
    { id: 'protein', kind: 'meal', icon: '🍳', title: 'A satisfying meal with protein' },
    { id: 'move', kind: 'movement', icon: '🌿', title: 'Comfortable movement' },
    { id: 'snack', kind: 'snack', icon: '🍓', title: 'Intentional snacking' },
  ].map((h, i) => Object.assign({ active: true, sortOrder: i, target: null, unit: '' }, h));

  // [loss in lb from the start, title, icon, free alternative]
  const LOSS_STEPS = [
    [2, 'Nail polish', '💅', 'A fresh coat in a color you already own'],
    [5, 'Kindle book', '📖', 'Borrow an e-book from the library (Libby)'],
    [10, '3D printer filament', '🧵', 'Print something fun from leftover spools'],
    [15, 'Skincare product', '🧴', 'An at-home facial with what you have'],
    [20, 'Crochet kit', '🧶', 'Start a project from your yarn stash'],
    [25, 'Manicure or pedicure', '💐', 'An at-home spa manicure'],
    [30, 'Travel accessory', '🧳', 'Plan a dream trip on a cozy evening'],
    [36, 'Massage', '💆‍♀️', 'A long bath and a foam-roller session'],
    [41, 'Nintendo game', '🎮', 'Replay a favorite or try a free demo'],
    [46, 'Outfit', '👗', 'Restyle pieces already in your closet'],
    [51, 'Jewelry', '💍', 'Wear the special pieces you save for occasions'],
    [56, 'Self-care purchase', '🛁', 'A whole afternoon blocked off just for you'],
    [61, 'Day trip', '🚗', 'A picnic somewhere new nearby'],
    [66, 'Shopping spree', '🛍️', 'A swap party with friends'],
    [71, 'Spa day', '🧖‍♀️', 'A home spa day with candles and music'],
    [76, 'Wish-list item', '⭐', 'Pick the free item on your wish list'],
    [81, 'Wardrobe fund', '👚', 'Closet edit: donate, keep, love'],
  ];
  const GOAL_REWARD = { title: 'Nintendo Switch 2', icon: '🎮', freeAlt: 'Celebrate with a game night with the people you love' };

  const CONSISTENCY_DEFAULTS = [
    { id: 'c-food7', metric: 'food', threshold: 7, title: 'Face mask', icon: '🧖‍♀️', freeAlt: 'A DIY honey-and-oat mask' },
    { id: 'c-water7', metric: 'water', threshold: 7, title: 'Pamper night', icon: '🕯️', freeAlt: 'Candles, a playlist, early bedtime' },
    { id: 'c-nsv5', metric: 'nsv', threshold: 5, title: 'Fresh flowers', icon: '💐', freeAlt: 'Pick wildflowers on a walk' },
    { id: 'c-habit14', metric: 'habit', threshold: 14, title: 'A new book', icon: '📚', freeAlt: 'A library hold you have been waiting for' },
    { id: 'c-move20', metric: 'movement', threshold: 20, title: 'Craft supplies', icon: '🎨', freeAlt: 'A craft from your supply stash' },
    { id: 'c-track30', metric: 'tracking', threshold: 30, title: '$20 discretionary money', icon: '💵', budget: 20, freeAlt: 'Or move $20 to the savings fund' },
    { id: 'c-habit60', metric: 'habit', threshold: 60, title: 'Hobby accessory', icon: '🧶', freeAlt: 'A free online class for your hobby' },
    { id: 'c-habit90', metric: 'habit', threshold: 90, title: 'An experience', icon: '🎟️', freeAlt: 'A free museum day or concert in the park' },
  ];

  const METRICS = {
    food: { label: 'food-tracking days', short: 'Food logged' },
    water: { label: 'water-goal days', short: 'Water goal' },
    habit: { label: 'habit days', short: 'Habit days' },
    movement: { label: 'movement days', short: 'Movement' },
    tracking: { label: 'check-in days', short: 'Check-ins' },
    nsv: { label: 'non-scale wins', short: 'Non-scale wins' },
  };

  const NSV_CATEGORIES = [
    ['energy', '⚡', 'More energy'], ['comfort', '🌸', 'Feeling comfortable'], ['sleep', '🌙', 'Better sleep'],
    ['movement', '🌿', 'Moving more easily'], ['clothing', '👗', 'Clothes fit differently'], ['meals', '🥗', 'Meal planning win'],
    ['other', '✨', 'Something else'],
  ];

  const MESSAGES = {
    morning: [
      'One small choice is enough to get started.',
      'Good morning. Today gets to be gentle.',
      'You don’t have to do it all. Pick one kind thing for yourself.',
      'A glass of water and a deep breath is a fine beginning.',
      'Whatever today looks like, you’re allowed to take it slowly.',
    ],
    general: [
      'Small, steady things add up to big ones.',
      'You are building habits that care for you.',
      'Progress is not a straight line, and it doesn’t need to be.',
      'Rest is part of the plan, not a break from it.',
      'You get to enjoy this journey, too.',
    ],
    habit: [
      'You made time for yourself today.',
      'That checkmark is a little act of self-respect.',
      'Look at you showing up for you.',
      'Another kind choice, noted and celebrated.',
      'Your future self says thank you.',
    ],
    missed: [
      'Your progress is still yours. Start wherever you are.',
      'Yesterday doesn’t need fixing. Today is open.',
      'Nothing was lost. Pick up whatever feels easy.',
      'A gap is just a pause. You’re still on your way.',
    ],
    plateau: [
      'The scale is only one measure. Your habits still count.',
      'Bodies take their own time. Your consistency is the real win.',
      'Steady habits now, results in their own season.',
      'Think about how you feel, not just what the scale says.',
    ],
    craving: [
      'You can enjoy food and work toward your goals.',
      'Cravings are information, not failures.',
      'Whatever you choose, you’re still on track.',
      'Food can be comfort and nourishment at the same time.',
    ],
    milestone: [
      'Celebrate the effort that brought you here.',
      'You earned this, one small choice at a time.',
      'Look how far you’ve come!',
      'This is what consistency looks like. Enjoy it.',
    ],
    return: [
      'Welcome back. No catching up required.',
      'So glad you’re here. Start fresh, right now.',
      'You came back, and that’s the part that matters.',
    ],
  };

  const CRAVINGS = {
    hungry: {
      icon: '🍽️', label: 'Hungry',
      say: 'Hunger is your body asking for care. Have a satisfying meal or snack — something with a little protein or fiber often feels great.',
      ideas: ['A real meal, sitting down', 'Your favorite satisfying snack', 'Something warm and filling'],
    },
    sweet: {
      icon: '🍫', label: 'Want something sweet',
      say: 'Enjoy a planned dessert or your favorite sweet snack without guilt. Sit down with it and really taste it.',
      ideas: ['A planned dessert', 'Your preferred sweet snack', 'Fruit with something creamy'],
    },
    bored: {
      icon: '🫧', label: 'Bored',
      say: 'If it would feel good, try something comforting for a few minutes. Eating is still okay too — this is just an option.',
      ideas: ['Read a chapter', 'Crochet a few rows', 'Put on a song you love', 'Take a warm shower', 'A gentle stretch or walk'],
    },
    stressed: {
      icon: '🌧️', label: 'Stressed',
      say: 'Stress is real and you deserve comfort. Here are a few options if they help — eating is still okay.',
      ideas: ['Three slow breaths', 'Music and a cozy blanket', 'A warm shower', 'Text someone you love', 'A gentle walk outside'],
    },
    habit: {
      icon: '🔁', label: 'Habit / routine',
      say: 'Routines are powerful. If it helps, portion your snack into a bowl and sit down to enjoy it.',
      ideas: ['Portion into a bowl', 'Pair it with a drink you like', 'Enjoy it at the table'],
    },
    other: {
      icon: '💭', label: 'Something else',
      say: 'Whatever is going on, you can be kind to yourself here. Take what you need.',
      ideas: ['Check in: hungry, tired, or something else?', 'Something comforting', 'A satisfying snack'],
    },
  };

  /* ───────────────────────── state ───────────────────────── */
  function defaultPrefs() {
    return {
      waterGoalMl: Math.round(64 * ML.oz), waterUnit: 'oz', waterStepMl: Math.round(8 * ML.oz),
      habitDayMin: 1,
      snacks: [], triggers: [], exclusions: [],
      cycleNotes: false,
      mfpUrl: 'https://www.myfitnesspal.com/food/diary',
      mfpOpen: 'app', // 'app': open the installed app where the platform allows it; 'web': always the website
      notifications: {
        enabled: false, quietStart: '21:30', quietEnd: '07:30', lastFired: {},
        morning: { on: false, time: '08:00' }, water: { on: false, time: '14:00' },
        evening: { on: false, time: '19:30' }, weekly: { on: false, time: '18:00', day: 0 },
      },
      messageHistory: [],
    };
  }

  function emptyState() {
    return {
      app: APP_ID, schema: SCHEMA,
      profile: {
        id: uid('p'), onboarded: false, startLb: 236, goalLb: 150, units: 'lb',
        timezone: (typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone) || 'local',
        theme: 'auto', hideWeight: false, pauseWeight: false, hideCharts: false, createdAt: null,
      },
      weights: [], habits: DEFAULT_HABITS.map(h => Object.assign({}, h)), habitLogs: {},
      water: [], rewards: [], savings: { title: 'Nintendo Switch 2', target: 450, deposits: [] },
      journal: [], days: {}, nsv: [], prefs: defaultPrefs(),
    };
  }

  function createProfileState(opts) {
    const s = emptyState();
    Object.assign(s.profile, {
      onboarded: true, createdAt: new Date().toISOString(),
      startLb: opts.startLb, goalLb: opts.goalLb, units: opts.units || 'lb',
      pauseWeight: !!opts.pauseWeight,
    });
    if (opts.waterGoalMl) s.prefs.waterGoalMl = opts.waterGoalMl;
    if (opts.waterUnit) s.prefs.waterUnit = opts.waterUnit;
    if (opts.habitIds) s.habits.forEach(h => { h.active = opts.habitIds.includes(h.id); });
    s.rewards = buildWeightRewards(s.profile.startLb, s.profile.goalLb).concat(buildConsistencyRewards());
    return s;
  }

  function direction(startLb, goalLb) { return startLb > goalLb ? 1 : startLb < goalLb ? -1 : 0; }

  function buildWeightRewards(startLb, goalLb) {
    const dir = direction(startLb, goalLb);
    if (!dir) return [];
    const span = Math.abs(startLb - goalLb);
    const out = [];
    LOSS_STEPS.forEach(([loss, title, icon, freeAlt], i) => {
      if (loss < span - 0.5) out.push(reward({ id: 'w-' + loss, type: 'weight', lossLb: loss, threshold: round1(startLb - dir * loss), title, icon, freeAlt, sortOrder: i }));
    });
    out.push(reward(Object.assign({ id: 'w-goal', type: 'weight', lossLb: span, threshold: goalLb, sortOrder: 99 }, GOAL_REWARD)));
    return out;
  }
  function buildConsistencyRewards() { return CONSISTENCY_DEFAULTS.map((c, i) => reward(Object.assign({ type: 'consistency', sortOrder: i }, c))); }
  function reward(o) {
    return Object.assign({
      id: uid('r'), type: 'custom', metric: null, threshold: null, lossLb: null, auto: true,
      title: 'Reward', description: '', icon: '🎁', image: '', url: '', budget: null, freeAlt: '',
      status: 'locked', postponed: false, earnedAt: null, earnedVia: null, claimedAt: null, sortOrder: 50,
    }, o);
  }

  /* ───────────────────────── migrations ───────────────────────── */
  // Each entry upgrades data FROM that version to the next.
  const MIGRATIONS = {
    0: s => { // unversioned (pre-release) data: water was in `waterLog`, weights had `weight`
      if (Array.isArray(s.waterLog) && !s.water) { s.water = s.waterLog; delete s.waterLog; }
      (s.weights || []).forEach(w => { if (w.weightLb == null && typeof w.weight === 'number') { w.weightLb = w.weight; delete w.weight; } });
      s.schema = 1; return s;
    },
  };
  function migrate(s) {
    s = JSON.parse(JSON.stringify(s));
    let v = typeof s.schema === 'number' ? s.schema : 0;
    if (v > SCHEMA) throw new Error('This backup is from a newer version of the app (schema ' + v + ').');
    while (v < SCHEMA) { s = MIGRATIONS[v](s); v = s.schema; }
    return normalize(s);
  }
  // Fill any missing fields from defaults so older data and partial imports are safe.
  function normalize(s) {
    const base = emptyState();
    const out = Object.assign(base, s);
    out.profile = Object.assign(emptyState().profile, s.profile || {});
    out.prefs = Object.assign(defaultPrefs(), s.prefs || {});
    out.prefs.notifications = Object.assign(defaultPrefs().notifications, (s.prefs || {}).notifications || {});
    out.savings = Object.assign({ title: 'Nintendo Switch 2', target: 450, deposits: [] }, s.savings || {});
    ['weights', 'water', 'rewards', 'journal', 'nsv', 'habits'].forEach(k => { if (!Array.isArray(out[k])) out[k] = base[k] || []; });
    if (!out.habits.length) out.habits = DEFAULT_HABITS.map(h => Object.assign({}, h));
    out.rewards = out.rewards.map(reward);
    if (!out.habitLogs || typeof out.habitLogs !== 'object') out.habitLogs = {};
    if (!out.days || typeof out.days !== 'object') out.days = {};
    out.app = APP_ID; out.schema = SCHEMA;
    return out;
  }

  /* ───────────────────────── weights & trend ───────────────────────── */
  function dailyMeans(weights) {
    const m = {};
    weights.forEach(w => { (m[w.localDate] = m[w.localDate] || []).push(w.weightLb); });
    const out = {};
    Object.keys(m).forEach(d => { out[d] = m[d].reduce((a, b) => a + b, 0) / m[d].length; });
    return out;
  }
  // Seven-day rolling average ending on `date`. Needs measurements on at least
  // three different days in the window; otherwise there is no trend.
  function trendAt(weights, date, means) {
    means = means || dailyMeans(weights);
    const vals = [];
    for (let i = 0; i < 7; i++) { const v = means[addDays(date, -i)]; if (v != null) vals.push(v); }
    if (vals.length < 3) return null;
    return { value: vals.reduce((a, b) => a + b, 0) / vals.length, count: vals.length };
  }
  function sortedDates(weights) { return Array.from(new Set(weights.map(w => w.localDate))).sort(); }
  function trendSeries(weights, until) {
    const dates = sortedDates(weights);
    if (!dates.length) return [];
    const means = dailyMeans(weights), out = [];
    const end = until && until > dates[dates.length - 1] ? until : dates[dates.length - 1];
    for (let d = dates[0]; d <= end; d = addDays(d, 1)) {
      const t = trendAt(weights, d, means);
      out.push({ date: d, value: t ? t.value : null, raw: means[d] != null ? means[d] : null });
    }
    return out;
  }
  function latestWeight(weights) {
    if (!weights.length) return null;
    return weights.slice().sort((a, b) => (a.localDate + a.timestamp).localeCompare(b.localDate + b.timestamp)).pop();
  }
  // What the app treats as "where you are now".
  function currentStatus(weights, today) {
    const latest = latestWeight(weights);
    const now = trendAt(weights, today);
    if (now) return { kind: 'trend', value: now.value, count: now.count, date: today, latest };
    const series = trendSeries(weights).filter(p => p.value != null);
    if (series.length) { const p = series[series.length - 1]; return { kind: 'pastTrend', value: p.value, date: p.date, latest }; }
    if (latest) return { kind: 'latest', value: latest.weightLb, date: latest.localDate, latest };
    return { kind: 'none', value: null, latest: null };
  }
  function progress(startLb, goalLb, value) {
    if (value == null || isNaN(value)) return null;
    if (startLb === goalLb) return 1;
    return clamp((startLb - value) / (startLb - goalLb), 0, 1);
  }
  const passes = (value, threshold, dir) => value != null && (dir >= 0 ? value <= threshold + 1e-9 : value >= threshold - 1e-9);
  // Best confirmed trend ever reached (lowest for a loss goal).
  function bestTrend(weights, dir) {
    let best = null;
    trendSeries(weights).forEach(p => {
      if (p.value == null) return;
      if (!best || (dir >= 0 ? p.value < best.value : p.value > best.value)) best = { value: p.value, date: p.date };
    });
    return best;
  }
  function firstCrossing(weights, threshold, dir) {
    const p = trendSeries(weights).find(p => passes(p.value, threshold, dir));
    return p ? p.date : null;
  }
  function poundTiles(startLb, goalLb) {
    const dir = direction(startLb, goalLb), out = [];
    if (dir > 0) for (let w = Math.ceil(startLb) - 1; w >= Math.ceil(goalLb); w--) out.push(w);
    if (dir < 0) for (let w = Math.floor(startLb) + 1; w <= Math.floor(goalLb); w++) out.push(w);
    return out;
  }
  function tileState(tile, current, best, dir) {
    if (passes(current, tile, dir)) return 'now';
    if (best && passes(best.value, tile, dir)) return 'past';
    return 'ahead';
  }
  function findDuplicates(weights, date, valueLb) {
    return weights.filter(w => w.localDate === date && (valueLb == null || Math.abs(w.weightLb - valueLb) < 0.05));
  }
  function addWeight(state, { date, valueLb, note, replaceId }) {
    const s = clone(state);
    if (replaceId) s.weights = s.weights.filter(w => w.id !== replaceId);
    s.weights.push({ id: uid('w'), localDate: date, timestamp: new Date().toISOString(), weightLb: Math.round(valueLb * 100) / 100, note: note || '' });
    return s;
  }

  /* ───────────────────────── habits, water, days ───────────────────────── */
  const logKey = (habitId, date) => habitId + '|' + date;
  function setHabit(state, habitId, date, completed, extra) {
    const s = clone(state);
    s.habitLogs[logKey(habitId, date)] = Object.assign({ habitId, localDate: date, value: completed ? 1 : 0, completed: !!completed, skipped: false }, extra || {});
    return s;
  }
  function waterTotal(state, date) { return state.water.filter(w => w.localDate === date).reduce((a, w) => a + w.amountMl, 0); }
  function addWater(state, date, amountMl, ts) {
    const s = clone(state);
    s.water.push({ id: uid('h2o'), localDate: date, amountMl: Math.round(amountMl), timestamp: ts || new Date().toISOString() });
    return s;
  }
  function undoWater(state, date) {
    const s = clone(state);
    const today = s.water.filter(w => w.localDate === date).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const last = today.pop();
    if (last) s.water = s.water.filter(w => w.id !== last.id);
    return s;
  }
  function habitByKind(state, kind) { return state.habits.find(h => h.kind === kind); }
  function habitDone(state, habit, date) {
    const log = state.habitLogs[logKey(habit.id, date)];
    if (log && log.completed) return true;
    if (habit.kind === 'water' && state.prefs.waterGoalMl > 0 && waterTotal(state, date) >= state.prefs.waterGoalMl) return true;
    return false;
  }

  /* ───────────────────────── consistency (distinct dates, cumulative) ───────────────────────── */
  function allLoggedDates(state) {
    const set = new Set();
    Object.values(state.habitLogs).forEach(l => { if (l.completed) set.add(l.localDate); });
    state.water.forEach(w => set.add(w.localDate));
    state.weights.forEach(w => set.add(w.localDate));
    state.journal.forEach(j => set.add(j.date));
    state.nsv.forEach(n => set.add(n.date));
    Object.keys(state.days).forEach(d => { const x = state.days[d]; if (x && (x.note || x.mood || x.energy || x.rest)) set.add(d); });
    return set;
  }
  function datesFor(state, metric) {
    const out = new Set();
    if (metric === 'tracking') return allLoggedDates(state);
    if (metric === 'water') {
      const h = habitByKind(state, 'water');
      new Set(state.water.map(w => w.localDate)).forEach(d => { if (state.prefs.waterGoalMl > 0 && waterTotal(state, d) >= state.prefs.waterGoalMl) out.add(d); });
      if (h) Object.values(state.habitLogs).forEach(l => { if (l.completed && l.habitId === h.id) out.add(l.localDate); });
      return out;
    }
    if (metric === 'food' || metric === 'movement') {
      const h = habitByKind(state, metric);
      if (h) Object.values(state.habitLogs).forEach(l => { if (l.completed && l.habitId === h.id) out.add(l.localDate); });
      return out;
    }
    if (metric === 'habit') {
      const min = Math.max(1, state.prefs.habitDayMin || 1), per = {};
      Object.values(state.habitLogs).forEach(l => { if (l.completed) (per[l.localDate] = per[l.localDate] || new Set()).add(l.habitId); });
      const wh = habitByKind(state, 'water');
      if (wh) datesFor(state, 'water').forEach(d => (per[d] = per[d] || new Set()).add(wh.id));
      Object.keys(per).forEach(d => { if (per[d].size >= min) out.add(d); });
      return out;
    }
    return out;
  }
  function consistencyCounts(state) {
    return {
      food: datesFor(state, 'food').size, water: datesFor(state, 'water').size, habit: datesFor(state, 'habit').size,
      movement: datesFor(state, 'movement').size, tracking: datesFor(state, 'tracking').size, nsv: state.nsv.length,
    };
  }

  /* ───────────────────────── milestone evaluation ───────────────────────── */
  // Idempotent: only ever moves a reward from locked → available. Never revokes.
  function evaluateRewards(state, today) {
    const s = clone(state), dir = direction(s.profile.startLb, s.profile.goalLb) || 1;
    const counts = consistencyCounts(s), newly = [];
    const best = s.profile.pauseWeight ? null : bestTrend(s.weights, dir);
    s.rewards.forEach(r => {
      if (r.status !== 'locked') return;
      if (r.type === 'consistency' && r.metric && counts[r.metric] >= r.threshold) {
        r.status = 'available'; r.earnedAt = today; r.earnedVia = 'consistency'; newly.push(r.id);
      } else if (r.type === 'weight' && best && passes(best.value, r.threshold, dir)) {
        r.status = 'available'; r.earnedAt = firstCrossing(s.weights, r.threshold, dir) || today; r.earnedVia = 'trend'; newly.push(r.id);
      }
    });
    return { state: s, newly };
  }
  // For people who weigh less often: they can confirm a milestone they have held.
  function confirmMilestone(state, rewardId, today) {
    const s = clone(state), r = s.rewards.find(x => x.id === rewardId);
    if (r && r.status === 'locked') { r.status = 'available'; r.earnedAt = today; r.earnedVia = 'user'; }
    return s;
  }
  function setRewardStatus(state, id, status, today) {
    const s = clone(state), r = s.rewards.find(x => x.id === id);
    if (!r) return s;
    if (status === 'claimed') { if (r.status === 'available' || r.status === 'claimed') { r.status = 'claimed'; r.claimedAt = r.claimedAt || today; r.postponed = false; } }
    else if (status === 'postpone') { if (r.status === 'available') r.postponed = !r.postponed; }
    else if (status === 'skipped') { if (r.status !== 'claimed') { r.prevStatus = r.status; r.status = 'skipped'; } }
    else if (status === 'restore') { if (r.status === 'skipped') { r.status = r.prevStatus || (r.earnedAt ? 'available' : 'locked'); } }
    return s;
  }
  function nextReward(state) {
    const dir = direction(state.profile.startLb, state.profile.goalLb) || 1;
    return state.rewards.filter(r => r.status === 'locked' && r.type === 'weight')
      .sort((a, b) => dir * (b.threshold - a.threshold))[0] || null;
  }

  /* Changing start/goal: preview first, then apply. Earned and claimed rewards,
     and thresholds the user edited by hand, are never touched. */
  function previewProfileChange(state, startLb, goalLb) {
    const fresh = buildWeightRewards(startLb, goalLb), byId = {};
    fresh.forEach(r => { byId[r.id] = r; });
    const changes = [], removed = [], kept = [], added = [];
    state.rewards.filter(r => r.type === 'weight').forEach(r => {
      if (r.status !== 'locked' || !r.auto) { kept.push({ id: r.id, title: r.title, status: r.status, threshold: r.threshold }); return; }
      const f = byId[r.id];
      if (!f) removed.push({ id: r.id, title: r.title, from: r.threshold });
      else if (Math.abs(f.threshold - r.threshold) > 1e-9) changes.push({ id: r.id, title: r.title, from: r.threshold, to: f.threshold });
    });
    const existing = new Set(state.rewards.map(r => r.id));
    fresh.forEach(f => { if (!existing.has(f.id)) added.push({ id: f.id, title: f.title, to: f.threshold }); });
    return { changes, removed, kept, added };
  }
  function applyProfileChange(state, startLb, goalLb) {
    const s = clone(state), fresh = buildWeightRewards(startLb, goalLb), byId = {};
    fresh.forEach(r => { byId[r.id] = r; });
    s.rewards = s.rewards.filter(r => {
      if (r.type !== 'weight' || r.status !== 'locked' || !r.auto) return true;
      const f = byId[r.id]; if (!f) return false;
      r.threshold = f.threshold; r.lossLb = f.lossLb; return true;
    });
    const existing = new Set(s.rewards.map(r => r.id));
    fresh.forEach(f => { if (!existing.has(f.id)) s.rewards.push(f); });
    s.profile.startLb = startLb; s.profile.goalLb = goalLb;
    return s;
  }

  /* ───────────────────────── motivation engine ───────────────────────── */
  function lastActivity(state, before) {
    let last = null;
    allLoggedDates(state).forEach(d => { if (d < before && (!last || d > last)) last = d; });
    return last;
  }
  function messageContext(state, today, hour) {
    const last = lastActivity(state, today);
    if (last && diffDays(last, today) >= 4) return 'return';
    if (last && diffDays(last, today) === 2) return 'missed';
    const active = state.habits.filter(h => h.active);
    if (active.length && active.every(h => habitDone(state, h, today))) return 'habit';
    if (!state.profile.pauseWeight && isPlateau(state.weights, today)) return 'plateau';
    if (hour < 12) return 'morning';
    return 'general';
  }
  function isPlateau(weights, today) {
    const a = trendAt(weights, today), b = trendAt(weights, addDays(today, -14));
    return !!(a && b && Math.abs(a.value - b.value) < 0.5);
  }
  // Stable for the day; avoids any message shown in the previous seven days when possible.
  function pickMessage(context, history, today, salt) {
    const list = MESSAGES[context] || MESSAGES.general;
    history = (history || []).filter(h => diffDays(h.date, today) < 60);
    const todays = history.find(h => h.date === today && h.id.split(':')[0] === context);
    if (todays) return { id: todays.id, text: list[+todays.id.split(':')[1]] || list[0], history, context };
    const recent = new Set(history.filter(h => diffDays(h.date, today) < 7).map(h => h.id));
    const start = (diffDays('2026-01-01', today) + (salt || 0)) % list.length;
    let idx = -1;
    for (let k = 0; k < list.length; k++) { const i = (start + k + list.length) % list.length; if (!recent.has(context + ':' + i)) { idx = i; break; } }
    if (idx < 0) { // all used this week: least recently shown
      let oldest = null;
      list.forEach((_, i) => { const h = history.filter(x => x.id === context + ':' + i).map(x => x.date).sort().pop() || ''; if (oldest == null || h < oldest.d) oldest = { i, d: h }; });
      idx = oldest.i;
    }
    const id = context + ':' + idx;
    return { id, text: list[idx], history: history.concat([{ id, date: today }]), context };
  }

  /* ───────────────────────── insights ───────────────────────── */
  function weekSummary(state, startISO) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(startISO, i));
    const inWeek = d => d >= days[0] && d <= days[6];
    const count = metric => { let n = 0; datesFor(state, metric).forEach(d => { if (inWeek(d)) n++; }); return n; };
    const habits = state.habits.filter(h => h.active || days.some(d => (state.habitLogs[logKey(h.id, d)] || {}).completed))
      .map(h => ({ id: h.id, icon: h.icon, title: h.title, count: days.filter(d => habitDone(state, h, d)).length }));
    const tEnd = trendAt(state.weights, days[6]), tStart = trendAt(state.weights, addDays(startISO, -1));
    return {
      start: days[0], end: days[6],
      daysLogged: (() => { let n = 0; allLoggedDates(state).forEach(d => { if (inWeek(d)) n++; }); return n; })(),
      waterDays: count('water'), movementDays: count('movement'), foodDays: count('food'), habitDays: count('habit'),
      restDays: days.filter(d => state.days[d] && state.days[d].rest).length,
      habits, nsv: state.nsv.filter(n => inWeek(n.date)),
      cravings: state.journal.filter(j => j.cravingType && inWeek(j.date)).length,
      trendStart: tStart ? tStart.value : null, trendEnd: tEnd ? tEnd.value : null,
      weighIns: state.weights.filter(w => inWeek(w.localDate)).length,
    };
  }
  // Neutral comparison wording — no "worse", no failure labels.
  function compareNeutral(now, prev) {
    if (prev == null) return '';
    const d = now - prev;
    if (d === 0) return 'same as last week';
    return Math.abs(d) + (d > 0 ? ' more' : ' fewer') + ' than last week';
  }

  /* ───────────────────────── notifications ───────────────────────── */
  const minutes = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
  function inQuietHours(time, start, end) {
    if (!start || !end || start === end) return false;
    const t = minutes(time), a = minutes(start), b = minutes(end);
    return a < b ? (t >= a && t < b) : (t >= a || t < b);
  }
  // Which reminders are due at `now` and haven't fired today. Used for in-app
  // reminders (always) and system notifications (only with permission).
  function dueReminders(notif, now) {
    if (!notif || !notif.enabled) return [];
    const today = localDate(now), t = hhmm(now), out = [];
    ['morning', 'water', 'evening', 'weekly'].forEach(k => {
      const r = notif[k]; if (!r || !r.on) return;
      if (k === 'weekly' && new Date(now).getDay() !== Number(r.day || 0)) return;
      if ((notif.lastFired || {})[k] === today) return;
      if (minutes(t) >= minutes(r.time)) out.push({ key: k, quiet: inQuietHours(t, notif.quietStart, notif.quietEnd) });
    });
    return out;
  }
  const REMINDER_TEXT = { // deliberately generic — nothing sensitive on a lock screen
    morning: 'A gentle good-morning from your companion app.',
    water: 'A friendly reminder from your companion app.',
    evening: 'Evening check-in, whenever you’re ready.',
    weekly: 'Your weekly reflection is ready.',
  };

  /* ───────────────────────── import / export ───────────────────────── */
  function exportBackup(state) { return JSON.stringify({ app: APP_ID, schema: SCHEMA, exportedAt: new Date().toISOString(), data: state }, null, 2); }
  function validateBackup(input) {
    const errors = [];
    let obj = input;
    if (typeof input === 'string') { try { obj = JSON.parse(input); } catch (e) { return { ok: false, errors: ['This file is not valid JSON.'] }; } }
    if (!obj || typeof obj !== 'object') return { ok: false, errors: ['This file does not contain a backup.'] };
    if (obj.app !== APP_ID || !obj.data) return { ok: false, errors: ['This file is not a Project 150 backup.'] };
    let data;
    try { data = migrate(Object.assign({}, obj.data, { schema: typeof obj.schema === 'number' ? obj.schema : obj.data.schema })); } catch (e) { return { ok: false, errors: [e.message] }; }
    const p = data.profile, okW = n => typeof n === 'number' && isFinite(n) && n > 20 && n < 1500;
    if (!okW(p.startLb)) errors.push('Starting weight is missing or out of range.');
    if (!okW(p.goalLb)) errors.push('Goal weight is missing or out of range.');
    if (!['lb', 'kg'].includes(p.units)) errors.push('Units must be lb or kg.');
    data.weights.forEach((w, i) => { if (!isISODate(w.localDate) || !okW(w.weightLb)) errors.push('Weight entry ' + (i + 1) + ' is invalid.'); });
    data.water.forEach((w, i) => { if (!isISODate(w.localDate) || !(w.amountMl > 0 && w.amountMl < 20000)) errors.push('Water entry ' + (i + 1) + ' is invalid.'); });
    Object.keys(data.habitLogs).forEach(k => { const l = data.habitLogs[k]; if (!l || logKey(l.habitId, l.localDate) !== k || !isISODate(l.localDate)) errors.push('Habit log "' + k + '" is invalid.'); });
    data.rewards.forEach((r, i) => { if (!['locked', 'available', 'claimed', 'skipped'].includes(r.status)) errors.push('Reward ' + (i + 1) + ' has an unknown status.'); });
    (data.savings.deposits || []).forEach((d, i) => { if (typeof d.amount !== 'number' || !isFinite(d.amount)) errors.push('Savings deposit ' + (i + 1) + ' is invalid.'); });
    if (errors.length > 8) errors.splice(8, errors.length - 8, '…and more problems.');
    return errors.length ? { ok: false, errors } : {
      ok: true, data,
      summary: { weights: data.weights.length, habitDays: datesFor(data, 'habit').size, rewards: data.rewards.length, journal: data.journal.length, exportedAt: obj.exportedAt || null },
    };
  }
  const csvCell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
  function weightsCSV(state) {
    const u = state.profile.units;
    return csv([['date', 'weight_' + u, 'weight_lb', 'note']].concat(
      state.weights.slice().sort((a, b) => a.localDate.localeCompare(b.localDate)).map(w => [w.localDate, round1(fromLb(w.weightLb, u)), w.weightLb, w.note])));
  }
  function dailyCSV(state) {
    const dates = Array.from(allLoggedDates(state)).sort(), hs = state.habits;
    const header = ['date', 'water_ml'].concat(hs.map(h => 'habit_' + h.id), ['rest_day', 'mood', 'energy', 'note']);
    return csv([header].concat(dates.map(d => {
      const day = state.days[d] || {};
      return [d, waterTotal(state, d)].concat(hs.map(h => habitDone(state, h, d) ? 1 : 0), [day.rest ? 1 : 0, day.mood || '', day.energy || '', day.note || '']);
    })));
  }
  function journalCSV(state) {
    return csv([['date', 'craving', 'trigger', 'response', 'satisfaction', 'note']].concat(
      state.journal.map(j => [j.date, j.cravingType || '', j.trigger || '', j.response || '', j.satisfaction || '', j.note || ''])));
  }

  /* ───────────────────────── demo data (kept in a separate profile) ───────────────────────── */
  function demoState(today) {
    const s = createProfileState({ startLb: 236, goalLb: 150, units: 'lb' });
    s.profile.demo = true;
    let w = 236.4;
    for (let i = 55; i >= 0; i--) {
      const d = addDays(today, -i);
      w -= 0.18 + Math.sin(i * 1.7) * 0.25;
      if (i % 2 === 0 || i % 7 === 3) s.weights.push({ id: uid('w'), localDate: d, timestamp: d + 'T07:30:00.000Z', weightLb: Math.round((w + Math.cos(i) * 0.6) * 10) / 10, note: '' });
      if (i % 9 !== 4) {
        ['food', 'protein'].forEach(h => { s.habitLogs[logKey(h, d)] = { habitId: h, localDate: d, value: 1, completed: true }; });
        if (i % 3 !== 0) s.habitLogs[logKey('move', d)] = { habitId: 'move', localDate: d, value: 1, completed: true };
        for (let k = 0; k < (i % 4 === 0 ? 5 : 8); k++) s.water.push({ id: uid('h2o'), localDate: d, amountMl: 237, timestamp: d + 'T1' + k + ':00:00.000Z' });
      }
      if (i % 7 === 6) s.days[d] = { rest: true, note: 'Rest day — demo', mood: 4 };
    }
    s.nsv.push({ id: uid('n'), date: addDays(today, -20), category: 'energy', note: 'Took the stairs without thinking about it (demo)' });
    s.nsv.push({ id: uid('n'), date: addDays(today, -6), category: 'clothing', note: 'Favorite jeans feel comfy again (demo)' });
    s.savings.deposits.push({ id: uid('d'), amount: 25, date: addDays(today, -30), note: 'Demo deposit' }, { id: uid('d'), amount: 40, date: addDays(today, -9), note: 'Demo deposit' });
    s.journal.push({ id: uid('j'), date: addDays(today, -3), cravingType: 'sweet', trigger: 'After dinner', response: 'Had a planned dessert', satisfaction: 5, note: 'Demo entry' });
    const ev = evaluateRewards(s, today).state;
    const first = ev.rewards.find(r => r.id === 'w-2'); if (first) { first.status = 'claimed'; first.claimedAt = addDays(today, -40); }
    return ev;
  }

  /* MyFitnessPal link. On Android, Chrome's intent: URLs launch an installed app
     by package name and fall back to the website if it isn't installed. iOS and
     desktop browsers have no equivalent we can rely on, so they get the website
     (iOS may still hand it to the app if the app claims that link). */
  const MFP_ANDROID_PACKAGE = 'com.myfitnesspal.android';
  function mfpLink(prefs, userAgent) {
    const web = prefs.mfpUrl || 'https://www.myfitnesspal.com/food/diary';
    if (prefs.mfpOpen !== 'web' && /Android/i.test(userAgent || '')) {
      return { href: 'intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=' + MFP_ANDROID_PACKAGE +
        ';S.browser_fallback_url=' + encodeURIComponent(web) + ';end', app: true };
    }
    return { href: web, app: false };
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  return {
    APP_ID, SCHEMA, MESSAGES, CRAVINGS, METRICS, NSV_CATEGORIES, DEFAULT_HABITS, LOSS_STEPS, CONSISTENCY_DEFAULTS, REMINDER_TEXT, LB_PER_KG, ML,
    localDate, parseDate, addDays, diffDays, weekStart, isISODate, hhmm,
    toLb, fromLb, fmtWeight, toMl, fromMl, fmtWater, round1, clamp, uid, clone,
    emptyState, createProfileState, buildWeightRewards, buildConsistencyRewards, reward, direction,
    migrate, normalize, MIGRATIONS,
    dailyMeans, trendAt, trendSeries, latestWeight, currentStatus, progress, passes, bestTrend, firstCrossing,
    poundTiles, tileState, findDuplicates, addWeight,
    logKey, setHabit, waterTotal, addWater, undoWater, habitByKind, habitDone,
    allLoggedDates, datesFor, consistencyCounts,
    evaluateRewards, confirmMilestone, setRewardStatus, nextReward, previewProfileChange, applyProfileChange,
    messageContext, pickMessage, isPlateau,
    weekSummary, compareNeutral, inQuietHours, dueReminders,
    exportBackup, validateBackup, weightsCSV, dailyCSV, journalCSV, demoState, mfpLink, MFP_ANDROID_PACKAGE,
  };
});
