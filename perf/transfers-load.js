import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000';
const START_BALANCE = 500;

// Treat 201 (success) and 422 (insufficient funds) as expected responses,
// so http_req_failed only counts real failures like 500, 403 or 400
http.setResponseCallback(http.expectedStatuses(200, 201, 422));

const transfersOk = new Counter('transfers_ok');
const transfersRejected = new Counter('transfers_insufficient_funds');

export const options = {
  stages: [
    { duration: '10s', target: 20 },
    { duration: '20s', target: 50 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    checks: ['rate>0.99'],
  },
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function authHeaders(token) {
  return { ...JSON_HEADERS, Authorization: `Bearer ${token}` };
}

// Creates one user and two accounts with equal balances
export function setup() {
  const username = `transfer_user_${Date.now()}`;
  const password = 'LoadTest@123';

  http.post(
    `${BASE_URL}/auth/register`,
    JSON.stringify({ username, password }),
    { headers: JSON_HEADERS }
  );

  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ username, password }),
    { headers: JSON_HEADERS }
  );
  const token = loginRes.json('token');

  const createAccount = () =>
    http.post(
      `${BASE_URL}/accounts`,
      JSON.stringify({ currency: 'USD', initialBalance: START_BALANCE }),
      { headers: authHeaders(token) }
    );

  const accountA = createAccount().json('id');
  const accountB = createAccount().json('id');

  return { token, accountA, accountB };
}

export default function (data) {
  // Alternate direction so money moves both ways
  const forward = Math.random() < 0.5;
  const from = forward ? data.accountA : data.accountB;
  const to = forward ? data.accountB : data.accountA;
  const amount = Math.floor(Math.random() * 400) + 1;

  // Unique idempotency key per request
  const key = `k6-${__VU}-${__ITER}-${Date.now()}`;

  const res = http.post(
    `${BASE_URL}/transfers`,
    JSON.stringify({ fromAccountId: from, toAccountId: to, amount }),
    { headers: { ...authHeaders(data.token), 'Idempotency-Key': key } }
  );

  check(res, {
    'transfer is 201 or 422': (r) => r.status === 201 || r.status === 422,
  });

  if (res.status === 201) {
    transfersOk.add(1);
  } else if (res.status === 422) {
    transfersRejected.add(1);
  }
}

// Money invariant: total across both accounts must not change
export function teardown(data) {
  const headers = { headers: authHeaders(data.token) };
  const a = http.get(`${BASE_URL}/accounts/${data.accountA}`, headers).json('balance');
  const b = http.get(`${BASE_URL}/accounts/${data.accountB}`, headers).json('balance');

  console.log(`Final balances: A=${a}, B=${b}, total=${a + b}`);

  check(null, {
    'money is conserved (sum equals start total)': () =>
      a + b === START_BALANCE * 2,
    'no account went negative': () => a >= 0 && b >= 0,
  });
}
