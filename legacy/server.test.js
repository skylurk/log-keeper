import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';

test('branches, validation, checkout and persistent visit history', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'maono-test-'));
  const portProbe = createServer().listen(0, '127.0.0.1');
  await once(portProbe, 'listening');
  const port = portProbe.address().port;
  await new Promise(resolve => portProbe.close(resolve));
  let server;
  let cookie;
  const password = 'integration-test-password';

  async function start() {
    server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT:String(port), HOST:'127.0.0.1', SECURE_COOKIES:'0', LOG_BACKEND:'sqlite',
        LOG_DB:join(directory, 'test.sqlite'), ADMIN_PASSWORD:password }
    });
    const output = await Promise.race([
      once(server.stdout, 'data').then(([chunk]) => String(chunk)),
      once(server, 'exit').then(([code]) => { throw new Error('Server exited with ' + code); })
    ]);
    assert.match(output, /ready/);
  }
  async function stop() {
    if (!server || server.exitCode !== null || server.signalCode !== null) return;
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
  async function request(path, { method = 'GET', data, admin = false } = {}) {
    const headers = {};
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    if (admin) headers.Cookie = cookie;
    const response = await fetch('http://127.0.0.1:' + port + path, { method, headers, body:JSON.stringify(data) });
    const result = response.headers.get('content-type').startsWith('application/json') ? await response.json() : await response.text();
    return { status:response.status, result, cookie:response.headers.get('set-cookie') };
  }
  async function signIn() {
    const response = await request('/api/login', { method:'POST', data:{ password } });
    assert.equal(response.status, 200);
    cookie = response.cookie.split(';')[0];
  }

  try {
    await start();
    assert.match((await request('/')).result, /Maono Log Keeper/);
    assert.deepEqual((await request('/api/config')).result, { firebaseAuth:false });
    assert.equal((await request('/api/admin/visits')).status, 401);
    assert.equal((await request('/api/login', { method:'POST', data:{ password:'wrong' } })).status, 401);
    await signIn();
    const branch = { id:'west', name:'West office', checkout:true, forms:[{
      id:'delivery', name:'Delivery', fields:[
        { id:'company', name:'Company', type:'text', required:true },
        { id:'count', name:'Packages', type:'number', required:false }
      ]
    }, { id:'meeting', name:'Meeting', fields:[{ id:'date', name:'Meeting date', type:'date', required:false }] }] };
    const save = () => request('/api/admin/branches', { method:'PUT', data:branch, admin:true });
    const visit = (branchId, form, values) => request('/api/visits', { method:'POST', data:{ branch:branchId, form, values } });
    const checkout = (branchId, code) => request('/api/checkout', { method:'POST', data:{ branch:branchId, code } });

    assert.equal((await save()).status, 200);
    assert.equal((await request('/api/branches')).result[1].forms.length, 2);
    assert.equal((await visit('main','delivery', { company:'Acme' })).status, 400);
    assert.equal((await visit('west','delivery', { company:' ' })).status, 400);
    assert.equal((await visit('west','delivery', { company:'Acme', count:'0x42' })).status, 400);
    assert.equal((await visit('west','meeting', { date:'2026-02-30' })).status, 400);
    const entry = await visit('west','delivery', { company:'Acme', count:'2' });
    assert.equal(entry.status, 201);
    assert.match(entry.result.code, /^[a-f0-9]{16}$/);
    assert.equal((await checkout('main', entry.result.code)).status, 404);

    branch.checkout = false;
    branch.forms[0].name = 'Collections';
    assert.equal((await save()).status, 200);
    assert.equal((await request('/api/branches')).result[1].canCheckout, true);
    assert.equal((await visit('west','delivery', { company:'Other' })).result.code, null);
    assert.equal((await checkout('west', entry.result.code)).status, 200);
    assert.equal((await checkout('west', entry.result.code)).status, 200);
    assert.equal((await request('/api/branches')).result[1].canCheckout, false);
    await stop();
    await start();
    assert.equal((await request('/api/admin/visits', { admin:true })).status, 401);
    await signIn();
    const log = (await request('/api/admin/visits', { admin:true })).result;
    assert.deepEqual(log.visits.map(row => row.form_name), ['Collections','Delivery']);
    assert.equal(log.visits[1].answers[0].value, 'Acme');
    assert.ok(log.visits[1].departed);
  } finally {
    await stop();
    await rm(directory, { recursive:true, force:true });
  }
});
