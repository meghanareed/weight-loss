/* The app's version — the one place to change it.
 *
 * When you change ANY file the app uses: bump `version`, set `date`, and add a
 * line to the top of `changes`. The page shows it in Settings, shows "What's
 * new" once after an update, and sw.js uses it to name the offline cache, so
 * phones notice the update and download the new files.
 *
 * Numbering: 1.2.0 → 1.2.1 for small fixes, 1.3.0 for new features.
 */
self.APP_VERSION = {
  version: '1.2.0',
  date: '2026-12-06',
  changes: [
    { version: '1.2.0', date: '2026-12-06', notes: [
      'Version number in Settings, with “What’s new” after each update',
      'Check for updates button',
      'Open MyFitnessPal launches the app on Android',
    ] },
    { version: '1.1.0', date: '2026-12-06', notes: ['New mauve, dusty pink, peach, taupe and plum colors'] },
    { version: '1.0.0', date: '2026-12-06', notes: ['First release'] },
  ],
};
