import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readdir, rename, rm } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { galleryMiddleware } from '../server/gallery.mjs'

// Exercise real HTTP on temporary Unix sockets only. The peer is another Node
// process with independent middleware and no inherited in-memory gallery state.
const base = '/api/stands'
const dataURL = bytes => 'data:image/jpeg;base64,' + bytes.toString('base64')
const image = (width, height) => sharp({ create: { width, height, channels: 3, background: 'navy' } })
const photo = dataURL(await image(900, 600).withMetadata().jpeg().toBuffer())
const stand = { name: ' My stand ', category: 'TCG', description: 'Card display', holder: 'Not sure yet', photo }

async function withGallery(temp, run) {
  const gallery = galleryMiddleware(join(temp, 'gallery'))
  const socketPath = join(temp, `${process.pid}.sock`)
  const server = createServer((req, res) => gallery(req, res, () => res.end('next')))
  server.listen(socketPath)
  await once(server, 'listening')
  function call(method, path = base, body, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ socketPath, method, path, agent: false, headers: {
        host: 'localhost:8001', 'X-Showchasr': 'gallery', 'Content-Type': 'application/json', ...headers,
      } }, async res => {
        const chunks = []
        for await (const chunk of res) chunks.push(chunk)
        const bytes = Buffer.concat(chunks)
        const json = res.headers['content-type']?.startsWith('application/json')
        resolve({ status: res.statusCode, headers: res.headers, body: json ? JSON.parse(bytes) : bytes })
      })
      req.on('error', reject)
      if (Array.isArray(body)) body.forEach(chunk => req.write(chunk))
      else if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body))
      req.end()
    })
  }
  try {
    await run(call)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}

function failure(result, status) {
  assert.equal(result.status, status)
  assert.equal(typeof result.body.error, 'string')
  assert.match(result.headers['cache-control'], /no-store/)
  assert.equal(result.headers['access-control-allow-origin'], undefined)
}

const getCookie = result => result.headers['set-cookie'][0].split(';')[0]

if (process.argv[2] === '--peer') {
  const [, , , temp, cookie] = process.argv
  await withGallery(temp, async call => {
    const mine = await call('GET', base, undefined, { cookie })
    assert.equal(mine.body[0].mine, true)
    const second = await call('POST', base, { ...stand, maker: 'Alex', category: 'Sports', holder: 'Graded slab' }, {
      host: 'localhost:8028', 'X-Forwarded-Proto': 'https',
    })
    assert.equal(second.status, 201)
    assert.match(second.headers['set-cookie'][0], /^__Host-.*; Secure/)
    process.stdout.write(JSON.stringify({ item: second.body, cookie: getCookie(second) }))
  })
} else {
  const check = (name, fn) => test(name, async t => {
    const temp = await mkdtemp(join(tmpdir(), 'showchasr-gallery-'))
    t.after(() => rm(temp, { recursive: true, force: true }))
    await withGallery(temp, call => fn(call, temp))
  })

  check('two processes share listings, images and owner-only deletes', async (call, temp) => {
    assert.equal((await call('GET', '/api/stands-extra')).body.toString(), 'next')
    assert.deepEqual((await call('GET')).body, [])
    const first = await call('POST', base, { ...stand, ownerHash: 'spoof', id: '../', mine: false })
    assert.equal(first.status, 201)
    const { id, createdAt } = first.body
    assert.match(id, /^make-[a-f0-9-]{36}$/)
    assert.equal(typeof createdAt, 'number')
    assert.deepEqual(first.body, { id, name: 'My stand', category: 'TCG', maker: 'Collector',
      holder: stand.holder, description: stand.description, createdAt, mine: true })
    assert.match(first.headers['cache-control'], /no-store/)
    assert.match(first.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/)
    assert.doesNotMatch(first.headers['set-cookie'][0], /Secure/)
    const cookie = getCookie(first)
    const dir = join(temp, 'gallery', id)
    assert.deepEqual((await readdir(dir)).sort(), ['photo.webp', 'stand.json', 'thumb.webp'])
    assert.ok(!(await readFile(join(dir, 'stand.json'), 'utf8')).includes(cookie.split('=')[1]))

    const peer = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--peer', temp, cookie]))
    assert.ok(peer.item.createdAt > createdAt)
    const mine = await call('GET', base, undefined, { cookie: `extra=1; ${cookie}` })
    assert.deepEqual(mine.body, [{ ...peer.item, mine: false }, first.body])
    assert.deepEqual((await call('GET')).body.map(item => item.mine), [false, false])
    assert.deepEqual((await call('GET', base, undefined, { cookie: peer.cookie })).body.map(item => item.mine), [true, false])
    const path = `${base}/${id}`
    for (const [query, width] of [['', 900], ['?thumb=1', 480]]) {
      const result = await call('GET', path + '/photo' + query)
      assert.equal(result.headers['content-type'], 'image/webp')
      const meta = await sharp(result.body).metadata()
      assert.equal(meta.format, 'webp')
      assert.equal(meta.width, width)
      assert.equal(meta.exif, undefined)
      assert.equal(meta.icc, undefined)
    }
    failure(await call('DELETE', path), 403)
    failure(await call('DELETE', path, undefined, { cookie: peer.cookie }), 403)
    failure(await call('DELETE', path, undefined, { cookie, 'X-Showchasr': '' }), 403)
    assert.equal((await call('DELETE', path, undefined, { cookie })).status, 200)
    failure(await call('DELETE', path, undefined, { cookie }), 404)
    failure(await call('GET', path + '/photo'), 404)
    await rename(join(temp, 'gallery', peer.item.id), join(temp, 'quarantine'))
    assert.deepEqual((await call('GET')).body, [])
    failure(await call('GET', `${base}/${peer.item.id}/photo?thumb=1`), 404)
  })

  check('rejects invalid writes, malformed images, excess input and unsafe paths', async call => {
    failure(await call('OPTIONS'), 405)
    failure(await call('GET', `${base}/../photo`), 404)
    failure(await call('POST', base, stand, { 'X-Showchasr': '' }), 403)
    failure(await call('POST', base, stand, { 'Sec-Fetch-Site': 'cross-site' }), 403)
    failure(await call('POST', base, stand, { 'Content-Type': 'text/plain' }), 415)
    failure(await call('POST', base, '{'), 400)
    const png = await image(10, 10).png().toBuffer()
    for (const fields of [
      { name: '  ' }, { name: 'a'.repeat(61) }, { maker: 'a'.repeat(33) }, { maker: { trim: 5 } },
      { category: 'tcg' }, { description: '' }, { description: 'a'.repeat(401) },
      { holder: undefined }, { holder: 'a'.repeat(41) }, { photo: undefined }, { photo: photo + '!' },
      { photo: 'data:image/png;base64,' + png.toString('base64') }, { photo: dataURL(png) },
      { photo: dataURL(Buffer.from([255, 216, 255, 1, 2])) },
      { photo: dataURL(await image(4097, 1).jpeg().toBuffer()) },
      { photo: dataURL(await image(3000, 2700).jpeg().toBuffer()) },
    ]) failure(await call('POST', base, { ...stand, ...fields }), 400)
    failure(await call('POST', base, { ...stand, photo: dataURL(Buffer.alloc(800 * 1024 + 1)) }), 413)
    failure(await call('POST', base, ['x'.repeat(900000), 'x'.repeat(250000)]), 413)
    assert.deepEqual((await call('GET')).body, [])
  })

  check('secure cookies, repeated uploads and rate cap', async call => {
    const first = await call('POST', base, { ...stand, category: 'Other', maker: ' ', holder: 'Magnetic one-touch' }, { host: 'shop.example' })
    assert.equal(first.body.maker, 'Collector')
    assert.match(first.headers['set-cookie'][0], /^__Host-.*; Secure/)
    const cookie = getCookie(first)
    const second = await call('POST', base, { ...stand, holder: 'Top loader' }, { cookie, 'CF-Visitor': '{"scheme":"https"}' })
    assert.equal(getCookie(second), cookie)
    assert.deepEqual((await call('GET', base, undefined, { cookie })).body.map(item => item.mine), [true, true])
    for (let i = 0; i < 28; i++) failure(await call('POST', base, {}), 400)
    failure(await call('POST', base, stand), 429)
  })

  check('parallel publication respects disk slots and cleans up rejected uploads', async (call, temp) => {
    const dir = join(temp, 'gallery')
    await mkdir(dir)
    for (let i = 0; i < 399; i++) await mkdir(join(dir, `.reserved-${i}`))
    const pair = await Promise.all([call('POST', base, stand), call('POST', base, stand)])
    assert.ok(pair.every(result => [201, 507].includes(result.status)))
    assert.ok(pair.some(result => result.status === 507))
    if (pair.every(result => result.status === 507)) assert.equal((await call('POST', base, stand)).status, 201)
    failure(await call('POST', base, stand), 507)
    assert.equal((await readdir(dir)).length, 400)
    assert.equal((await call('GET')).body.length, 1)
  })
}
