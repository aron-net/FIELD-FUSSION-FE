# Host Application

This React Native host is the primary Android and iOS app. The root
`pnpm start` command starts its Metro development server.

## Setup

Install dependencies for all apps in root directory of this monorepo:

```
pnpm install
```

### Browser build foundation

Build the existing host for browsers with:

```
pnpm --filter host web:build
```

The static output is written to `packages/host/dist/web`. The browser build is
an installable PWA where the browser supports installation. Its service worker
precaches only the generated application shell, hashed static build assets,
manifest, and icons. It never caches API requests or authenticated responses.
The offline shell explains which features require a connection. Browser
authentication is scoped to the current tab's `sessionStorage` session so a
reload can restore it; see the security tradeoff below.
Browser geolocation requires a secure context (HTTPS or localhost). Browser
farm-activity records remain account-scoped in IndexedDB and are not changed by
service-worker updates. The standalone farm-record screen is not part of this
queue. Review the backend CORS allowlist before production use.

To build the real-browser offline-storage test page:

```
pnpm --filter host exec rspack build --config rspack.web.storage-test.config.mjs --mode development
```

Serve `packages/host/dist/web-storage-tests` on a dedicated localhost port and
open it in an isolated browser profile. The harness uses synthetic accounts,
reloads the page to verify IndexedDB persistence, and stubs `fetch`; it does not
contact the backend.

Install pods:

```
pnpm pods
```

Pods might sometimes be outdated, and they might fail to install, in that case you can update them by running:

```
pnpm pods:update
```

### Run

Start the Metro development server from the repository root:

```
pnpm start
```

Run Android:

```
pnpm run:android
```

Authentication, profile, farm, weather, and AI requests use
`https://field-fussion-be.onrender.com/api` by default. To point the app at a
local backend, set `FARM_API_BASE_URL` before starting Metro so Babel inlines
it into the JavaScript bundle. For the Android emulator:

```
FARM_API_BASE_URL=http://10.0.2.2:5000/api pnpm --filter host start
```

Use a host-reachable address instead of `10.0.2.2` on physical devices.
Android allows these local HTTP URLs only in debug builds; release builds
require HTTPS.

### Frontend authentication contract

The client sends `POST /auth/login` with `{phoneNumber, pin}` and
`POST /auth/register` with `{phoneNumber, pin, firstName, lastName, email}`.
Both require JSON responses shaped as
`{success: true, data: {token: string, user?: object}}`. Profile reads use
`GET /users/me` with `Authorization: Bearer <token>` and
`Content-Type: application/json`; the expected response is
`{success: true, data: {user: {firstName, lastName, phoneNumber, ...}}}`.
Profile updates use `PUT /users/me` with `{firstName, lastName, email}`.
This client contract uses `/users/me`, not `/auth/me`; confirm the staging
backend implements these exact routes and response envelopes.

For browser deployments, the backend CORS policy must allow the deployed PWA
origin. Preflight responses must allow `POST`, `GET`, `PUT`, and `OPTIONS`,
and the `Content-Type` and `Authorization` headers; actual responses must
include `Access-Control-Allow-Origin` for that origin. JSON login/register
requests and authenticated profile requests require preflight. The client
doesn't send cookies (`credentials: include`); profile auth uses the Bearer
header. Browser network or CORS failures reject `fetch` without an HTTP status;
the frontend must preserve the stored session for retry. On web, a confirmed
`401` or `403` during session restore clears the session; a temporary network
failure leaves it unverified. Native session restore uses Keychain without an
online profile check. The PWA stores its token and sanitized profile in
`sessionStorage` so the same tab can restore after reload; it does not persist
plaintext PIN, password, or passcode fields. `sessionStorage` is tab-scoped, but
same-origin JavaScript (including injected scripts) can read it, so browser
sessions remain exposed to XSS and should use short-lived tokens.

`FARM_API_BASE_URL` is an optional build-time override; if unset, the client
uses the configured default above. No auth change alters sync identifiers:
farm-record sync uses `offlineId`, while marketplace orders use
`Idempotency-Key`. Server-side route, CORS, and idempotency behavior must be
confirmed against staging; this repository does not include that backend.

The Home screen's **Record farm activity** form saves entries to local storage
first. Pending entries are sent to the authenticated `/farm-records/sync`
endpoint in batches of up to 500 when connectivity is available. They remain
queued if the request fails or the account is not signed in. Transient failures
retry with jittered exponential backoff for up to five attempts, after which
records remain available for manual retry. `getFarmRecordSyncStatus()` exposes
pending, syncing, failed, and conflict counts for sync badges.

The Marketplace tab reads seller listings and orders from the backend. Its
**Market prices** section reads historical Uganda commodity-price observations
from the public `/market-prices` backend endpoint (WFP via HDX). These reference
prices are not live seller offers and do not represent every product or farm
input. Ordering is available through the backend; payment is not connected.
Development builds show clearly labeled sample listings and supplier cards when
no live listings are available. These examples cannot be ordered and are not
included in release builds.

From the **My Farm** map, farmers can add a farm, edit its name, address, and
drawn boundary, or soft-delete it after confirmation. The Account profile
shortcut opens the authenticated profile editor. The backend currently accepts
farm-record sync but does not expose a record-history endpoint, so the app
shows pending records rather than claiming to display a server history.

## Language support

The app defaults to English. Farmers can select English or Luganda in **Profile**;
the preference is saved on the device. AI advice, chat, and image-assessment
requests also include the selected language so the backend asks Gemini to
respond accordingly.

## AI farming assistant

The Home screen can show a daily plan based on the selected farm, local forecast,
and a regional SoilGrids topsoil estimate. Tap **Chat with farming assistant**
to ask a question or attach a crop/animal photo. Soil results are estimates, not
field tests; photo assessments are not confirmed diagnoses.

AI chat and photo analysis require the backend's Gemini integration to be
configured with `GEMINI_API_KEY`. Keep that key only in the backend host's
secret environment; do not put it in Metro or the mobile app. See
`AI_SETUP.md` in the `ezyfarm-backend` repository for endpoint and deployment
details. The app aborts AI requests that have not completed after 45 seconds
and shows a retryable timeout message. Google controls free-tier quotas and
availability. iOS builds need CocoaPods installed after adding the image-picker
native module:

```
pnpm --filter host pods
```

Run iOS or Android app (ios | android):

```
pnpm run:host:<platform>
```
