# EzyFarm

EzyFarm is an offline-first agricultural platform for farmers, buyers, and
delivery partners. The goal is to bring farm management, crop intelligence,
sales, marketplace workflows, and logistics into one application that remains
useful when connectivity is limited.

## Project Vision

EzyFarm is being built as a React Native mobile app with a future PWA and
backend. Farmers should be able to record farm activity, manage inventory,
track sales, get weather and AI-assisted crop guidance, sell produce, and
arrange transportation from one place.

The most important product requirement is offline-first operation:

1. User actions are written to local storage immediately.
2. The UI remains usable without an internet connection.
3. Pending changes are placed in a synchronization queue.
4. Changes are synchronized with the backend when connectivity returns.
5. Idempotent client transaction IDs prevent duplicate sales, orders, and
   deliveries during retries.

## Planned Product Areas

- Authentication with phone and PIN, including secure offline sign-in after a
  device has been enrolled online.
- Farm, field, crop, and activity management.
- Inventory, supplies, sales, customers, and payments.
- Weather, climate information, crop health support, and AI recommendations.
- Marketplace listings, buyers, orders, and seller workflows.
- Driver discovery, delivery assignments, and logistics tracking.
- Local data storage, sync queues, retries, conflict handling, and migrations.

AI results are decision-support information, not guaranteed diagnoses. Crop
health analysis should encourage farmers to inspect their crops and seek expert
confirmation when appropriate.

## Current Repository

The current implementation is the React Native foundation for EzyFarm:

| Package         | Responsibility                                                                     |
| --------------- | ---------------------------------------------------------------------------------- |
| `packages/host` | Native application shell, navigation, authentication flow, and native dependencies |
| `packages/auth` | Login, registration, PIN recovery, account, and authentication state               |
| `packages/sdk`  | Shared theme, types, hooks, providers, and service utilities                       |

The farm, inventory, marketplace, logistics, offline sync, and backend modules
are planned product areas and are not yet implemented in this repository.

## Requirements

- Node.js 24.18 or newer
- pnpm 11.20.0
- Android Studio for Android development
- Xcode and CocoaPods for iOS development on macOS

Install dependencies:

```bash
pnpm install
```

## Running the App

Start the React Native development server:

```bash
pnpm start
```

Run the Android app:

```bash
pnpm run:android
```

Run the iOS app on macOS:

```bash
pnpm --filter host ios
```

Install iOS native dependencies after adding or changing native packages:

```bash
pnpm --filter host pods
```

## Quality Checks

```bash
pnpm lint
pnpm test
pnpm typecheck
pnpm format:check
```

## Development Branch

Active development happens on the `development` branch. The `main` branch is
reserved for stable project milestones.
