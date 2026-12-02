# FinCore Test Strategy

## 1. Purpose

FinCore is a small digital banking and payment API (Express + TypeScript, in-memory storage) built as the system under test. The focus of this repository is the test framework around it: functional, security, concurrency, contract and performance testing, run in CI.

## 2. Scope

**In scope**

- Auth: register, login, token expiry
- Accounts: creation, read, ledger
- Transfers: double-entry ledger, insufficient funds, validation
- Payments: create, capture, refund state machine
- Idempotency for payments and transfers
- Authorization (ownership checks) and security negatives
- Concurrency and performance of transfers

**Out of scope**

- UI testing (the product is an API only)
- Persistent storage, real databases, real payment providers
- Multi-instance deployment, network failures, real production infrastructure

## 3. Risk areas and how each is tested

| Risk | Why it matters | Test approach | Feature file |
|---|---|---|---|
| Double spend | Parallel transfers could overdraw an account | Parallel requests against a slow server, ledger invariant | race-conditions |
| Duplicate processing | Client retries could charge twice | Same-key replay, different-body 422, parallel same-key | idempotency, transfer-idempotency |
| Illegal state changes | Refunding an uncaptured payment | State transition matrix | payment-states |
| Auth bypass | Login without credentials | Negative login and missing/invalid token tests | security-auth |
| IDOR | Reading another user's data | Second "attacker" user against owned resources | security-idor |
| Cross-user replay | Idempotency key shared across users | Same key, different users | security-idempotency |
| Stale sessions | Tokens valid forever | Short-TTL server | security-token-expiry |
| API shape drift | Silent response changes | zod strict contracts | accounts, payments, transfers |

## 4. Test types and tools

| Type | Tool | Notes |
|---|---|---|
| Functional API (BDD) | Playwright + playwright-bdd (Gherkin) | 87 scenarios, no browsers needed |
| Contract | zod `.strict()` schemas | Extra or missing fields fail the test |
| Concurrency | Plain `fetch` + `Promise.all` | Server with `TRANSFER_DELAY_MS=100` widens the race window |
| Security | Playwright + second user | Auth, IDOR, idempotency isolation, expiry |
| Performance | k6 | Baseline, ramp-up, transfer load with money-conservation check |
| CI | GitHub Actions | PR workflow plus nightly sharded workflow |

## 5. Test environments

Playwright starts three instances of the app:

- Port 3000: normal server for regular tests
- Port 3001: slow server (`TRANSFER_DELAY_MS=100`) for race tests
- Port 3002: short-lived tokens (`TOKEN_TTL_MS=1000`) for expiry test

## 6. CI/CD

- **PR Tests:** runs on every push and pull request to main, uploads the HTML report as an artifact (about 19 s measured).
- **Nightly Sharded Tests:** scheduled at 02:00 IST, runs 3 shards and merges blob reports into one HTML report. Measured about 58 s, slower than the single-machine run, because per-machine setup and the merge job outweigh the gain for 87 small API tests. Sharding is kept so the pipeline scales as the suite grows.

## 7. Performance results (localhost, k6 and app on the same machine)

| Test | Load | Result |
|---|---|---|
| Baseline (login + read account) | 10 VUs, 30 s, with think time | p95 6.66 ms, 0% errors |
| Ramp-up (login + read account) | up to 300 VUs, no think time | about 1660 req/s, p95 223 ms, 0% errors |
| Transfers, small balances | up to 50 VUs, 40 s | about 58k transfers, 11.6k insufficient-funds rejections, total balance conserved, no negative balance |

## 8. Defects found by the tests

| Defect | Found by | Fix |
|---|---|---|
| Idempotency cache stored a live object reference, replay returned changed status | Payment idempotency tests | `structuredClone` snapshot |
| Check-then-act race allowed double spend | Race tests | Per-account locks with sorted order |
| Idempotency key stored after response, parallel same-key requests all executed | Race tests | In-flight reservation |
| Login succeeded for unregistered user without password | Auth bypass tests (failed first, then fixed) | Strict input and user checks |
| Payments readable by other users (IDOR) | IDOR tests (failed first, then fixed) | Ownership check, 403 |

Cross-user idempotency isolation and token expiry tests were written alongside the fix or feature, so they are regression protection rather than defects caught.

## 9. Mutation check

Four defects were injected manually (insufficient-funds check removed, credit ledger entry skipped, ledger ownership check removed, idempotency user scope removed). The suite caught all four. Limitation: these were "remove a check" style mutations and the tests were written with knowledge of that code, so this does not prove the suite is complete.

## 10. Known limitations and open decisions

- In-memory storage; no persistence or restart behavior tested
- k6 and the app ran on one machine, so numbers are not production figures
- Load test checks the end state only, and the ledger is not verified after load
- `POST /payments` does not validate `accountId` (payments are not connected to accounts yet)
- Non-owner access returns 403; returning 404 would leak less information (trade-off to decide)
- Ledger response shape is asserted loosely