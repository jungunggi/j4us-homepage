'use strict';

const express = require('express');
const path = require('path');
require('dotenv').config();
const { sendEmail } = require('./js/mail');

const app = express();
const PORT = process.env.PORT || 3000;
app.disable('x-powered-by');
// Configure only your actual reverse proxy, e.g. TRUST_PROXY=loopback for local Nginx.
// Do not trust arbitrary X-Forwarded-For headers by setting this to true.
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY);
app.use(express.json({ limit: '32kb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '32kb', parameterLimit: 20 }));

const defaultOrigins = ['https://j4us.co.kr', 'https://www.j4us.co.kr'];
const allowedOrigins = new Set((process.env.CONTACT_ALLOWED_ORIGINS || defaultOrigins.join(','))
  .split(',').map(value => value.trim()).filter(Boolean));
const counters = new Map();
const windowMs = 15 * 60 * 1000;
const configuredLimit = Number(process.env.CONTACT_RATE_LIMIT);
const rateLimit = Number.isInteger(configuredLimit) && configuredLimit >= 1 && configuredLimit <= 100
  ? configuredLimit : 5;
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, value] of counters) if (value.reset <= now) counters.delete(key);
}, 60000);
sweep.unref();

function hasRateCapacity(req, res) {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  let record = counters.get(key);
  if (!record || record.reset <= now) {
    if (counters.size >= 10000 && !counters.has(key)) {
      res.status(503).json({ success: false, message: '현재 문의 요청이 많습니다. 잠시 후 다시 이용해 주세요.' });
      return false;
    }
    record = { count: 0, reset: now + windowMs };
    counters.set(key, record);
  }
  if (record.count >= rateLimit) {
    res.set('Retry-After', String(Math.max(1, Math.ceil((record.reset - now) / 1000))));
    res.status(429).json({ success: false, message: '문의 요청이 반복되었습니다. 잠시 후 다시 이용하거나 대표 연락처로 문의해 주세요.' });
    return false;
  }
  record.count += 1;
  return true;
}
function validEmail(value) {
  return value.length <= 254 && /^[^\s@<>;,"\\]+@[^\s@<>;,"\\]+\.[^\s@<>;,"\\]+$/.test(value);
}
const serviceValues = new Set(['', 'plm', 'dms', 'mes', 'cad', 'gstarcad', 'custom', 'etc']);
const limits = { name: 80, company: 160, tel: 50, email: 254, service: 24, message: 8000 };

app.post('/api/contact', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  // Same-origin browser form. This is not authentication or a replacement for CAPTCHA.
  const origin = req.get('Origin');
  const sameOrigin = `${req.protocol}://${req.get('host')}`;
  if (origin && origin !== sameOrigin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ success: false, message: '허용되지 않은 문의 요청입니다.' });
  }
  if (!req.is('application/json') && !req.is('application/x-www-form-urlencoded')) {
    return res.status(415).json({ success: false, message: '지원하지 않는 요청 형식입니다.' });
  }
  if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object') {
    return res.status(400).json({ success: false, message: '문의 내용을 확인해 주세요.' });
  }
  const data = {};
  for (const [key, max] of Object.entries(limits)) {
    const value = req.body[key] === undefined ? '' : req.body[key];
    if (typeof value !== 'string' || value.length > max || value.includes('\0')) {
      return res.status(400).json({ success: false, message: '입력 내용의 형식 또는 길이를 확인해 주세요.' });
    }
    data[key] = value.trim();
  }
  if (!data.name || !data.tel || !data.message) {
    return res.status(400).json({ success: false, message: '이름, 연락처와 문의 내용을 입력해 주세요.' });
  }
  if ([data.name, data.company, data.tel, data.email, data.service].some(value => /[\r\n]/.test(value))) {
    return res.status(400).json({ success: false, message: '이름과 연락처 등 한 줄 입력 항목을 확인해 주세요.' });
  }
  if (data.email && !validEmail(data.email)) {
    return res.status(400).json({ success: false, message: '이메일 주소를 확인해 주세요.' });
  }
  if (!serviceValues.has(data.service)) {
    return res.status(400).json({ success: false, message: '관심 솔루션을 다시 선택해 주세요.' });
  }
  if (![true, 'true', 'on', '1'].includes(req.body.agree)) {
    return res.status(400).json({ success: false, message: '개인정보 수집 및 이용에 동의해 주세요.' });
  }
  if (!hasRateCapacity(req, res)) return;
  try {
    const result = await sendEmail(data.name, data.company, data.tel, data.email, data.service, data.message);
    return res.status(result.success ? 200 : 502).json(result);
  } catch (_) {
    console.error('[contact-api] unhandled-delivery-error');
    return res.status(500).json({
      success: false,
      message: '문의 접수 결과를 확인하지 못했습니다. 중복 제출 전에 대표 연락처로 확인해 주세요.'
    });
  }
});

app.all('/api/contact', (_req, res) => {
  res.set('Allow', 'POST');
  res.status(405).json({ success: false, message: '지원하지 않는 요청 방식입니다.' });
});

// The project root contains server/private files: do not expose them as static assets.
app.use((req, res, next) => {
  let pathname;
  try { pathname = path.posix.normalize(decodeURIComponent(req.path).replace(/\\/g, '/')).toLowerCase(); }
  catch (_) { return res.sendStatus(400); }
  const blocked = new Set(['/server.js', '/package.json', '/package-lock.json', '/ecosystem.config.js', '/js/mail.js']);
  const parts = pathname.split('/').filter(Boolean);
  if (blocked.has(pathname) || parts.some(part => part.startsWith('.') || /\.env$/.test(part)) ||
      /^\/(?:mail-templates|node_modules|tests|test)(?:\/|$)/.test(pathname)) {
    return res.sendStatus(404);
  }
  next();
});
app.use(express.static(path.join(__dirname), { dotfiles: 'deny' }));

// Never return parser errors, file paths, environment values or SMTP responses to visitors.
app.use((error, _req, res, _next) => {
  const status = error && error.type === 'entity.too.large' ? 413 : 400;
  res.status(status).json({
    success: false,
    message: status === 413 ? '입력 내용이 너무 깁니다. 문의 내용을 줄여 주세요.' : '요청 내용을 확인해 주세요.'
  });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`J4US contact server listening on port ${PORT}`));
}
module.exports = app;
