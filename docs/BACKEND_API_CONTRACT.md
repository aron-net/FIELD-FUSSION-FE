# Backend API Contract

This documents the frontend contract implemented in the auth and host service
modules. It is not a claim that the backend currently implements these routes.
The host also calls OpenStreetMap Nominatim and Open-Meteo directly as described
below.

## Base URL, headers, and CORS

`FARM_API_BASE_URL` is trimmed and used as the complete API root; trailing
slashes are removed. If unset or blank, the root is
`https://field-fussion-be.onrender.com/api`. The frontend appends route paths
such as `/users/me`, so a staging override must include its API prefix (for
example, `https://staging.example/api`). This is a build-time setting.

- Authenticated app API calls send `Authorization: Bearer <token>` and
  `Content-Type: application/json`, including GET requests.
- Login, registration, and PIN recovery calls are unauthenticated and send
  `Content-Type: application/json`.
- Market prices and backend weather reads are unauthenticated. No API call
  includes cookies.
- Successful JSON responses generally use `{ "success": true, "data": ... }`.
  Auth recovery endpoints also require `success: true`; error responses should
  include a string `message` where possible.

For browser/PWA deployments, return `Access-Control-Allow-Origin` for the
deployed app origin on preflight and actual responses. `OPTIONS` preflights
must allow `GET, POST, PUT, DELETE, OPTIONS` and the request headers
`Authorization, Content-Type, Idempotency-Key`. The client does not use
credentialed CORS.

## App API endpoints

`None` means no Bearer token is sent; `Bearer` means the request requires the
saved access token.

### Authentication

| Method and path                    | Auth | Request                                            | Expected success response                                   |
| ---------------------------------- | ---- | -------------------------------------------------- | ----------------------------------------------------------- |
| `POST /auth/login`                 | None | `{ phoneNumber, pin }`                             | `{ success: true, data: { token: string, user?: object } }` |
| `POST /auth/register`              | None | `{ phoneNumber, pin, firstName, lastName, email }` | Same token/user envelope as login                           |
| `POST /auth/forgot-pin`            | None | `{ phoneNumber }`                                  | `{ success: true, data?: ... }`                             |
| `POST /auth/verify-forgot-pin-otp` | None | `{ phoneNumber, otp }`                             | `{ success: true, data?: ... }`                             |
| `POST /auth/reset-pin`             | None | `{ phoneNumber, newPin }`                          | `{ success: true, data?: ... }`                             |

Login and registration require a non-empty `data.token`; `data.user` is
optional and is not deeply validated here. The PIN recovery calls pass through
`data` without further shape validation.

### User profile

The frontend uses **`/users/me`, not `/auth/me`**.

| Method and path | Auth   | Request                          | Expected success response                                                                                |
| --------------- | ------ | -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GET /users/me` | Bearer | No body                          | `{ success: true, data: { user: { firstName, lastName, phoneNumber, email?, id?, role?, isActive? } } }` |
| `PUT /users/me` | Bearer | `{ firstName, lastName, email }` | Same user envelope                                                                                       |

The profile reader requires string `firstName`, `lastName`, and `phoneNumber`.
Email is normalized to an empty string if absent. During browser session
restore, HTTP `401` or `403` clears the saved session; network/server failures
leave it available for retry.

### Farms and farm records

| Method and path           | Auth   | Request                                                                                                                           | Expected success response                       |
| ------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `GET /farms`              | Bearer | No body                                                                                                                           | `{ success: true, data: Farm[] }`               |
| `GET /farms/:id`          | Bearer | No body                                                                                                                           | `{ success: true, data: Farm }`                 |
| `POST /farms`             | Bearer | `{ name, center: { latitude, longitude }, boundary: { type: "Polygon", coordinates: [[[longitude, latitude], ...]] }, address? }` | `{ success: true, data: Farm }`                 |
| `PUT /farms/:id`          | Bearer | Partial `{ name, description, center, boundary, address, image }`                                                                 | `{ success: true, data: Farm }`                 |
| `DELETE /farms/:id`       | Bearer | No body                                                                                                                           | Successful JSON response; its `data` is ignored |
| `POST /farm-records/sync` | Bearer | `{ records: [{ offlineId, cropType, activity, quantity, unit, timestamp }] }`                                                     | `{ success: true, ... }`                        |

Farm create sends a closed GeoJSON exterior ring in `[longitude, latitude]`
order. The center uses named `{ latitude, longitude }` fields. Farm reads
expect JSON; the farm parser also accepts a successful raw farm/list body, but
the envelope above is the consistent contract.

Farm-record sync sends at most 500 records per request. `offlineId` is the
stable client-generated identifier, scoped to the signed-in owner. The backend
must treat a repeat of the same owner and `offlineId` with the same payload as
idempotent and must not create another record. Reusing an `offlineId` with
different activity data is a conflict and should return HTTP `409`. The sync
request does **not** send an `Idempotency-Key` header.

### Crops, activities, and harvests

These endpoints use Bearer auth and JSON headers. Optional `farmId` values are
URL-encoded query parameters.

| Method and path              | Request                                                                                                                                                | Expected `data`  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| `GET /crops?farmId=:id`      | No body; omit query when no farm is selected                                                                                                           | `Crop[]`         |
| `POST /crops`                | `{ farmId, cropType, variety?, plantedDate, expectedHarvestDate?, areaAcres, stage?, fertilizerUsed? }`                                                | `Crop`           |
| `GET /activities?farmId=:id` | No body; omit query when no farm is selected                                                                                                           | `FarmActivity[]` |
| `POST /activities`           | `{ farmId, cropId?, type, title, date, laborCount?, laborCostUGX?, inputCostUGX?, notes?, status? }`                                                   | `FarmActivity`   |
| `GET /harvests?farmId=:id`   | No body; omit query when no farm is selected                                                                                                           | `Harvest[]`      |
| `POST /harvests`             | `{ farmId, cropId, harvestDate, quantity, unit, totalWeightKg, grade?, storageLocation?, estimatedPricePerUnitUGX?, buyerName?, soldStatus?, notes? }` | `Harvest`        |

All responses use `{ success: true, data: ... }`. `Crop`, `FarmActivity`, and
`Harvest` fields are represented by their corresponding TypeScript types in
`packages/host/src/services/productionApi.ts`.

### Weather

| Method and path                             | Auth | Request           | Expected success response                               |
| ------------------------------------------- | ---- | ----------------- | ------------------------------------------------------- |
| `GET /weather?latitude=:lat&longitude=:lon` | None | Query coordinates | `{ success: true, message: string, data: WeatherData }` |

The response `data` is expected to contain location/timezone metadata and
optional `current`, `hourly[]`, and `daily[]` forecast values. The client
validates the envelope and that `data` is an object, then maps the available
weather fields. If the backend call fails or returns an invalid response, the
client falls back to `GET https://api.open-meteo.com/v1/forecast` with
`latitude`, `longitude`, `current`, `hourly`, `daily`, `timezone=auto`, and
`forecast_days=7`. The `current` fields are temperature, humidity, apparent
temperature, precipitation, rain, showers, weather code, cloud cover, wind
speed/direction/gusts, and FAO evapotranspiration. `hourly` requests those
fields plus precipitation probability. `daily` requests weather code,
temperature/apparent-temperature high and low, sunrise/sunset, precipitation
and rain/showers sums, precipitation hours/probability, maximum wind/gusts,
dominant wind direction, and FAO evapotranspiration. Exact provider query
fields:

- `current`: `temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,et0_fao_evapotranspiration`
- `hourly`: same as `current`, plus `precipitation_probability`
- `daily`: `weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,precipitation_sum,rain_sum,showers_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,et0_fao_evapotranspiration`

Its response must contain numeric `latitude` and `longitude`, plus a `current`
object.

### AI assistant

All AI routes use Bearer auth and JSON headers. Their success envelope must
contain `success: true` and `data`.

| Method and path                             | Request                                                                                  | Expected `data`                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `GET /ai/soil?latitude=:lat&longitude=:lon` | Farm center coordinates                                                                  | `{ texture, sandPercent, siltPercent, clayPercent, pH, depth, source, cached, caution }` |
| `POST /ai/advice`                           | `{ context, language }` (`language` defaults to `"en"`)                                  | `{ advice: string, model: string }`                                                      |
| `POST /ai/chat`                             | `{ message, history, context, language }`; client sends at most the last 8 history turns | `{ reply: string, model: string }`                                                       |
| `POST /ai/diagnose`                         | `{ imageBase64, mimeType, subject: "crop" \| "animal", note, context, language }`        | `{ assessment: string, model: string }`                                                  |

AI calls time out client-side after 45 seconds.

### Marketplace

All routes use Bearer auth and JSON headers. Successful responses require
`{ success: true, data: ... }`.

| Method and path                                             | Request                                                                                                            | Expected `data`        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| `GET /marketplace/products?search=:text&category=:category` | Both query parameters optional                                                                                     | `MarketplaceProduct[]` |
| `POST /marketplace/products`                                | `{ harvestId, priceUGX }`                                                                                          | `MarketplaceProduct`   |
| `PUT /marketplace/products/:id`                             | `{ priceUGX, availableStock }`                                                                                     | `MarketplaceProduct`   |
| `GET /marketplace/orders`                                   | No body                                                                                                            | `MarketplaceOrder[]`   |
| `POST /marketplace/orders`                                  | `{ items: [{ productId, quantity }], deliveryMethod, deliveryAddress, contactPhone }` and `Idempotency-Key: <key>` | `MarketplaceOrder`     |

The order idempotency key is a header, not a JSON field. The UI holds a key for
an order attempt and reuses it when retrying the same unchanged order payload.
The backend should return the original order for a repeat request with that
key, rather than creating another order. Reject reuse of a key with a different
payload as HTTP `409`. Payment collection is not implemented by this client.

### Market prices

| Method and path      | Auth | Query parameters                                                                                                          | Expected success response                                   |
| -------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `GET /market-prices` | None | `search?`, `priceType?` (`Retail` or `Wholesale`), `fromDate?`, `toDate?`, `limit` (default `25`), `offset` (default `0`) | `{ success: true, message: string, data: MarketPricePage }` |

`MarketPricePage` contains source/license metadata, freshness and pagination
fields, and `prices[]` observations. The client does not send an Authorization
header for this route.

### External farm-place search

Farm-place autocomplete calls Nominatim directly, not the app API:

`GET https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&countrycodes=ug&q=:query`

It sends `Accept-Language: en` and a frontend User-Agent, expects a JSON array
with `display_name`, `lat`, and `lon`, and filters results to Uganda. This
endpoint is not part of the backend API contract. The exact User-Agent is
`EzyFarm/1.0 (farm map place search)`.

## Status and idempotency behavior

- Any non-2xx response is an error to the relevant client. Where available, a
  string `message` in the JSON body is shown; otherwise the client uses a
  status-based fallback message.
- For `/farm-records/sync`, `409` marks every record in that submitted batch as
  `CONFLICT`. Use it for an `offlineId` collision with mismatched data; exact
  retries must remain idempotent.
- For a saved browser session, `401`/`403` from `GET /users/me` means the token
  is invalid/expired and the frontend clears it. Transient network errors and
  server errors preserve the session.
- Server `5xx` errors fail the current request. Farm-record sync retains the
  queued records and retries with backoff; the weather client attempts its
  Open-Meteo fallback. Other listed clients surface the failure without a
  general automatic retry.

## Staging verification checklist

Use a staging-only API root, disposable test accounts, and test farm/order data.
Do not substitute the production default or use production credentials.

1. **CORS preflight:** send an `OPTIONS` request from the deployed staging PWA
   origin to `/users/me`; verify the origin, methods, and `Authorization`,
   `Content-Type`, and `Idempotency-Key` are allowed. Also verify the actual
   response carries `Access-Control-Allow-Origin`.
2. **Auth and profile:** test login/register envelopes, then call
   `GET /users/me` with the returned Bearer token. Test an expired/invalid token
   and confirm the profile endpoint returns `401` or `403`. Verify
   `PUT /users/me` accepts only the documented profile fields.
3. **Farm and offline replay:** exercise farm CRUD and submit one
   `/farm-records/sync` record. Repeat the identical request with the same
   `offlineId` and confirm only one server record exists; resend that ID with a
   changed payload and verify `409`.
4. **Other app routes:** use Postman or `curl` to verify the documented
   crops/activities/harvests, weather, AI, and market-price routes, their
   authentication requirements, query/body fields, and `{ success, data }`
   envelopes. Confirm a backend weather error permits the Open-Meteo fallback.
5. **Order idempotency:** submit a staging order with a unique
   `Idempotency-Key`; repeat the same body and key and verify the same order is
   returned. Verify changed-body reuse is rejected. Do not connect live payment
   or logistics workflows until staging behavior and ownership are confirmed.

Example safe staging probes (set these variables to staging values only):

```sh
export STAGING_API_BASE_URL="https://<staging-host>/api"
export STAGING_PWA_ORIGIN="https://<staging-pwa-host>"

curl -i -X OPTIONS "$STAGING_API_BASE_URL/users/me" \
  -H "Origin: $STAGING_PWA_ORIGIN" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization,content-type,idempotency-key"

curl -i "$STAGING_API_BASE_URL/users/me" \
  -H "Origin: $STAGING_PWA_ORIGIN" \
  -H "Authorization: Bearer $STAGING_TOKEN" \
  -H "Content-Type: application/json"
```

## Source references

- `packages/auth/src/services/AuthApi.ts`
- `packages/auth/src/services/UserApi.ts`
- `packages/auth/src/services/apiConfig.ts`
- `packages/host/src/services/apiConfig.ts` (re-export)
- `packages/host/src/services/farmApi.ts`
- `packages/host/src/services/productionApi.ts`
- `packages/host/src/services/weatherApi.ts`
- `packages/host/src/services/aiApi.ts`
- `packages/host/src/services/marketplaceApi.ts`
- `packages/host/src/services/marketPriceApi.ts`
- `packages/host/src/database/syncQueue.js` and `syncQueue.web.js`
