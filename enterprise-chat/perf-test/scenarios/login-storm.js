import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';
import { BASE_URL } from '../lib/client.js';

/**
 * 登录风暴专项场景 — 专压 /auth/login 的 bcrypt CPU 开销
 *
 * 单用户聊天压测不覆盖登录路径（每 VU 只登录一次），
 * 真实场景「N 个员工同时打开 Office」是并发冷登录：
 * bcryptjs 单次哈希 ~100ms 级 CPU，会阻塞事件循环并拖垮并行的 chat 请求。
 *
 * 运行：
 *   EMAIL_PREFIX=k6user USER_COUNT=50 PASSWORD=xxx LOGIN_RATE=20 ./run.sh login-storm
 * 需要账号存在：先跑一次任意场景（多用户模式会自动注册），或 ENABLE_REGIST=true。
 * 服务器关闭注册时，请用 admin 预建 USER_COUNT 个 <EMAIL_PREFIX>N@domain 账号。
 */
const loginLatency = new Trend('login_duration_ms', true);
const loginFailure = new Rate('login_failures');

export const options = {
  scenarios: {
    storm: {
      // 恒定到达率：每秒发起 LOGIN_RATE 次完整登录（注册跳过，直接 login）
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.LOGIN_RATE || 20),
      timeUnit: '1s',
      duration: __ENV.DURATION || '2m',
      preAllocatedVUs: Number(__ENV.VUS || 50),
      maxVUs: Number(__ENV.MAX_VUS || 200),
    },
  },
  thresholds: {
    login_duration_ms: ['p(95)<500'],   // bcrypt 正常应在几十~几百 ms
    login_failures: ['rate<0.01'],
  },
};

function pickUser() {
  const prefix = __ENV.EMAIL_PREFIX || 'k6user';
  const count = Number(__ENV.USER_COUNT || 50);
  const domain = __ENV.EMAIL_DOMAIN || 'k6.local';
  const n = Math.floor(Math.random() * count) + 1;
  return `${prefix}${n}@${domain}`;
}

export default function () {
  const res = http.post(`${BASE_URL}/auth/login`,
    JSON.stringify({ email: pickUser(), password: __ENV.PASSWORD }),
    { headers: { 'Content-Type': 'application/json' }, timeout: '30s' }
  );
  loginLatency.add(res.timings.duration);
  const ok = res.status === 200 && res.json().code === 0;
  loginFailure.add(!ok);
  check(res, { 'login ok': () => ok });
  sleep(0.1);
}
