import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { accountMiddleware } from '../server/account.mjs'

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'showchasr-accounts-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return async () => {
    const server = createServer(accountMiddleware(directory))
    await new Promise(resolve => server.listen(0, '::1', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    const url = `http://[::1]:${server.address().port}/api/account/`
    return async (action, body, headers = {}) => {
      const response = await fetch(url + action, {
        method: action === 'session' ? 'GET' : 'POST',
        headers: { 'X-Showchasr': 'account', 'X-Forwarded-Proto': 'https', 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      })
      assert.match(response.headers.get('cache-control'), /no-store/)
      return { status: response.status, cookie: response.headers.get('set-cookie'), data: await response.json() }
    }
  }
}

test('registration, shared storage, sign-in and session revocation', async t => {
  const start = await setup(t)
  const first = await start()
  const second = await start()
  const input = { email: 'Collector@example.com', password: randomUUID() }
  const account = { email: 'collector@example.com' }
  const created = await first('register', input)
  assert.equal(created.status, 201)
  assert.deepEqual(created.data, account)
  assert.match(created.cookie, /^__Host-showchasr-session=/)
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/']) assert.ok(created.cookie.includes(flag))
  const headers = { cookie: created.cookie.split(';')[0] }
  assert.deepEqual((await second('session', undefined, headers)).data, account)
  assert.deepEqual((await second('session')).data, { email: null })
  assert.equal((await second('register', { ...input, ...account })).status, 409)
  assert.equal((await first('sign-in', { ...input, password: randomUUID() })).status, 401)
  const login = await second('sign-in', input, headers)
  assert.equal(login.status, 200)
  assert.deepEqual(login.data, account)
  assert.deepEqual((await first('session', undefined, headers)).data, { email: null })
  const renewed = { cookie: login.cookie.split(';')[0] }
  assert.deepEqual((await first('session', undefined, renewed)).data, account)
  const logout = await first('sign-out', undefined, renewed)
  assert.match(logout.cookie, /Max-Age=0/)
  assert.deepEqual((await second('session', undefined, renewed)).data, { email: null })
})

test('rejects invalid input, cross-site submissions and excessive attempts', async t => {
  const start = await setup(t)
  const api = await start()
  const input = { email: 'test@example.com', password: randomUUID() }
  assert.equal((await api('register', { ...input, email: 'invalid' })).status, 400)
  assert.equal((await api('register', { ...input, password: randomUUID().slice(0, 6) })).status, 400)
  assert.equal((await api('register', input, { 'X-Showchasr': '' })).status, 403)
  assert.equal((await api('register', input, { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  assert.equal((await api('register', input, { 'Content-Type': 'text/plain' })).status, 415)
  for (let attempt = 0; attempt < 8; attempt++) assert.equal((await api('sign-in', input)).status, 401)
  assert.equal((await api('sign-in', input)).status, 429)
})
