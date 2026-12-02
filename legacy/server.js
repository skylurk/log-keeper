import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';

const backend = process.env.LOG_BACKEND || 'sqlite';
if (!['sqlite', 'firebase'].includes(backend)) throw new Error('LOG_BACKEND must be sqlite or firebase.');
const firebaseMode = backend === 'firebase';
const firebase = firebaseMode ? await (await import('./firebase-backend.js')).openFirebaseBackend() : null;
const store = firebase?.store ?? (await import('./sqlite-store.js')).openSqliteStore();

const password = process.env.ADMIN_PASSWORD;
if (!firebaseMode && (!password || password.length < 12)) {
  throw new Error('Set ADMIN_PASSWORD to at least 12 characters.');
}
const types = ['text', 'email', 'tel', 'number', 'date', 'textarea'];
const secret = randomBytes(32);
const sign = value => createHmac('sha256', secret).update(value).digest('hex');
const hash = value => createHash('sha256').update(value).digest();
const equal = (a, b) => timingSafeEqual(hash(a), hash(b));
const authenticated = req => {
  const token = req.headers.cookie?.match(/(?:^|; )maono_session=([^;]+)/)?.[1] || '';
  const [expiry, nonce, signature] = token.split('.');
  return Boolean(signature && Number(expiry) > Date.now() && equal(signature, sign(expiry + '.' + nonce)));
};
const secure = process.env.SECURE_COOKIES === '1' ? '; Secure' : '';
const cookie = 'maono_session=';
const cookieOptions = '; HttpOnly; SameSite=Strict; Path=/' + secure;
const loginAttempts = new Map();
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415, 'Expected JSON.');
  let input = '';
  for await (const chunk of req) {
    input += chunk;
    if (input.length > 100_000) fail(413, 'Request is too large.');
  }
  try {
    const value = JSON.parse(input);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  fail(400, 'Invalid request.');
}
const label = value => typeof value === 'string' ? value.trim().slice(0, 100) : '';
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(value);
function validateBranch(value) {
  const { id, forms } = value;
  const name = label(value.name);
  if (!validId(id) || !name || !Array.isArray(forms) || forms.length > 30) fail(400, 'Enter a branch name and valid forms.');
  const formIds = new Set();
  return { id, name, checkout: value.checkout === true, forms: forms.map(form => {
    if (!form || !validId(form.id) || formIds.has(form.id) || !label(form.name) ||
        !Array.isArray(form.fields) || !form.fields.length || form.fields.length > 40) {
      fail(400, 'Give each form a name and at least one field.');
    }
    formIds.add(form.id);
    const fieldIds = new Set();
    return { id: form.id, name: label(form.name), fields: form.fields.map(field => {
      if (!field || !validId(field.id) || fieldIds.has(field.id) || !label(field.name) || !types.includes(field.type)) {
        fail(400, 'Give each field a name and a supported type.');
      }
      fieldIds.add(field.id);
      return { id: field.id, name: label(field.name), type: field.type, required: field.required === true };
    }) };
  }) };
}

const assets = new Map([
  ['/', ['text/html', 'index.html']],
  ['/app.js', ['text/javascript', 'app.js']],
  ['/style.css', ['text/css', 'style.css']]
].map(([path,[type,file]]) => [path,[type,readFileSync(new URL('./public/' + file, import.meta.url))]]));

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const reply = (data, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  };
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    const method = req.method;
    const asset = assets.get(path);
    if (method === 'GET' && asset) {
      res.writeHead(200, { 'Content-Type': asset[0] + '; charset=utf-8' });
      return res.end(asset[1]);
    }
    if (path === '/api/config' && method === 'GET') return reply({ firebaseAuth: firebaseMode });
    if (path === '/api/branches' && method === 'GET') {
      return reply(await store.listBranches());
    }
    if (path === '/api/visits' && method === 'POST') {
      const data = await body(req);
      const branch = validId(data.branch) && await store.read(data.branch);
      const form = branch?.forms?.find(item => item.id === data.form);
      if (!form) fail(400, 'Choose an available branch and form.');
      const answers = form.fields.map(field => {
        const raw = data.values?.[field.id];
        const value = typeof raw === 'string' ? raw.trim() : '';
        if (field.required && !value) fail(400, field.name + ' is required.');
        if (value.length > (field.type === 'textarea' ? 2000 : 300)) fail(400, field.name + ' is too long.');
        if (value && field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail(400, 'Enter a valid email address.');
        if (value && field.type === 'number' && (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))) fail(400, field.name + ' must be a number.');
        if (value && field.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) fail(400, field.name + ' must be a date.');
        return { name: field.name, value };
      });
      const code = randomBytes(8).toString('hex');
      await store.createVisit(code, {
        branch_id: branch.id, branch_name: branch.name, form_name: form.name,
        answers, arrived: new Date().toISOString(), departed: null, checkout: branch.checkout
      });
      return reply({ code: branch.checkout ? code : null }, 201);
    }
    if (path === '/api/checkout' && method === 'POST') {
      const data = await body(req);
      const code = typeof data.code === 'string' ? data.code.trim().toLowerCase() : '';
      if (!validId(data.branch) || !/^[0-9a-f]{16}$/.test(code)) fail(400, 'Enter a valid checkout code.');
      const checkedOut = await store.checkout(code, data.branch, new Date().toISOString());
      if (!checkedOut) fail(404, 'No visit matches that code at this branch.');
      return reply({ ok: true });
    }
    if (path === '/api/login' && method === 'POST') {
      const ip = req.socket.remoteAddress;
      const now = Date.now();
      for (const [address, record] of loginAttempts) if (record.until <= now) loginAttempts.delete(address);
      const attempt = loginAttempts.get(ip) || { count: 0, until: now + 600_000 };
      if (attempt.count >= 10) fail(429, 'Too many attempts. Try again in ten minutes.');
      const data = await body(req);
      const firebaseSession = firebase && await firebase.signIn(data.email, data.password);
      const valid = firebase ? Boolean(firebaseSession) : typeof data.password === 'string' && equal(password, data.password);
      if (!valid) {
        attempt.count++;
        loginAttempts.set(ip, attempt);
        fail(401, firebase ? 'Incorrect sign-in or account is not an admin.' : 'Incorrect password.');
      }
      loginAttempts.delete(ip);
      if (firebaseSession) {
        res.setHeader('Set-Cookie', cookie + firebaseSession + cookieOptions + '; Max-Age=28800');
        return reply({ ok: true });
      }
      const value = (Date.now() + 8 * 3600_000) + '.' + randomUUID();
      res.setHeader('Set-Cookie', cookie + value + '.' + sign(value) + cookieOptions + '; Max-Age=28800');
      return reply({ ok: true });
    }
    if (path === '/api/logout' && method === 'POST') {
      res.setHeader('Set-Cookie', cookie + cookieOptions + '; Max-Age=0');
      return reply({ ok: true });
    }
    if (path.startsWith('/api/admin/')) {
      const session = req.headers.cookie?.match(/(?:^|; )maono_session=([^;]+)/)?.[1] || '';
      const allowed = firebase ? await firebase.authorize(session) : authenticated(req);
      if (!allowed) fail(401, 'Sign in to continue.');
      if (path === '/api/admin/session' && method === 'GET') return reply({ ok: true });
      if (path === '/api/admin/branches' && method === 'PUT') {
        const branch = validateBranch(await body(req));
        await store.save(branch);
        return reply(branch);
      }
      if (path === '/api/admin/visits' && method === 'GET') {
        const offset = Math.max(0, Number.parseInt(new URL(req.url, 'http://localhost').searchParams.get('offset'), 10) || 0);
        const rows = await store.listVisits(offset);
        return reply({ more: rows.length > 50, visits: rows.slice(0, 50) });
      }
    }
    fail(404, 'Page not found.');
  } catch (error) {
    if (!error.status) console.error(error);
    reply({ error: error.status ? error.message : 'Something went wrong. Try again.' }, error.status || 500);
  }
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log('Maono Log Keeper is ready.');
});
