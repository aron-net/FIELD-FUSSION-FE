# EzyFarm

EzyFarm is a React Native agricultural app for farmers, buyers, and
agribusinesses. It runs on Android and iOS and brings together farm mapping,
crop and harvest records, activities, marketplace browsing, weather, and AI
crop guidance.

## Run the native app

Requirements: Node.js 24.18 or newer and pnpm 11.20.0.

```sh
pnpm install
pnpm start
```

`pnpm start` runs Metro for the React Native host. In a second terminal, launch
the app with `pnpm run:android`, or `pnpm --filter host ios` on macOS. The host
loads the native EzyFarm feature screens and also supports a PWA.

For browser setup and host-specific development details, see
[packages/host/README.md](packages/host/README.md). The frontend's expected
backend routes and request/response formats are documented in
[docs/BACKEND_API_CONTRACT.md](docs/BACKEND_API_CONTRACT.md).

Farm and crop records are stored locally where noted; server-backed farm,
weather, and AI features require connectivity and backend configuration.
Marketplace listings use the backend. The reference-price tab shows historical
Uganda commodity-price observations from WFP via HDX; these are not live seller
offers and do not cover every product or farm input. Checkout is not connected
to payment. AI guidance is decision support, not a confirmed diagnosis.

## Quality checks

```sh
pnpm lint
pnpm test
pnpm typecheck
pnpm format:check
```
