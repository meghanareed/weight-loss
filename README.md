# Project 150

A private, mobile-first companion to MyFitnessPal for habits, rewards and long-term progress, without shame or restrictive eating.

It's built like **My Book Selector** and the **Travel Field Guide**: plain HTML, CSS and JavaScript with no dependencies, no build step and no web fonts. It works offline once opened and runs straight from GitHub Pages. Add it to your phone's home screen and it opens like an app.

MyFitnessPal is still your food tracker. Project 150 doesn't set calorie targets and isn't connected to MyFitnessPal. It gives you a button that opens MyFitnessPal and a box to tick when you've logged your food. On Android the button launches the MyFitnessPal app (or the website if the app isn't installed). On iPhone it opens the website, because iOS doesn't let web apps launch other apps directly.

## The five tabs

The two quick actions, **⚖️ Log weight** and **🫶 Craving support**, are on every screen.

- **Today** has a daily encouragement message, a rest-day switch, your latest weigh-in and 7-day average (which you can hide), your progress ring and next reward, the MyFitnessPal shortcut, a water counter with undo, your habit checklist (any habit can be skipped) and optional notes on mood and energy.
- **Journey**
  - **Board**: one tile per pound between your start and goal. Tiles at your current 7-day average are filled. Tiles you reached before are dashed. Tiles with a reward show 🎁. Only the visible tiles are drawn, so very large ranges stay fast.
  - **Chart**: weigh-ins and the 7-day average, with gaps for days you didn't weigh in. It never projects a goal date, and it can also be shown as a table.
  - **Weigh-ins**: edit or delete entries. It warns before you save a second weigh-in for the same day.
  - **Wins**: non-scale wins such as energy, comfort, sleep, movement, how clothes fit and meal planning. They get the same celebration as a weight milestone.
- **Rewards**
  - **Milestones**: the reward table from the spec, recalculated from your own starting weight. You can claim, save for later, skip, restore, edit or add rewards, including a picture or a link.
  - **Consistency**: rewards for days you showed up. Days are counted in total, not as streaks.
  - **Savings fund**: a Switch 2 fund with a target you can edit and deposits you enter yourself. No money moves.
- **Insights** has a weekly summary compared with the week before in neutral words (no red, no "worse"), optional cycle notes and the craving journal.
- **Settings** covers your start and goal (with a preview before anything changes), lb or kg, light/dark/automatic theme, hiding weights, hiding charts, pausing weight tracking, water goal and units, a habit editor, snacks, triggers and foods you avoid for craving support, reminders with quiet hours, backup (export, import, CSV), demo mode and delete-all.

A reading buddy from My Book Selector (capybara, otter, koala and friends) pops up to celebrate rewards and wins.

## How the rules work

All the rules live in [`core.js`](core.js), and [`tests/core.test.js`](tests/core.test.js) tests them.

| Rule | How it works |
|---|---|
| Trend | The average of the last 7 days, using only weigh-ins on at least **3 different days** in that window. With fewer, the app says there isn't enough data for a trend yet. |
| Progress | `clamp((start − trend) / (start − goal), 0, 1)`. If start and goal are the same, progress is 100%. If your goal is above your start, the board counts up. |
| Weight milestone | Unlocks when your 7-day average reaches it, or when you confirm you've held it ("I've held this — confirm"), which suits people who weigh in less often. |
| Never revoked | Rewards only ever go from locked to available. A higher weigh-in never takes back a reward you've earned or claimed. Running the check again changes nothing. |
| Consistency | Counted as distinct calendar days, in total. Logging twice on one day still counts once. Missed days never reset anything. A "habit day" means at least *N* habits done (N is 1 by default and can be changed). |
| Changing your start or goal | A preview shows which locked milestones would move, be added or be removed. Earned rewards, claimed rewards and thresholds you edited yourself are never changed. |
| Units | Weights are saved in pounds and water in millilitres. They're only converted when shown on screen. |
| Days | Days follow your phone's local date, and the app rolls over to the new day at local midnight. |
| Messages | One message per situation per day (morning, missed day, return after a break, plateau, habit completion, craving or milestone). The same message isn't repeated within 7 days if there's another to choose from. |

## Run it

No install is needed. Any static file server works:

```bash
python3 -m http.server 8150     # or: npm start
# open http://localhost:8150
```

Opening `index.html` straight from disk also works, but offline mode (the service worker) needs a server.

### Tests

```bash
npm test          # node --test: unit tests for milestone, habit, trend, water, import/export and migrations
npm run e2e       # headless-browser walkthrough (needs Playwright)
npm run shots     # same walkthrough, saving 390px screenshots to ./screenshots
```

The browser test serves the app locally and goes through onboarding. It then checks:

- habits and water (including undo) survive a reload
- three weigh-ins unlock a milestone, the reward can be claimed, a higher weigh-in doesn't take it back, and duplicate weigh-ins are caught
- every tab renders
- hiding weights and pausing weight tracking work across the app
- craving support and the journal work
- tabs and dialogs work from the keyboard
- export then import gives back exactly the same data, and an invalid file is rejected
- the app works with the network off
- demo mode is labelled and keeps the real profile separate
- there are no console errors

If Playwright's browser is somewhere else, set `PW_CHROMIUM=/path/to/chromium`.

## Put it on your phone

1. Push this repo to GitHub, then go to **Settings → Pages → Deploy from branch `main` / root**.
2. Open `https://<user>.github.io/weight-loss/` on your phone (the address is case-sensitive and can take a minute to appear).
3. Choose **Share → Add to Home Screen**. From then on it works offline.

The hosted copy only changes when you push new files.

### Versions

The version is set in [`version.js`](version.js). You can see it in **Settings → About & privacy** and at the bottom of Settings, along with a **Check for updates** button.

- After an update, the app shows "What's new" once the next time it's opened.
- `sw.js` names the offline cache after the version, so phones download the new files.
- **When you change any file the app uses,** bump `version`, set `date` and add a line to `changes` in `version.js`. Use 1.2.1 for small fixes and 1.3.0 for new features.

## Your data and privacy

- **Stored on this device only.** Everything lives in this browser's `localStorage` under `p150:data`. There are no accounts, analytics, ads or network calls.
- **It can be lost.** Clearing browser data, or removing the home-screen app on some phones, erases it. Export a backup from **Settings → Your data** now and then. Imports are checked before they replace anything.
- **Demo data is kept apart.** "Explore demo data" fills a separate profile (`p150:demo`) with clearly marked sample data. Your real profile never gets sample weigh-ins, and starts empty.
- **Reminders are off by default.** They ask for permission, respect quiet hours and use generic wording, so nothing personal shows on a lock screen. Browsers can only remind you reliably while the app is open or recently used, so reminders also appear inside the app.
- **Not a medical device**, and it doesn't claim medical-grade security. Please review your goal with a healthcare professional.

## Files

```
version.js            version number and change notes (bump on every update)
index.html            page shell and all styles (mauve, dusty pink, peach cream, taupe, plum; light and dark)
app.js                views, events, dialogs, celebrations, reminders
core.js               the rules (no DOM, used by the page and the tests)
sw.js                 offline cache
manifest.webmanifest  home-screen install
icons/                app icons
assets/mascots/       reading buddies (from My Book Selector)
tests/core.test.js    unit tests (node --test)
tests/e2e.js          browser walkthrough (Playwright)
```

### Changing the defaults

- **Reward table:** `LOSS_STEPS` and `GOAL_REWARD` in `core.js` (the amounts are pounds lost from your start).
- **Consistency rewards:** `CONSISTENCY_DEFAULTS` in `core.js`.
- **Messages:** `MESSAGES` in `core.js`.
- **Craving responses:** `CRAVINGS` in `core.js`.
- **Buddies:** `MASCOTS` in `app.js`. Add a 320×320 PNG to `assets/mascots/` and list it in `sw.js`.
- **Data format:** `SCHEMA` and `MIGRATIONS` in `core.js`. If you change how data is saved, bump `SCHEMA` and add a migration so saved data and older backups keep working.

## Future ideas (not built)

Cloud sync across devices, and a real MyFitnessPal integration. That would need authorized API access, which is why the app doesn't pretend to have one.
