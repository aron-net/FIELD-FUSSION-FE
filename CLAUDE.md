# EzyFarm Repository Guide

## Package Manager

This project uses pnpm 11.20.0 and Node.js 24.18 or newer.

```bash
pnpm install
pnpm start
pnpm run:android
pnpm --filter host ios
pnpm --filter host pods
```

## Workspace Packages

- `packages/host` is the React Native shell, navigation, local database, and native configuration.
- `packages/auth` provides authentication and account screens.
- `packages/sdk` provides shared types, theme, hooks, providers, and services.

Keep native dependencies in `packages/host`. Shared JavaScript utilities belong
in `packages/sdk`; feature screens belong in the host or a future EzyFarm
workspace package.

## Product Scope

EzyFarm is an offline-first farming platform. Planned areas include farm and
crop management, inventory, sales, AI-assisted crop support, weather,
marketplace workflows, and logistics. Do not reintroduce the removed fintech
Trading, Wallet, Kraken, or Module Federation demo surfaces.

## Development

Active development happens on the `development` branch. Run these checks before
opening a pull request:

```bash
pnpm lint
pnpm test
pnpm typecheck
pnpm format:check
```

The Android and iOS native projects under `packages/host` are required app
sources. Do not remove them as unused folders. Installed `node_modules` and
native build output are local generated artifacts and are not committed.
