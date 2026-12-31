## Preview 0.5 hosting candidate

This branch includes the corrected Saudi dates and the Scriptable widget improvements from previews 0.4 and 0.4.1. It adds an opt-in same-origin PHP relay. See [hosting setup](hosting/README.md). Validate the PHP integration on the target host and automatic scheduling during an iPhone widget refresh before acceptance. The notes below describe the earlier public baseline.

# MiladCore | ميلاد — public review snapshot

Current baseline: preview 0.3 (2026-12-30). Personal-use, Arabic RTL iPhone-first PWA. This repository is public for code review; the live preview remains private and is separate. No personal calendar data, private hosting configuration, or Library references are included.

## Run and review

Requires Node.js 22+ and a modern browser. No npm dependencies for the current PWA.

`node --test tests/*.test.mjs`

`python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`

Open http://127.0.0.1:8000. For iPhone use a trusted HTTPS deployment. In `dist/Milad-Scriptable.js`, set `MILAD_WEB_URL` to your own HTTPS deployment if desired before copying the script into Scriptable. The private preview URL is the only functional substitution from the deployed application; the private hosting metadata is excluded.

- [Original design specification (redacted public copy)](docs/MiladCore_Project_Specification_V1.0.md)
- [MC-00 proof of concept](archive/MC-00/MC_00_REPORT.md) — historical evidence, not a claim of final acceptance.
- [Current test suite](tests/)

The following development notes record the progression, not formal final acceptance. The original private Site Git history is not imported; this is a verified public baseline.

# MiladCore preview 0.1 — MC-01 development
Owner authorized publishing the actual preview on 30 Dec 2026 after reporting passing customization, cancellation and offline tests in MC-00; reboot and manual-interaction confirmation deferred expressly. MC-00 not formally closed; its private site remains independent. Preview-only, not V1.0 production.

Implemented: Arabic RTL responsive PWA, selected icon cropped from approved artwork (master 434x434, maskable padded), three identities light/dark/system, five tabs, Gregorian-centered dual date calendar day/week/month/year, preliminary date tools on browser Intl/Umm al-Qura, Gregorian one-off appointment CRUD/archive/search via IndexedDB, local settings, service-worker shell, link to existing test bridge only. No real appointment payload is sent to Scriptable. No backend or outbound APIs. Official Saudi dates are withheld until verified. The foundation is modular native browser JavaScript/IndexedDB for this preview; proposed React/TypeScript/Vite/Dexie are not yet adopted because dependency availability was not established. Do not mark MC-01 fully complete.

Validation: Node 22 date tests, JS syntax validation; Chromium preview visually checked desktop, conversion, create/edit/archive/restore/delete, persistent event on reload, all six appearances and preference persistence. A browser-extension log was observed unrelated to site code. The final calendar abbreviation and edge guard were applied after browser check and covered by syntax/date tests. Mobile Safari PWA install, icon mask, small width checks, offline actual and final calendar view regression pending; no claim of reference date engine certification. Need test on owner's iPhone. Build/regenerate with current static dist, production site authorization limited to preview.

## Preview 0.2 — owner feedback 30 Dec 2026
- Dual-calendar inputs for both endpoints of service duration, duration/age, conversion, addition, weekday, workdays and completion date. Gregorian and Hijri year/month/day result blocks with elapsed civil days; introductory device-based Umm al-Qura range not independently certified. Completion date is arithmetic, not legal retirement eligibility. Age and date difference combined with two modes.
- Personal events may now have five reminder offsets (at time, 10m, 1h, 1d, 1w); untimed event default 09:00 Asia/Riyadh. Browser stores data locally without schema reset.
- Milad companion (new script name Milad, not MC00) supports widget theme/content/selected event, multiple pending local notifications, stable IDs, scoped cancellation and acknowledgement. Transfer through clipboard with minimized dates/IDs, no personal titles or notes, no data in URL. Generic notifications. User explicitly confirms sync and pastes receipt; re-sync after edit/delete. Current limit 32 future reminders; stale revisions rejected for same client, replacement pairing explicitly confirmed. Widget refresh controlled by iOS. iOS delivery/reboot/offline tests pending for the new companion and not equivalent to the earlier owner-verified POC.
- 35/35 Node tests (date, projection, adapter in a simulated Scriptable environment); browser verified dual-calendar duration, completion, appointment reminders, copy of script/payload, simulated acknowledgment, deletion and pending status. Last minor auto-scroll/clipboard gesture tweaks passed syntax and Node checks; iPhone validation remains pending.

## Preview 0.3 — 30 Dec 2026
Owner confirmed v0.2 widget and notification delivery. On a paired installation, relevant event changes and widget settings request a new local snapshot automatically (clipboard preparation in user gesture, durable local save before releasing payload, foreground Scriptable run on iOS when permitted). No background or silent cross-app execution is promised. No receipt is fabricated; manual retry/receipt remains available. The replacement Milad script accepts same-client auto snapshots without another confirmation and keeps explicit pairing for new clients. Updated notification routing removes forced Safari opening and opens a Scriptable notice directing the owner to the installed home-screen app; sender icon remains Scriptable, and direct PWA launch not solved. Reconcile migrates previously scheduled notifications to the new route. Widget URL unchanged. Saudi source snapshot (30 Dec 2026) includes public salary date, pension, social security, Citizen Account (attributed secondary source), MOE dates, and national dates; recurring projections are estimates and religious actual days await announcement. Sources are available in each card. Tests 39/39; Chromium verified visible Saudi cards and source links, existing sync setup, and auto payload request on event creation. Actual iPhone launch/paste permissions, notification tap routing and update application require owner test. No backend or schema reset.
