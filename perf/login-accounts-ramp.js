import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000';

export const options = {
  // Ramp up the number of virtual users in stages
  stages: [
    { duration: '10s', target: 20 },
    { duration: '20s', target: 100 },
    { duration: '20s', target: 300 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300'],
    checks: ['rate>0.99'],
  },
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Runs once before the load starts: creates one user and one account
export function setup() {
  const username = `ramp_user_${Date.now()}`;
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

  const accountRes = http.post(
    `${BASE_URL}/accounts`,
    JSON.stringify({ currency: 'USD', initialBalance: 1000 }),
    { headers: { ...JSON_HEADERS, Authorization: `Bearer ${token}` } }
  );

  return { username, password, accountId: accountRes.json('id') };
}

// No sleep here: each VU sends requests back to back to create real pressure
export default function (data) {
  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ username: data.username, password: data.password }),
    { headers: JSON_HEADERS }
  );
  const loginOk = check(loginRes, {
    'login returns 200': (r) => r.status === 200,
  });
  if (!loginOk) {
    return;
  }

  const token = loginRes.json('token');
  const accountRes = http.get(`${BASE_URL}/accounts/${data.accountId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  check(accountRes, {
    'get account returns 200': (r) => r.status === 200,
  });
}