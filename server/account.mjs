import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { Algorithm, hash, verify } from '@node-rs/argon2'
import Database from 'libsql'

const lifetime = 30 * 24 * 60 * 60
const hashOptions = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }
const digest = value => createHash('sha256').update(value).digest('hex')

function openAccounts(directory) {
  mkdirSync(directory, { mode: 0o700, recursive: true })
  const db = new Database(join(directory, 'accounts.sqlite'))
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
  `)
  return db
}

async function credentials(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 4096) return null
    chunks.push(chunk)
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (typeof data?.email !== 'string' || typeof data.password !== 'string') return null
    const email = data.email.trim().toLowerCase()
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || data.password.length > 256) return null
    return { email, password: data.password }
  } catch {
    return null
  }
}

export function accountMiddleware(directory = process.env.SHOWCHASR_ACCOUNT_DIR || '/data/showchasr-accounts') {
  directory = resolve(directory)
  if (directory === process.cwd() || directory.startsWith(process.cwd() + sep)) {
    throw new Error('Keep SHOWCHASR_ACCOUNT_DIR outside the storefront root.')
  }
  let db
  let busy = 0
  let reset = 0
  let total = 0
  const attempts = new Map()

  return async (req, res, next) => {
    const path = req.url.split('?')[0]
    if (!path.startsWith('/api/account/')) return next()
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    function send(status, data) {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    // Only direct loopback development can use HTTP. Both proxies terminate TLS upstream.
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host) &&
      ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
      !req.socket.encrypted && !req.headers['cf-visitor'] && !req.headers['x-forwarded-proto'] &&
      !req.headers.origin?.startsWith('https:')
    const cookieName = local ? 'showchasr-dev-session' : '__Host-showchasr-session'
    function cookie(value, seconds) {
      res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${local ? '' : '; Secure'}`)
    }
    try {
      const action = path.slice('/api/account/'.length)
      const site = req.headers['sec-fetch-site']
      if (req.headers['x-showchasr'] !== 'account' || (site && site !== 'same-origin')) {
        return send(403, { error: 'Please use the SHOWCHASR sign-in page.' })
      }
      const session = req.headers.cookie?.match(new RegExp(`(?:^|;\\s*)${cookieName}=([a-f0-9]{64})(?:;|$)`))?.[1]
      if (req.method === 'GET' && action === 'session') {
        if (!session) return send(200, { email: null })
        db ??= openAccounts(directory)
        const account = db.prepare(`SELECT email FROM accounts JOIN sessions ON accounts.id = sessions.account
          WHERE digest = ? AND expires > ?`).get(digest(session), Date.now())
        return send(200, { email: account?.email ?? null })
      }
      if (req.method !== 'POST' || !['sign-in', 'register', 'sign-out'].includes(action)) {
        return send(404, { error: 'Account action not found.' })
      }
      if (action === 'sign-out') {
        if (session) {
          db ??= openAccounts(directory)
          db.prepare('DELETE FROM sessions WHERE digest = ?').run(digest(session))
        }
        cookie('', 0)
        return send(200, { email: null })
      }
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
        return send(415, { error: 'Expected JSON.' })
      }
      const input = await credentials(req)
      if (!input) return send(400, { error: 'Enter a valid email address and password.' })
      const { email, password } = input
      const creating = action === 'register'
      if (creating && password.length < 12) return send(400, { error: 'Use at least 12 characters for your password.' })

      // Bound both memory-intensive work and repeated attempts against one address.
      if (Date.now() >= reset) {
        attempts.clear()
        total = 0
        reset = Date.now() + 60_000
      }
      const count = attempts.get(email) || 0
      if (count >= 8 || total >= 60 || busy >= 3) {
        res.setHeader('Retry-After', '60')
        return send(429, { error: 'Too many attempts. Please try again in a minute.' })
      }
      attempts.set(email, count + 1)
      total++
      busy++
      try {
        db ??= openAccounts(directory)
        let id
        if (creating) {
          const encoded = await hash(password, hashOptions)
          const result = db.prepare('INSERT OR IGNORE INTO accounts(email, password_hash) VALUES (?, ?)').run(email, encoded)
          if (!result.changes) return send(409, { error: 'Could not create an account. Try signing in instead.' })
          id = result.lastInsertRowid
        } else {
          const account = db.prepare('SELECT id, password_hash FROM accounts WHERE email = ?').get(email)
          // Do the same expensive work for an unknown email.
          if (!account) await hash(password, hashOptions)
          if (!account || !(await verify(account.password_hash, password))) {
            return send(401, { error: 'Email or password is incorrect. Please try again.' })
          }
          id = account.id
        }
        const token = randomBytes(32).toString('hex')
        db.prepare('DELETE FROM sessions WHERE expires <= ? OR digest = ?').run(Date.now(), digest(session || ''))
        db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), id, Date.now() + lifetime * 1000)
        cookie(token, lifetime)
        send(creating ? 201 : 200, { email })
      } finally {
        busy--
      }
    } catch {
      send(503, { error: 'Accounts are temporarily unavailable. Please try again.' })
    }
  }
}
