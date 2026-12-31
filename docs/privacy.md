# Privacy and Storage

Shown in the app under Settings › «Personvern og lagring» (`src/ui/settings/PrivacySettings.tsx`, texts `privacy.*`). Keep the table there in step with every `storageKey()` and IndexedDB database in `src/`.

- **Local only.** All data stays in the browser for the app's origin: the library in IndexedDB; draft recovery copies, held review items, author, language, theme, display choices and the demo flag in local storage. No server, no account.
- **No telemetry.** No analytics, tracking, error reporting, advertising, external fonts or third-party scripts. The Content Security Policy in `index.html` limits connections to the app's own origin (plus HTTPS for a user-started import from URL).
- **Network.** The app is loaded from GitHub Pages or from a self-hosted Docker container ([docker.md](docker.md)); the host sees visitor IP addresses like any host. Otherwise the network is used only for a user-started import from URL; the UI tells the user to use trusted sources only.
- **Data leaving the computer** only through user actions: backup and sharing export, Word export, print/PDF, a linked library file.
- **Cookies and consent.** No cookies. The local storage is strictly necessary for the service the user asked for (ekomloven § 3-15 second paragraph b), so no consent banner. Adding analytics, error reporting, external fonts or other optional storage would require consent and an update of this page.
