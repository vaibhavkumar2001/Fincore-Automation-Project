import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    // Less than 1% of requests may fail
    http_req_failed: ['rate<0.01'],
    // 95% of requests must finish under 300 ms
    http_req_duration: ['p(95)<300'],
    // All functional checks must pass
    checks: ['rate>0.99'],
  },
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Runs once before the load starts: creates one user and one account
export function setup() {
  const username = `load_user_${Date.now()}`;
  const password = 'LoadTest@123';

  const registerRes = http.post(
    `${BASE_URL}/auth/register`,
    JSON.stringify({ username, password }),
    { headers: JSON_HEADERS }
  );
  check(registerRes, { 'setup: register returns 201': (r) => r.status === 201 });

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
  check(accountRes, { 'setup: account returns 201': (r) => r.status === 201 });

  return { username, password, accountId: accountRes.json('id') };
}

// Runs repeatedly for every virtual user
export default function (data) {
  const loginRes = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ username: data.username, password: data.password }),
    { headers: JSON_HEADERS }
  );
  const loginOk = check(loginRes, {
    'login returns 200': (r) => r.status === 200,
    'login returns a token': (r) => !!r.json('token'),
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

  // Small think time between iterations, like a real user
  sleep(1);
}
