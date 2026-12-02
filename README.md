# FinCore: Digital Banking & Payment Gateway Test Platform

[![PR Tests](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/pr-tests.yml/badge.svg)](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/pr-tests.yml)
[![Nightly Sharded Tests](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/nightly.yml/badge.svg)](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/nightly.yml)

An API test automation framework for a small banking and payments service (Express + TypeScript, in-memory storage), built with Playwright and BDD (Gherkin). The app is intentionally small; the effort goes into the tests: functional, security, concurrency, contract and performance testing, all running in CI.

Full approach, risks and limitations: [docs/test-strategy.md](docs/test-strategy.md)

## What is covered

- Auth, accounts, transfers and payments APIs
- Payment state machine and idempotency (including parallel same-key requests)
- Race conditions and double-entry ledger invariants
- Security: auth bypass, IDOR, cross-user idempotency, token expiry
- Contract validation with zod (strict schemas)
- Performance with k6: baseline, ramp-up and transfer load with a money-conservation check

## Tech stack

| Area | Tools |
|---|---|
| App under test | Node 22, Express, TypeScript, tsx |
| Test framework | Playwright Test, playwright-bdd (Gherkin), zod |
| Performance | k6 |
| CI | GitHub Actions |

## Architecture

```mermaid
flowchart LR
    subgraph Tests["Test layer"]
        F[Gherkin features] --> S[Step definitions]
        S --> C[ApiClient]
        S --> Z[zod contracts]
        S --> D[Data factories]
        K[k6 load scripts]
    end

    subgraph App["System under test (Express, in-memory)"]
        A[Auth middleware]
        I[Idempotency middleware]
        AC[Accounts]
        T[Transfers + account locks]
        P[Payments state machine]
    end

    C -->|HTTP| A
    K -->|HTTP| A
    A --> AC
    A --> I
    I --> T
    I --> P

    subgraph CI["GitHub Actions"]
        PR[PR workflow]
        N[Nightly 3 shards + merge]
    end

    CI -.->|runs| Tests
```

## Project structure

```
app/src/          Express app (auth, accounts, transfers, payments, middleware)
api/              ApiClient wrapper used by the steps
contracts/        zod schemas for response contracts
data/             Test data factories
fixtures/         Playwright fixtures (apiClient, per-scenario context)
step-definitions/ Gherkin step implementations
tests/features/   12 feature files
perf/             k6 load test scripts
docs/             Test strategy
.github/workflows/ PR and nightly pipelines
```

## Run locally

```
npm ci
npm test
npm run report
```

`npm test` generates the BDD specs and runs all scenarios. Playwright starts three app instances itself (ports 3000, 3001 and 3002), so there is nothing to start manually. No browsers are needed.

### Load tests (k6)

Start the app in one terminal, then run k6 in another:

```
npm run start:app
k6 run perf/login-accounts.js
k6 run perf/login-accounts-ramp.js
k6 run perf/transfers-load.js
```

Restart the app before each run so balances and tokens start clean.

## CI

- **PR Tests:** runs on every push and pull request to main and uploads the HTML report as an artifact. About 19 s measured.
- **Nightly Sharded Tests:** scheduled for 02:00 IST (also manually triggerable), runs 3 shards and merges the blob reports into one HTML report. About 58 s measured, slower than the single-machine run: for 87 small API tests the per-machine setup and merge job cost more than sharding saves. It is kept so the pipeline scales as the suite grows.

## Results

- **Functional and security suite:** 87 scenarios passing locally and in CI.
- **Defects found by the tests:** shared-reference bug in the idempotency cache, check-then-act race (double spend) on transfers, idempotency key reserved too late (parallel duplicates executed), login bypass, and payments IDOR. Details in the test strategy.
- **Mutation check:** 4 injected defects, all caught by the suite.
- **Performance (localhost, k6 and app on one machine):**

| Test | Load | Result |
|---|---|---|
| Baseline | 10 VUs, 30 s | p95 6.66 ms, 0% errors |
| Ramp-up | up to 300 VUs | about 1660 req/s, p95 223 ms, 0% errors |
|