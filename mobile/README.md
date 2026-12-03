<div align="center">

# 💸 FinTrack

**All your accounts, spending and investments in a single app.**

A mobile app to track balances, income, expenses and net worth, powered by real banking data through Open Finance.

![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![Pluggy](https://img.shields.io/badge/Pluggy-Open_Finance-6C47FF?style=for-the-badge)

</div>

---

## 📖 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Architecture](#-architecture)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Data Model](#-data-model)
- [Design Decisions](#-design-decisions)
- [Security](#-security)
- [Built to Scale](#-built-to-scale)
- [Getting Started](#-getting-started)
- [Roadmap](#-roadmap)

---

## 🎯 Overview

FinTrack aggregates data from multiple financial institutions using the [Pluggy API](https://pluggy.ai) and delivers a single view of:

- **Up-to-date balances** across all accounts
- **Categorized income and expenses**
- **Investments** across different banks, with allocation and returns
- **Net worth** over time

The project started as a personal tool with zero infrastructure cost, but it was designed from day one to become multi-user without a rewrite.

---

## ✨ Features

### Core

| Module | What it delivers |
| --- | --- |
| **Overview** | Total balance, income vs. expenses for the month, net worth (cash + investments) |
| **Transactions** | Unified list across all accounts, filterable by account, category, period and type |
| **Investments** | Positions by bank and asset type, returns and consolidated total |
| **Budgets** | Per-category limits, progress bars and alerts when a threshold is reached |
| **Accounts** | Sync status for each connection and a manual refresh button |

### Planned

- 🔁 Recurring expense and subscription detection
- 💳 Credit card tracking: current spend, closing date, due date and projection
- 📊 Month-over-month comparison by category
- 🏷️ Manual recategorization with rules, tags and notes
- 🔄 Transfers between own accounts flagged as neutral
- 🥧 Consolidated investment allocation (type, bank, issuer)
- 📈 Net worth evolution with daily snapshots
- 📅 Fixed income maturities (30/60/90 days)
- 🎯 Financial goals linked to accounts or investments
- 🔮 End-of-month balance projection
- 🔔 Notifications for large transactions, low balance and connection errors
- 🙈 Privacy mode, biometric lock and CSV export

---

## 🏗️ Architecture

The app **never talks to Pluggy directly**. The `clientSecret` would end up inside the app bundle, so every request goes through a thin proxy running on Cloudflare Workers.

```mermaid
flowchart LR
    subgraph Mobile["📱 App (Expo)"]
        UI[Screens / Expo Router]
        TQ[TanStack Query]
        ZS[Zustand]
        SS[(SecureStore)]
    end

    subgraph Edge["☁️ Cloudflare Workers"]
        PX[Proxy / Hono]
        KV[(apiKey cache)]
    end

    subgraph Firebase["🔥 Firebase"]
        FA[Auth]
        FS[(Firestore)]
    end

    PL[(Pluggy API)]

    UI --> TQ
    UI --> ZS
    TQ -->|ID token| PX
    PX -->|verify token| FA
    PX --> KV
    PX -->|apiKey| PL
    UI -->|sign in| FA
    UI -->|budgets, rules, snapshots| FS
    SS -.-> TQ
```

### Separation of concerns

| Layer | Responsibility | Persistence |
| --- | --- | --- |
| `src/api/` + `features/*/hooks` | Banking data from Pluggy through the Worker (read-only) | TanStack Query cache |
| `features/budgets/api` | User-owned data (budgets, rules, snapshots) | Firestore |
| `features/*/store` | UI state (filters, period, privacy mode) | Zustand |
| `src/lib/` | Pure functions: formatting, categorization, mappers | n/a |

### Transaction flow

```mermaid
flowchart LR
    A[Pluggy] --> B[Worker]
    B --> C[useTransactions]
    C --> D[mappers.ts]
    D --> E[categorize.ts]
    F[(txOverrides)] --> E
    G[(categoryRules)] --> E
    E --> H[Screen]
```

The final category follows a priority order: **manual override → user rules → Pluggy category**.

---

## 🧰 Tech Stack

**App**

- [Expo](https://expo.dev) + [Expo Router](https://docs.expo.dev/router/introduction/)
- [NativeWind](https://www.nativewind.dev) for Tailwind-based styling
- [TanStack Query](https://tanstack.com/query) for fetching, caching and pagination
- [Zustand](https://zustand-demo.pmnd.rs) for UI state
- [React Hook Form](https://react-hook-form.com) + [Zod](https://zod.dev) for forms and validation
- `expo-secure-store` and `expo-local-authentication` for on-device security
- `react-native-mmkv` for persisted cache
- [expo-charts](https://expokit.in/docs/charts) for charts — [Combo Chart](https://expokit.in/docs/charts/combo-chart), [Line Chart](https://expokit.in/docs/charts/line-chart), [Pie & Donut](https://expokit.in/docs/charts/pie-chart) and [Theming](https://expokit.in/docs/theming) (shared `vivid` palette)

**Backend**

- [Cloudflare Workers](https://workers.cloudflare.com) with [Hono](https://hono.dev) as the proxy
- Cloudflare KV for the apiKey cache
- [Firebase Auth](https://firebase.google.com/docs/auth) for identity
- [Cloud Firestore](https://firebase.google.com/docs/firestore) for user data

**Banking integration**

- [Pluggy](https://pluggy.ai) (Open Finance)

---

## 📁 Project Structure

A single repository with two independent projects, each with its own `package.json`:

```
fintrack/
├── mobile/
│   ├── app/
│   │   ├── _layout.tsx
│   │   ├── (auth)/
│   │   │   ├── _layout.tsx
│   │   │   └── login.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx
│   │   │   ├── transactions.tsx
│   │   │   ├── investments.tsx
│   │   │   ├── budgets.tsx
│   │   │   └── accounts.tsx
│   │   ├── transaction/[id].tsx
│   │   └── investment/[id].tsx
│   ├── src/
│   │   ├── features/
│   │   │   ├── auth/            api, hooks, schemas, screens
│   │   │   ├── overview/        components, hooks, screens
│   │   │   ├── transactions/    components, hooks, screens, store
│   │   │   ├── investments/     components, hooks, screens
│   │   │   ├── budgets/         api, components, schemas, screens
│   │   │   ├── accounts/        components, hooks, screens
│   │   │   └── privacy/         hooks, store
│   │   ├── api/
│   │   │   ├── client.ts
│   │   │   ├── endpoints.ts
│   │   │   ├── keys.ts
│   │   │   └── types.ts
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   └── layout/
│   │   ├── lib/
│   │   │   ├── queryClient.ts
│   │   │   ├── money.ts
│   │   │   └── mappers.ts
│   │   ├── types/
│   │   │   └── domain.ts
│   │   ├── theme/
│   │   └── config/
│   │       ├── env.ts
│   │       └── firebase.ts
│   ├── assets/
│   ├── app.config.ts
│   └── tailwind.config.js
│
├── worker/
│   ├── src/
│   │   ├── index.ts
│   │   ├── auth.ts
│   │   ├── pluggy.ts
│   │   └── env.ts
│   └── wrangler.toml
│
└── README.md
```

Routes in `app/` stay thin and only render screens exported by each feature. Everything else lives under `src/features/<feature>`.

---

## 🗄️ Data Model

Everything in Firestore is scoped per user:

```
users/{uid}
  ├── items/{itemId}
  ├── budgets/{categoryId}
  ├── categoryRules/{ruleId}
  ├── txOverrides/{transactionId}
  ├── snapshots/{yyyy-MM-dd}
  └── goals/{goalId}
```

```ts
export type Cents = number;

export interface Item {
  pluggyItemId: string;
  connectorName: string;
  nickname?: string;
  createdAt: number;
}

export interface Budget {
  categoryId: string;
  limit: Cents;
  alertAt: number;
}

export interface CategoryRule {
  id: string;
  contains: string;
  categoryId: string;
  priority: number;
}

export interface TxOverride {
  categoryId?: string;
  tags?: string[];
  note?: string;
  ignored?: boolean;
  isInternalTransfer?: boolean;
}

export interface Snapshot {
  date: string;
  cash: Cents;
  investments: Cents;
  netWorth: Cents;
  byType: Record<string, Cents>;
  byInstitution: Record<string, Cents>;
}

export interface Goal {
  id: string;
  name: string;
  target: Cents;
  linkedAccountId?: string;
  deadline?: string;
}
```

Firestore security rule:

```
match /users/{uid}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

---

## 🧠 Design Decisions

| Decision | Rationale |
| --- | --- |
| **Money stored as integer cents** | Avoids floating-point errors. Conversion happens only at display time |
| **Transactions are not persisted in Firestore** | Lowers cost, avoids duplicating banking data and simplifies privacy compliance. Only user-owned data (`txOverrides`) is stored |
| **Mappers between Pluggy and the domain** | No screen knows the Pluggy format. Swapping providers touches a single layer |
| **Categorization as a pure function** | Easy to test and predictable |
| **Sign normalization** | Credit cards and checking accounts use different signs. Spending is always negative in the domain |
| **Snapshots generated by the app** | Pluggy only exposes current state. The first open of the day writes a snapshot, with no extra infrastructure |
| **`useInfiniteQuery` for transactions** | The Pluggy endpoint is paginated |
| **Fixed proxy routes** | No generic passthrough: the Worker exposes only `/accounts`, `/transactions`, `/investments` and `/refresh` |

### Synchronization

Pluggy data only changes when an item is updated. The refresh button calls `PATCH /items/{id}` through the Worker and invalidates the queries when it completes. Item status (`UPDATED`, `LOGIN_ERROR`, `WAITING_USER_INPUT`) is surfaced on the accounts screen to signal when re-authentication is needed.

---

## 🔒 Security

**Backend**

- `clientId` and `clientSecret` live only as Worker secrets, never in the app
- Firebase ID token verified on every route
- `uid` allowlist while the app is personal-use
- Pluggy apiKey cached and renewed before it expires
- Per-user rate limiting
- No logging of payloads, balances or tokens

**App**

- Session token stored in `expo-secure-store`
- Encrypted persisted cache (MMKV with the key held in SecureStore)
- Biometric lock on app open
- Privacy mode to hide values
- No credentials in `EXPO_PUBLIC_*` variables

---

## 🚀 Built to Scale

Although it is a personal project, the architecture avoids decisions that would block a commercial version:

- Data modeled per `uid`, with no hardcoded `itemId` in code
- **Pluggy Connect** flow planned: the Worker issues a `connectToken` and the app opens the widget so each user can connect their own accounts
- Firestore rules already multi-tenant

Before commercializing, the following will be required:

- A paid Pluggy plan and a contract with them
- A privacy policy and terms of service
- Explicit consent and a data deletion flow (LGPD)

---

## ⚙️ Getting Started

### Prerequisites

- Node.js 20+
- A [Pluggy](https://dashboard.pluggy.ai) account with a `clientId` and `clientSecret`
- A Firebase project with Authentication and Firestore enabled
- A Cloudflare account

### Worker

```bash
cd worker
npm install
npx wrangler secret put PLUGGY_CLIENT_ID
npx wrangler secret put PLUGGY_CLIENT_SECRET
npx wrangler secret put FIREBASE_PROJECT_ID
npx wrangler deploy
```

### App

```bash
cd mobile
npm install
cp .env.example .env
npx expo start
```

App environment variables (`.env`):

```
EXPO_PUBLIC_API_URL=https://your-worker.workers.dev
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
```

> ⚠️ Never put `PLUGGY_CLIENT_SECRET` in the app. `EXPO_PUBLIC_*` variables are inlined into the bundle.

### Development and production variants

The app config is dynamic (`app.config.ts`) and picks the app identity from the
build type of the Expo command:

|                        | Development             | Production          |
| ---------------------- | ----------------------- | ------------------- |
| Display name           | `Fintrack (DEV)`        | `Fintrack`          |
| Android application id | `com.luk3mn.mobile.dev` | `com.luk3mn.mobile` |
| iOS bundle identifier  | `com.luk3mn.mobile.dev` | `com.luk3mn.mobile` |
| Deep link scheme       | `fintrack-dev://`       | `fintrack://`       |

Since the ids differ, both builds can be installed on the same device. Each
install keeps its own app data (session, storage, MMKV and SecureStore), so the
development app and your real data never mix.

The raw Expo commands are all you need on Android:

```bash
npx expo start                          # Metro for Fintrack (DEV)
npx expo run:android                    # debug build of Fintrack (DEV)
npx expo run:android --variant release  # release build of Fintrack
```

A missing `--variant` means a debug build and therefore the DEV identity;
`--variant release` selects the production identity. `app.config.ts` keeps the
generated `android/` identity (application id, app label and deep link scheme) in
sync before the build, so switching between the two does not require running
`prebuild` each time.

For iOS the native identity is baked into the Xcode project at prebuild time, so
use the scripts below (or run `APP_VARIANT=production npx expo prebuild --clean
-p ios` first) when switching to the production bundle identifier.

Equivalent npm scripts are available as shortcuts:

```bash
npm start                # Metro for Fintrack (DEV)
npm run android:dev      # debug build of Fintrack (DEV)
npm run ios:dev          # debug build of Fintrack (DEV)
npm run android:release  # release build of Fintrack (production)
npm run ios:release      # release build of Fintrack (production)
npm run android:prod     # debug build of Fintrack (production)
npm run ios:prod         # debug build of Fintrack (production)

npm run start:prod       # Metro for the production variant
npm run prebuild:dev     # regenerate native projects for development
npm run prebuild:prod    # regenerate native projects for production
```

The scripts pass `APP_VARIANT` explicitly and keep the iOS native project in
sync. You can also set `APP_VARIANT=development|production` yourself to override
the identity derived from the build type.

| Goal                     | Command                       | Installed app    |
| ------------------------ | ----------------------------- | ---------------- |
| Develop with Metro       | `npm run android`             | `Fintrack (DEV)` |
| Use DEV away from the PC | `npm run android:dev-release` | `Fintrack (DEV)` |
| Build the real app       | `npm run android:release`     | `Fintrack`       |

A debug build still needs Metro. To use the DEV app away from your computer,
build a standalone release APK instead — it keeps the `Fintrack (DEV)` name and
the `.dev` id, but embeds the JS bundle:

```bash
npm run android:dev-release
```

With EAS, both `development` (dev client, needs Metro) and `preview` (standalone
internal APK) set `APP_VARIANT=development` and produce the side-by-side `.dev`
app. `production` keeps the real app identity:

```bash
npx eas-cli@latest build --profile preview --platform android
npx eas-cli@latest build --profile production --platform android
```

You can also use different backends per variant without touching shared
configuration by creating gitignored `*.local` files, which Expo loads on top
of `.env`:

- `.env.development.local` → used by local development builds
- `.env.production.local` → used by production/release builds

---

## 🗺️ Roadmap

- [x] Architecture and data model
- [ ] Worker: authentication, apiKey cache and fixed routes
- [ ] API hooks and mappers
- [ ] Overview screen with balance and net worth
- [ ] Transactions list with pagination and filters
- [ ] Investments
- [ ] Category budgets
- [ ] Refresh and connection status
- [ ] Snapshots and net worth evolution
- [ ] Recurring expenses, goals and balance projection
- [ ] Notifications, widget and CSV export
- [ ] Pluggy Connect flow for multi-user support

---

<div align="center">

Built with ☕ and React Native

</div>
