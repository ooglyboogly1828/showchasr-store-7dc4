import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, statfs, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import sharp from 'sharp'

const root = '/api/stands'
const standId = /^make-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const jpegPrefix = 'data:image/jpeg;base64,'
const maxJPEG = 800 * 1024
const maxBody = 4 * Math.ceil(maxJPEG / 3) + 8192
const MiB = 1024 * 1024

class GalleryError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function json(res, status, value) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(value))
}

function owner(req) {
  const headers = req.headers
  // The HTTPS tunnel can rewrite Host to localhost. Only plain local development
  // can use an unprefixed, non-Secure cookie.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(headers.host) &&
    !req.socket.encrypted && !headers['cf-visitor'] && !headers.origin?.startsWith('https:') &&
    !headers['x-forwarded-proto']?.includes('https')
  const cookies = headers.cookie || ''
  const secureToken = cookies.match(/(?:^|;\s*)__Host-showchasr-owner=([a-f0-9]{64})(?:;|$)/)?.[1]
  const localToken = local && cookies.match(/(?:^|;\s*)showchasr-owner=([a-f0-9]{64})(?:;|$)/)?.[1]
  const token = secureToken || localToken || randomBytes(32).toString('hex')
  const secure = !local || secureToken
  return {
    hash: createHash('sha256').update(token).digest('hex'),
    cookie: `${secure ? '__Host-' : ''}showchasr-owner=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000${secure ? '; Secure' : ''}`,
  }
}

async function readBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new GalleryError(415, 'Send the stand as JSON.')
  }
  const tooLarge = new GalleryError(413, 'Upload a JPEG no larger than 800 KiB.')
  if (Number(req.headers['content-length']) > maxBody) throw tooLarge
  const chunks = []
  let size = 0
  // Keep the socket open for the JSON error on oversized chunked uploads.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > maxBody) throw tooLarge
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new GalleryError(400, 'Invalid JSON.')
  }
}

function text(value, field, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) {
    throw new GalleryError(400, `Enter a ${field} of up to ${max} characters.`)
  }
  return value.trim()
}

async function photos(photo) {
  const invalid = new GalleryError(400, 'Choose a valid JPEG photo up to 4096 pixels per side and 8 megapixels.')
  if (typeof photo !== 'string' || !photo.startsWith(jpegPrefix)) throw invalid
  const encoded = photo.slice(jpegPrefix.length)
  const jpeg = Buffer.from(encoded, 'base64')
  if (jpeg.length > maxJPEG) throw new GalleryError(413, 'Upload a JPEG no larger than 800 KiB.')
  if (jpeg.toString('base64') !== encoded || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) throw invalid

  try {
    const image = sharp(jpeg, { limitInputPixels: 8_000_000, failOn: 'warning' })
    const { format, width, height } = await image.metadata()
    if (format !== 'jpeg' || width > 4096 || height > 4096) throw invalid
    // Sharp strips metadata by default. Never store the upload itself.
    const resize = side => image.clone().autoOrient().resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer()
    const full = await resize(1600)
    const thumb = await resize(480)
    return { full, thumb }
  } catch {
    throw invalid
  }
}

async function publish(directory, body, ownerHash) {
  if (!['TCG', 'Sports', 'Other'].includes(body?.category)) throw new GalleryError(400, 'Choose a stand category.')
  const fields = {
    name: text(body.name, 'name', 60),
    maker: body.maker === undefined || (typeof body.maker === 'string' && !body.maker.trim())
      ? 'Collector' : text(body.maker, 'maker', 32),
    category: body.category,
    description: text(body.description, 'description', 400),
    holder: text(body.holder, 'holder', 40),
  }
  const { full, thumb } = await photos(body.photo)
  if (full.length + thumb.length > MiB) throw new GalleryError(413, 'Try a smaller photo.')

  const id = `make-${randomUUID()}`
  const staging = join(directory, `.${id}`)
  // Reserve a slot BEFORE counting, including parallel uploads and interrupted
  // writes. At most 400 x 1 MiB of images plus small JSON and filesystem overhead.
  await mkdir(staging, { mode: 0o700 })
  try {
    const disk = await statfs(directory)
    if ((await readdir(directory)).length > 400 || disk.bavail * disk.bsize < 128 * MiB) {
      throw new GalleryError(507, 'The gallery is full. Please contact the store.')
    }
    const item = { id, ...fields, createdAt: Date.now() }
    await writeFile(join(staging, 'photo.webp'), full)
    await writeFile(join(staging, 'thumb.webp'), thumb)
    await writeFile(join(staging, 'stand.json'), JSON.stringify({ item, ownerHash }))
    await rename(staging, join(directory, id))
    return { ...item, mine: true }
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw error
  }
}

async function record(directory, id) {
  try {
    return JSON.parse(await readFile(join(directory, id, 'stand.json'), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null // Removed since readdir.
    throw error
  }
}

async function list(directory, hash) {
  const ids = (await readdir(directory)).filter(id => standId.test(id))
  const items = []
  for (let i = 0; i < ids.length; i += 25) {
    const records = await Promise.all(ids.slice(i, i + 25).map(id => record(directory, id)))
    for (const row of records) {
      if (row) items.push({ ...row.item, mine: row.ownerHash === hash })
    }
  }
  return items.sort((a, b) => b.createdAt - a.createdAt)
}

export function galleryMiddleware(directory = process.env.SHOWCHASR_GALLERY_DIR || '/data/showchasr-gallery') {
  directory = resolve(directory)
  if (directory === process.cwd() || directory.startsWith(process.cwd() + sep)) {
    throw new Error('Keep SHOWCHASR_GALLERY_DIR outside the storefront root.')
  }
  // Process-wide ceilings also apply when clients rotate cookies or spoof proxy headers.
  let reset = 0
  let writes = 0
  let uploading = 0

  return async (req, res, next) => {
    const [path, query] = req.url.split('?', 2)
    if (path !== root && !path.startsWith(root + '/')) return next()
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    const missing = new GalleryError(404, 'Stand not found.')
    try {
      const [id, subpath, extra] = path.slice(root.length + 1).split('/')
      if ((id && !standId.test(id)) || extra !== undefined || (subpath !== undefined && (!id || subpath !== 'photo'))) throw missing
      const method = req.method
      if (method === 'POST' || method === 'DELETE') {
        const site = req.headers['sec-fetch-site']
        if (req.headers['x-showchasr'] !== 'gallery' || (site && site !== 'same-origin')) {
          throw new GalleryError(403, 'Use the storefront to change the gallery.')
        }
        if (Date.now() >= reset) {
          reset = Date.now() + 60_000
          writes = 0
        }
        if (++writes > 30 || (method === 'POST' && uploading >= 3)) {
          res.setHeader('Retry-After', '60')
          throw new GalleryError(429, 'Too many requests. Try again in a minute.')
        }
      }
      if (method === 'GET' && subpath === 'photo') {
        const thumb = new URLSearchParams(query).get('thumb') === '1'
        const image = await readFile(join(directory, id, thumb ? 'thumb.webp' : 'photo.webp'))
        res.setHeader('Content-Type', 'image/webp')
        return res.end(image)
      }
      const { hash, cookie } = owner(req)
      if (!id && method === 'GET') {
        await mkdir(directory, { recursive: true, mode: 0o700 })
        return json(res, 200, await list(directory, hash))
      }
      if (!id && method === 'POST') {
        uploading++
        try {
          const body = await readBody(req)
          await mkdir(directory, { recursive: true, mode: 0o700 })
          const item = await publish(directory, body, hash)
          res.setHeader('Set-Cookie', cookie)
          return json(res, 201, item)
        } finally {
          uploading--
        }
      }
      if (id && !subpath && method === 'DELETE') {
        const row = await record(directory, id)
        if (!row) throw missing
        if (row.ownerHash !== hash) throw new GalleryError(403, 'Only the creator can delete this stand.')
        const hidden = join(directory, `.${id}`)
        await rename(join(directory, id), hidden)
        await rm(hidden, { recursive: true })
        return json(res, 200, { id })
      }
      throw new GalleryError(405, 'Method not allowed.')
    } catch (error) {
      req.resume()
      if (error.code === 'ENOENT') error = missing
      if (error.code === 'ENOSPC') error = new GalleryError(507, 'The gallery is full.')
      if (error instanceof GalleryError) return json(res, error.status, { error: error.message })
      console.error('Gallery request failed:', error.code || error.name)
      return json(res, 500, { error: 'The gallery is unavailable. Try again later.' })
    }
  }
}
