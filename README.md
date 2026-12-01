# FinCore: Digital Banking & Payment Gateway Test Platform

[![PR Tests](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/pr-tests.yml/badge.svg)](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/pr-tests.yml)
[![Nightly Sharded Tests](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/nightly.yml/badge.svg)](https://github.com/vaibhavkumar2001/Fincore-Automation-Project/actions/workflows/nightly.yml)

An API test automation framework for a small banking and payments service (Express + TypeScript), built with Playwright and BDD (Gherkin).

## What is covered

- Auth, accounts, transfers and payments APIs
- Payment state machine and idempotency (including parallel same-key requests)
- Race conditions and double-entry ledger invariants
- Security: auth bypass, IDOR, cross-user idempotency, token expiry
- Contract validation with zod

## Run locally

```
npm ci
npm test
npm run report
```

## CI

- **PR Tests:** runs on every push and pull request to main, uploads the HTML report as an artifact.
- **Nightly Sharded Tests:** runs every night at 02:00 IST, shards the suite across 3 machines and merges the reports.