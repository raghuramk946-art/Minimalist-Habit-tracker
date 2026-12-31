# Security Audit & Hardening Report — Minimalist Habit Tracker (`MYDAY`)

- **Repository:** `https://github.com/raghuramk946-art/Minimalist-Habit-tracker`
- **Firebase Project:** `myday-8a542`
- **Audit Scope:** `.firebaserc`, `.gitignore`, `README.md`, `app.js`, `dev-server.js`, `firebase.json`, `google_sheets_tracker.html`, `index.html`, `package.json`, `style.css`, `vercel.json`, and Git history
- **Audit Date:** 2026-12-31

> **UI & Feature Preservation:** No redesign, theme change, color/typography change, or feature removal was performed. All edits were minimal, targeted security hardening changes.

---

## 1. Executive Summary

The repository had **no exposed Admin SDK credentials, service account private keys, OAuth client secrets, or refresh tokens** in current files or Git history. The only key present (`AIzaSy...` in `app.js` and `google_sheets_tracker.html`) is a **public Firebase Web Client API key**.

However, **two Critical** and **three High** severity vulnerabilities were found and remediated locally:
1. Plaintext password storage and an authentication-bypass fallback in `localStorage`.
2. Missing `firestore.rules` file (no version-controlled database access control).
3. Cross-Site Scripting (XSS) via unescaped `innerHTML` / attribute interpolation and a shadowed `escapeHtml()` function.
4. Directory traversal, sensitive file exposure, and wildcard interface binding in `dev-server.js`.
5. Insecure clickjacking/CORS headers (`X-Frame-Options: ALLOWALL`, `Access-Control-Allow-Origin: *`) and missing CSP/HSTS/security headers in `vercel.json` and `firebase.json`.

---

## 2. Security Vulnerabilities Discovered

| # | Severity | Area | Vulnerability | Status |
| --- | --- | --- | --- | --- |
| 1 | **Critical** | Authentication (`app.js`, `google_sheets_tracker.html`) | `handleLocalSaasAuth()` stored **plaintext passwords** in `localStorage` under `notion_habit_local_auth_users`. Worse, on login failure it **overwrote the stored user and logged the attacker in anyway**. `initLocalAuthFallback()` trusted an unsigned `notion_habit_active_local_user` JSON blob in `localStorage`. | **Fixed** |
| 2 | **Critical** | Cloud Firestore (`firestore.rules`, `firebase.json`) | No `firestore.rules` existed in the repo and `firebase.json` had no `firestore` rules entry. | **Fixed locally** (requires manual deploy) |
| 3 | **High** | Frontend XSS (`app.js`, `google_sheets_tracker.html`) | `habit.name`, `habit.emoji`, and `habit.id` were interpolated unescaped into `innerHTML` and HTML attributes (`title`, `data-id`). A duplicate `escapeHtml()` definition silently shadowed the first one and omitted single-quote (`'`) escaping. | **Fixed** |
| 4 | **High** | Local Dev Server (`dev-server.js`) | Raw `path.join(__dirname, req.url)` allowed directory traversal, served dotfiles/configs (`.env`, `.git/config`, `.firebaserc`, `dev-server.js`, `package.json`), accepted any HTTP method, leaked `error.code`, lacked security headers, and bound to all interfaces (`0.0.0.0`). | **Fixed** |
| 5 | **High** | Deployment Headers (`vercel.json`, `firebase.json`) | `X-Frame-Options: ALLOWALL` (non-standard, attempts to disable clickjacking protection), `Access-Control-Allow-Origin: *`, and missing `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. Firebase Hosting `public: "."` did not ignore server/config/report files. | **Fixed locally** (requires deploy) |
| 6 | **Medium** | Firebase Config Override (`app.js`, `google_sheets_tracker.html`) | `getFirebaseConfig()` loaded an unvalidated Firebase config object from `localStorage` (`notion_habit_firebase_config`), enabling backend redirection / credential phishing if tampered with. | **Fixed** |
| 7 | **Medium** | CSV Export (`app.js`, `google_sheets_tracker.html`) | Unescaped double quotes and no neutralization of spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) — CSV Formula Injection risk. (`app.js` also had a `day` vs `d` `ReferenceError` in CSV export.) | **Fixed** |
| 8 | **Medium** | State Sanitization (`app.js`) | `validateAndSanitizeState()` did not block prototype-polluting keys (`__proto__`, `constructor`, `prototype`), month/day/id formats, string lengths, or map/list counts. | **Fixed** |
| 9 | **Medium** | Shared-Device Privacy (`app.js`, `google_sheets_tracker.html`) | Logout did not clear the departing user's cached `localStorage` workspace (`notion_habit_os_user_${uid}`) or in-memory `undoStack`/`redoStack`. Legacy plaintext-password keys also lingered if previously created. | **Fixed** (IndexedDB offline persistence caveat remains — see §8) |
| 10 | **Medium** | Git Protection (`.gitignore`) | `.gitignore` only excluded `node_modules/`, `.DS_Store`, and `*.log` — missing `.env*`, service account keys, private keys, `.vercel/`, backups, and IDE files. | **Fixed** |
| 11 | **Medium** | Legacy Bundle (`google_sheets_tracker.html`) | Despite its name, this file contains **no Google Sheets API integration**. It is an older standalone single-file copy of the app with stale schema (lacks `monthlyHabits`) and legacy client-side subscription code referencing `users/{uid}/subscription/current`. Auth/XSS/CSV/config issues were patched in place, and `subscription` is denied by `firestore.rules`. | **Mitigated** (see §8 & §9) |
| 12 | **Medium** | Supply Chain (`index.html`, `google_sheets_tracker.html`) | Firebase SDK `<script>` tags loaded from `https://www.gstatic.com/firebasejs/10.12.2/` without Subresource Integrity (`integrity` + `crossorigin="anonymous"`). | **Open — Manual step** |
| 13 | **Low** | Error Handling (`app.js`, `google_sheets_tracker.html`) | Auth form fell back to raw `err.message` for unknown Firebase errors, potentially leaking internal details. | **Fixed** |
| 14 | **Low** | Input Length Bounds (`index.html`) | `habitNameInput`, `authFullNameInput`, and `editDisplayNameInput` lacked HTML `maxlength` attributes matching validation limits. | **Fixed** |
| 15 | **Low** | Public Firebase Web Config (`app.js`, `google_sheets_tracker.html`) | Firebase Web client config is visible in frontend code. This is expected/public by design, **not** a secret, but requires Google Cloud API key referrer restrictions and App Check. | **Informational — Manual step** |
| 16 | **Low** | Documentation (`README.md`) | References `node server.js` instead of `node dev-server.js` (renamed earlier in Git history). | **Open — Minor doc note** |

---

## 3. Secrets & Git History Audit

A scan across the entire Git history (`git log --all`) found **zero** occurrences of:
- `PRIVATE KEY` / `private_key`
- `service_account`
- `client_secret` / `GOCSPX`
- `refresh_token` / `access_token`
- `.env` files or credential JSON files

Tracked files in Git history: `.firebaserc`, `.gitignore`, `app.js`, `dev-server.js`, `firebase.json`, `google_sheets_tracker.html`, `index.html`, `package.json`, `README.md`, `server.js` (old name before rename to `dev-server.js`), `style.css`, `vercel.json`.

### Public Identifiers vs Actual Secrets
- **Public identifiers (safe to stay in frontend):**
  - `apiKey` (`AIzaSy...`), `authDomain`, `projectId` (`myday-8a542`), `storageBucket`, `messagingSenderId`, `appId`, `measurementId`.
  - These identify your Firebase project to Google's client SDKs. Removing them would break Firebase Auth & Firestore. Protect them via **Firestore Security Rules**, **HTTP referrer restrictions**, **Authorized Domains**, and **Firebase App Check**.
- **Actual secrets (never commit or expose in frontend):**
  - Firebase Admin SDK / service account JSON keys (`private_key`)
  - OAuth client secrets (`GOCSPX-...`), refresh tokens, access tokens
  - Google Sheets API service account credentials or private Apps Script secrets

No credential rotation is required for committed secrets because none were found — though applying API key referrer restrictions (§9) is strongly recommended.

---

## 4. Google Sheets Integration Audit

- **Finding:** There is **no Google Sheets API, OAuth flow, Apps Script webhook, or service account integration** anywhere in the repository.
- The file named `google_sheets_tracker.html` is an older **single-file standalone HTML bundle** of the same Habit Tracker app (CSS + HTML + inline JS) using Firebase Auth/Firestore.
- The only spreadsheet-related feature is client-side CSV export (`downloadCsv()`), which is now protected against CSV Formula Injection and fixed for the `day` vs `d` `ReferenceError` in `app.js`.
- **If you add live Google Sheets sync in the future:** never place service account keys or OAuth refresh tokens in `app.js` or HTML. Route spreadsheet writes through a **Vercel Serverless Function** (`/api/...`) or **Cloud Function** that verifies the caller's Firebase ID token (`admin.auth().verifyIdToken(...)`) and reads secrets strictly from server-side environment variables.

---

## 5. Files Modified & Fixes Implemented

| File | What Changed & Why |
| --- | --- |
| `firestore.rules` *(new)* | Strict default-deny Firestore Security Rules enforcing owner-only access (`request.auth.uid == uid`), disabling collection listing (`allow get`, `allow list: if false`), validating schemas/types/sizes, binding `email`/`ownerEmail` to `request.auth.token.email`, enforcing immutable identity fields & server timestamps, and explicitly denying `users/{uid}` and `users/{uid}/subscription/{docId}`. |
| `firebase.json` | Wired `"firestore": { "rules": "firestore.rules" }`, expanded hosting `ignore` list (excluding `dev-server.js`, `firestore.rules`, `vercel.json`, `package.json`, `README.md`, `SECURITY_AUDIT.md`), and added matching security headers. |
| `vercel.json` | Removed invalid `X-Frame-Options: ALLOWALL` and wildcard `Access-Control-Allow-Origin: *`. Added `Content-Security-Policy` (allowing Firebase/Google Fonts and `frame-ancestors 'self' https://www.notion.so https://*.notion.so` to preserve documented Notion embeds), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`. |
| `dev-server.js` | Bound strictly to `127.0.0.1`, restricted methods to `GET`/`HEAD`, added safe URI decoding, null-byte/backslash/dotfile/traversal checks, strict static file allowlist, `fs.realpath` containment verification, generic error responses, UTF-8 charsets, and security headers. |
| `.gitignore` | Added comprehensive exclusions for `.env` / `.env.*` (preserving `!.env.example`), Firebase/Google service account JSONs, private keys/certs, local DBs/backups, `.vercel/`, build outputs, logs, and OS/IDE files. |
| `app.js` | Removed `LOCAL_USERS_KEY`, `initLocalAuthFallback()`, `handleLocalSaasAuth()`, and all reads/writes of `notion_habit_active_local_user`. Added startup cleanup of legacy plaintext-password keys. Added fail-closed Firebase Auth handling & safe error code mapping. Used normalized `user.email` on signup for strict Firestore rule matching. Escaped `habit.name`, `habit.emoji`, and `habit.id` in all HTML/attribute sinks and removed shadowed duplicate `escapeHtml()`. Hardened `validateAndSanitizeState()` against prototype pollution and unbounded payloads. Added `csvSafeCell()` and fixed `day` → `d` bug in `downloadCsv()`. Validated custom Firebase config via `isValidFirebaseConfig()`. Cleared departed user's `localStorage` cache and undo/redo stacks on sign-out. |
| `google_sheets_tracker.html` | Applied the same Auth, XSS, CSV formula injection, Firebase config validation, normalized signup email, safe error mapping, legacy storage cleanup, and logout cache-clearing fixes to the standalone single-file bundle. |
| `index.html` | Added `maxlength="120"` on `#habitNameInput` and `maxlength="100"` on `#authFullNameInput` and `#editDisplayNameInput`. |

---

## 6. Verification & Tests Performed

### Automated checks actually run and passed
1. **JavaScript syntax checks:** `node --check app.js`, `node --check dev-server.js`, and extracted inline `<script>` check for `google_sheets_tracker.html` — all exited `0`.
2. **JSON config validation:** `vercel.json`, `firebase.json`, `.firebaserc`, `package.json` — all valid JSON.
3. **Static pattern verification:** Confirmed zero remaining occurrences of `LOCAL_USERS_KEY`, `handleLocalSaasAuth`, `initLocalAuthFallback`, `ALLOWALL`, and `Access-Control-Allow-Origin` across `app.js`, `google_sheets_tracker.html`, `vercel.json`, `firebase.json`, and `dev-server.js`. Confirmed `escapeHtml` is defined exactly once in `app.js` and `google_sheets_tracker.html`.
4. **Helper security unit tests (Node):** Passed for `escapeHtml()` (including single/double quotes & angle brackets), `csvSafeCell()` (formula neutralization + RFC-4180 quote doubling), and `isValidFirebaseConfig()` (accepts valid Firebase domains, rejects arbitrary domains & empty API keys).
5. **Local `dev-server.js` runtime tests (18/18 passed):**
   - `GET /`, `/app.js`, `/style.css`, `/google_sheets_tracker.html` → `200` with `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
   - `GET /../../Windows/win.ini`, `/%2e%2e/dev-server.js`, `/%2e%2e%2fpackage.json`, `/.env`, `/.firebaserc`, `/.git/config`, `/dev-server.js`, `/firebase.json`, `/vercel.json`, `/package.json`, `/README.md`, `/firestore.rules` → `404`.
   - `POST /index.html` → `405`.
   - `GET /%E0%A4%A` (malformed percent-encoding) → `400`.

### Not testable in this offline sandbox (verify manually)
- Firebase Auth live flows (signup, login, logout, password reset, persistent session).
- Firestore Security Rules compilation and emulator unit tests (`firebase` CLI is not installed in this environment).
- Cross-user unauthorized read/write tests against the live Firestore project.
- Live Vercel deployment headers and Notion iframe embedding.

---

## 7. Remaining Risks

1. **CSP `'unsafe-inline'` for `script-src`:** Retained solely so the inline `<script>` inside `google_sheets_tracker.html` continues to execute. If you remove or externalize that inline script (or restrict CSP per route in `vercel.json`), you can tighten `script-src` to remove `'unsafe-inline'` on `/`.
2. **Stale schema in `google_sheets_tracker.html`:** The standalone bundle's `state` lacks `monthlyHabits`, so saving from `/google_sheets_tracker.html` against the hardened `firestore.rules` will be denied until removed or brought in sync with `app.js`.
3. **Offline IndexedDB persistence on shared devices:** Firestore `enablePersistence({ synchronizeTabs: true })` caches signed-in user data in IndexedDB. On logout, `localStorage` and undo/redo history are cleared, but IndexedDB cache remains until explicitly cleared (browser storage or calling `firestoreDb.terminate()` + `firestoreDb.clearPersistence()`).
4. **Email verification not yet enforced in rules:** `firestore.rules` intentionally allows unverified authenticated users to access their own workspace so existing login/signup flows keep working immediately.
5. **Nested Firestore map/list depth:** CEL rules cannot iterate dynamic map keys inside `monthlyHabits` or `logs`; top-level size bounds and Firestore's 1 MiB document cap apply. Splitting monthly logs into per-month documents would allow stricter per-entry rules in the future.
6. **Subresource Integrity (SRI) missing on Firebase CDN scripts:** `integrity` + `crossorigin="anonymous"` hashes could not be fetched/verified in this offline environment.

---

## 8. Manual Actions You Must Perform

1. **Test and deploy `firestore.rules`:**
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules --dry-run
   firebase deploy --only firestore:rules
   ```
   Verify in Firebase Console → Firestore Database → Rules that the active ruleset matches `firestore.rules`.
2. **Restrict the Firebase Web API Key (Google Cloud Console):**
   - Go to **Google Cloud Console → APIs & Services → Credentials** for project `myday-8a542`.
   - Edit the browser key (`AIzaSy...`) → **Application restrictions → Websites (HTTP referrers)** and allow only your Vercel domain(s), `https://myday-8a542.firebaseapp.com/*`, and `http://localhost:3000/*`.
   - Under **API restrictions**, restrict to only the APIs your web app uses (Identity Toolkit API, Token Service API, Cloud Firestore API, Firebase Installations API).
3. **Configure Firebase Authentication hardening (Firebase Console):**
   - **Authentication → Settings → Authorized domains:** keep only your Vercel domain(s), `myday-8a542.firebaseapp.com`, and `localhost` (if developing locally).
   - **Authentication → Settings → User actions:** enable **Email enumeration protection** and configure strong **Password policy** (min 8 chars, require uppercase/number/symbol if desired).
   - **Optional future upgrade:** add an email verification prompt in the UI and then add `request.auth.token.email_verified == true` to `firestore.rules`.
4. **Enable Firebase App Check:**
   - In **Firebase Console → App Check**, register your web app with **reCAPTCHA v3** (or Enterprise) and enforce App Check on **Cloud Firestore** after verifying legitimate traffic.
5. **Check Realtime Database / Storage rules:**
   - If you ever enabled Firebase Realtime Database or Cloud Storage on `myday-8a542` (neither is used by this app), confirm their Console rules are set to deny all read/write access.
6. **Decide on `google_sheets_tracker.html`:**
   - If you no longer need the legacy single-file HTML bundle, consider removing it or redirecting `/google_sheets_tracker.html` → `/` so users cannot hit the stale schema and so `'unsafe-inline'` can be removed from `script-src`.
7. **Decide on Notion embedding:**
   - `vercel.json` and `firebase.json` currently allow framing only from `'self'`, `https://www.notion.so`, and `https://*.notion.so`. If you do **not** embed MYDAY in Notion, tighten `frame-ancestors` to `'none'` and add `X-Frame-Options: DENY`.
8. **Add SRI hashes to Firebase SDK `<script>` tags** in `index.html` (and `google_sheets_tracker.html` if kept) by downloading the exact 10.12.2 files locally and computing SHA-384 hashes (`openssl dgst -sha384 -binary file.js | openssl base64 -A`).
9. **Verify Vercel deployment & end-to-end tests:**
   - Confirm no private keys or backend secrets are set with client-exposed prefixes in Vercel Dashboard → Settings → Environment Variables.
   - After pushing and deploying, test: signup (including mixed-case email), login, logout, password reset, habit CRUD, CSV export, refresh persistence, and cross-account isolation (Account B cannot read/write Account A's `users/{uidA}/habits/workspace`).
   - Verify live HTTP headers via `curl -I https://<your-vercel-domain>/`.

---

## 9. Final Security Assessment

With the code fixes applied here, the critical client-side authentication bypass, plaintext password storage, XSS sinks, CSV injection, `dev-server.js` traversal/exposure, and insecure HTTP headers are resolved.

Once you **deploy `firestore.rules`**, **restrict your API key & authorized domains**, **enable Email Enumeration Protection**, and **run the end-to-end checklist in §8**, the application will be in a strong, production-ready security posture while retaining its exact existing design and functionality.
