# Docket

Tracks detention pay (paid waiting time at shippers and receivers) for truck
drivers. CMU Advanced Interaction Design, Project 3 (team 🫲Boi). The Figma file is the spec.

## Prototype v2: how to open it

**Link:** https://docket-cmu-3139.netlify.app

- **Device:** built for **iPhone**, in dark mode. Open the link on an iPhone in Safari for the
  real experience. On a laptop it opens inside a phone frame, with a "Try this" list beside it.
- **Core use case, end to end, with real input:** create an account → set up your company and
  its detention rules → add today's load (from a rate con, or type it in) → Docket starts the
  clock when you pull in (or tap **"I'm here"**), you tap **"I left"** when you go → send the
  claim to dispatch → scan your settlement on **Claims** and follow each claim until it's paid.
- **Demo button** (bottom right on Today): jumps to any stop state (arrive, skip ahead
  30 min, lock the phone, leave) so you can see the whole flow in a minute.

### What's real

- Setup: your name, your company and its detention rules, location choice (or log stops by hand)
- No sample data: every number comes from your rules and the stops you time
- Typing in a load, or Claude reading it off your rate con; timing a stop with the phone's clock;
  a history you can copy as text or export as CSV
- Location while the app is open: the first "I'm here" at a facility saves it, then Docket
  starts the clock on its own next time (the iPhone build also watches with the app closed)
- Claude reads the BOL, rate con and settlement (on the deployed site, through Netlify
  Functions; nothing sent is stored). The driver checks AI-read BOL times before they count.
- Claims: each detention claim from the dock until it's paid, the claim sheet, and the message
  to dispatch or your fleet manager (opens your own texting app)
- Companies: your company's rules next to other companies' published waiting policies, each
  with its source
- Accessibility: WCAG 2.2 AA contrast on every color pair, screen reader labels, Reduce Motion

### What's still faked (labeled "Faked" in the app)

- **Sign-in:** no text is sent; any 6-digit code works, and the account lives on this phone only
- **Background location** in the browser (the iPhone build watches with the app closed)
- **The 60× clock** behind the prototype controls
- **The Dynamic Island / lock screen** on the web: drawn by the page (the iPhone build uses a
  real Live Activity)
- **Siri check-in**: a button stands in for the voice command
- **Sharing a rate con into the app** (choose the file instead)

## Change log since v1 (Nov 9, docket-v1.netlify.app)

**Rebuilt as a real app.** v1 was a single HTML page. v2 is an Expo / React Native app (same
code runs on iPhone and web), with unit tests for the detention and claim math, so the
numbers a driver relies on are checked.

**Real input instead of a script.** Drivers now type in their own load, time real stops
with the phone's clock, and see their own stops on Claims. In v1 everything was a
pre-set demo. *Why:* the core use case has to work end to end with real input.

**Claude reads the paperwork.** BOL in/out times, rate con stops, and settlement detention
lines are read from a photo or PDF, so a driver doesn't have to type times at the dock.

**Location that notices stops.** After the first "I'm here" at a place, Docket starts on its
own next time; the iPhone build adds geofencing and reminders 15 minutes before free time ends.

**Paycheck became Claims.** Each stop that runs past free time becomes a claim you send from
the dock, then follow through the settlement check, asking again, payroll and paid. A
full-screen scanner reads the settlement.

**Accounts.** Create an account or sign in with a phone number and a texted code; sign out
from Your rules (your data stays on the phone).

**Dark mode only.** One dark look, with lime saved for what matters: a lime edge light marks
the stop while detention runs and your company's card, and the selected tab.

**Design system further along.** Tokens in `src/theme/tokens.ts` (colors, type, spacing,
radii) are the only place raw values live; shared components in `src/components/`. Liquid
glass tab bar and headers, squircle corners, SF Symbols on iPhone with matching SVGs
elsewhere, haptics and press feedback on everything you can tap.

**Accessibility (P3.4 audit).** 9 color pairs failed WCAG 2.2 AA and all pass now; screen
reader labels on every control (the timer reads as one sentence); Reduce Motion stops sheet,
toast, island and pulse animations.

**Ethical audit fixes (P3.4).**
- The privacy promise now matches reality: scanned photos are sent once to AI, not stored,
  never shared with your company. The BOL screen says so before you send.
- Location: two equal choices ("Notice my stops for me" / "I'll tap 'I'm here' myself"),
  no push toward "Always."
- Owner-operators and drivers who'd rather not name a company can set up without inventing one.
- AI-read BOL times must be checked by the driver ("They match" / "They're wrong") and never
  replace location times.
- No made-up company data: Companies shows only published policies with their sources.

### What we heard in team-to-team critique, and what it changed

Notes from the Nov 10 class critique (kept as comments on our Figma file), and what we did:

- **"Not clear what 'Less' indicates"** on the paycheck check. → The settlement check reads (or
  you type) what was actually paid, and Docket shows any shortfall on the claim itself.
- **"Make the backtrack / edit-mistakes safety net cleaner and more frequent."** → Every
  automatic start shows an **Undo** toast, Today has **"Something wrong? Fix it,"** and the
  stop summary has **Fix a time**. The original location time is kept next to any fix. A stop
  that runs over a day is flagged so the driver can fix when they left.
- **"Start tracking for the day, end tracking for the day"** → we rebuilt the core flow around
  the day's load: **Add today's load** tells Docket which stops to watch, and location is only
  on while there's a load and near its stops.
- **The Dynamic Island showed for only 1–2 seconds and didn't match the in-app countdown.** →
  The island now mirrors the same timer and dollar amount as Today through every stage
  (free time → detention → left → BOL).
- **"Could be nice to have scenarios. Do they click start time?"** → a **Demo** drawer jumps to
  any stop state, and real stops start with an explicit **"I'm here."**
- **Drivers' hands are busy and they go back to the same places** (critique summary). → three
  changes: Docket **learns places** (after the first confirm, it starts on its own there next
  time); drivers can **answer from the lock screen** ("I checked in") without opening the app;
  and a **Siri check-in** ("Hey Siri, I checked in"), faked in this prototype.
- **"AI plugins that go through your email or schedule? Research what apps drivers use."** →
  instead of reading a driver's email, Docket lets them **scan or share the documents they
  already get** (rate con, BOL, settlement) and Claude reads just those. This also became audit
  issue #1: we made the privacy promise say exactly where those photos go.

## Developer notes

### Run locally

```sh
npm install
npx expo start --web     # opens the web build; on desktop it shows inside a phone frame
```

Other commands:

```sh
npm test                 # unit tests for src/logic (detention, claims, sign-in)
npm run typecheck        # TypeScript
npm run build:web        # static web export to dist/ (what Netlify deploys)
```

### Layout

- `src/app/` – screens (expo-router; every file is a route)
- `src/components/` – reusable UI matching the Figma components
- `src/theme/tokens.ts` – colors and text styles from the Figma variables. The only place raw colors live.
- `src/logic/` – detention math, claims, settlement check, stop logic, sign-in rules; no UI imports
- `src/state/` – app state (AsyncStorage) and the simulated clock
- `assets/fonts/` – Google Sans Flex (SIL Open Font License, see `OFL.txt`)

All data stays on the device (AsyncStorage), including the prototype account, except document
photos the driver chooses to scan, which are sent once to be read and not stored.

The app is dark only: `isDark` in `src/theme/tokens.ts` is `true`. Make it follow
`Appearance.getColorScheme()` again to bring back light mode (the light values are kept).

Real today: type in a load (Add a load → Type it in yourself), tap "I'm here"
when you pull in and "I left" when you go. The stop is timed with the phone's
clock (it keeps counting if the app is closed), saved to your history, and each
stop past free time becomes a claim on the Claims tab.
Your stops (from Claims or the profile button) lists them all and copies
them as text or downloads a CSV, as a record if a settlement comes up short.

With location allowed, the first "I'm here" at a facility saves where it is;
after that Docket starts the clock on its own when you pull in and asks when
you drive away. In the browser this only works while the app is open.

On a phone build (not Expo Go), `src/state/background.ts` also fences up to 20
saved facilities with expo-location geofencing, so it works with Docket
closed. A crossing is saved with its time and shown as a notification; the app
applies it when opened, so the clock starts at the moment you pulled in. Local
notifications also say 15 minutes before free time ends and when detention
starts. Needs "Always" location and notification permission, asked the first
time you tap "I'm here".

Claude reads three documents, each through its own Netlify Function (shared
code in `netlify/lib/readDocument.mts`). Nothing sent is stored.

- BOL photo → `read-bol`: the facility's in and out times.
- Rate con screenshot or PDF → `read-ratecon`: load number and stops, which
  open in Check your stops for the driver to confirm.
- Settlement screenshot or PDF → `read-settlement`: detention per load,
  matched to your claims by load number.

Still simulated and marked "Faked" in the UI: see "What's still faked" above.

### Reading documents (Claude API key)

The key lives only in Netlify, never in the app or the repo:

1. Get an API key at https://platform.claude.com (Settings → API keys).
2. Netlify → the site → Site configuration → Environment variables → Add
   `ANTHROPIC_API_KEY` (scope: Functions). Redeploy.

Without the key the app still works: the BOL photo is kept with no times read,
you type the load in yourself, and settlements are checked by hand. Locally, `npx expo start --web` has no functions; to try the
reader locally use `npx netlify-cli dev` with the key in `.env` (see
`.env.example`; `.env` is git-ignored).

### iOS

The same code runs on iPhone. `npx expo-doctor` passes and
`npx expo export --platform ios` bundles cleanly. Camera and photo-library
permission text is set in `app.json`. To try it on a phone today:

```sh
npx expo start           # then scan the QR code with the Expo Go app
```

Expo Go can't run background location. To test it, make a development build:
`npx eas-cli@latest build --profile development -p ios` (needs an Apple
Developer account to install on a phone) or `npx expo run:ios` on a Mac with
Xcode. Still to do: receiving a shared rate con (a share extension) and real
sign-in (a service that sends the texted code).

### TestFlight

`eas.json` is set up for TestFlight. From this folder, signed in with the Apple
ID that has the Developer Program membership:

```sh
npm install -g eas-cli
eas login                                  # your Expo account (free)
eas init                                   # first time only: links the project to Expo
eas build -p ios --profile production      # cloud build, about 15–30 min; makes the certificates
eas submit -p ios --latest                 # uploads to App Store Connect / TestFlight
```

Then in App Store Connect → Docket → TestFlight, add internal testers (your team,
no review) or an external group / public link (a short Beta App Review first).

- `EXPO_PUBLIC_API_BASE` in `eas.json` is the site whose Netlify functions read
  BOLs, rate cons and settlements. It must be the one with `ANTHROPIC_API_KEY` set.
- Build numbers count up on their own (`autoIncrement`, versions kept by EAS).
- `usesNonExemptEncryption: false` answers the export-compliance question, so
  builds go straight to testing.
- If Apple says the bundle ID `app.docket.driver` is taken, change
  `ios.bundleIdentifier` in `app.json` (e.g. `edu.cmu.docket`) and build again.
