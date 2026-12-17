/**
 * dsh-study — serve the vendored pdf.js browser build.
 *
 * Relative imports inside `pdf.min.mjs` resolve against the module URL, so the
 * assets have to live under a real path prefix (`/study/pdfjs/…`) rather than a
 * query-string route. Only the five published directories may be read, and every
 * path is checked so a crafted request cannot escape the vendored folder.
 */
import { readFile, stat } from 'node:fs/promises'
import { dirname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const PDFJS_ROOT = resolve(HERE, '..', 'vendor', 'pdfjs')
export const PDFJS_PREFIX = '/study/pdfjs'

const ALLOWED_ROOTS = new Set(['build', 'cmaps', 'standard_fonts', 'wasm'])
const MAX_ASSET_BYTES = 32 * 1024 * 1024

const CONTENT_TYPES = new Map([
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.bcmap', 'application/octet-stream'],
  ['.wasm', 'application/wasm'],
  ['.ttf', 'font/ttf'],
  ['.otf', 'font/otf'],
  ['.pfb', 'application/octet-stream'],
])

/** Map a request path below the prefix to a safe absolute file, or null. */
export function resolveAsset(relativePath) {
  if (typeof relativePath !== 'string' || relativePath === '') return null
  if (relativePath.length > 1024) return null
  if (relativePath.includes('\0')) return null
  const cleaned = relativePath.replace(/^\/+/, '')
  if (cleaned.includes('\\')) return null
  const segments = cleaned.split('/')
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) return null
  if (!ALLOWED_ROOTS.has(segments[0])) return null
  const target = resolve(join(PDFJS_ROOT, normalize(cleaned)))
  if (!target.startsWith(PDFJS_ROOT + sep)) return null
  return target
}

/** Read one asset; every failure maps to `null` so the route answers 404. */
export async function readAsset(relativePath) {
  const file = resolveAsset(relativePath)
  if (file === null) return null
  let info
  try { info = await stat(file) } catch { return null }
  if (!info.isFile() || info.size > MAX_ASSET_BYTES) return null
  let bytes
  try { bytes = await readFile(file) } catch { return null }
  const extension = file.slice(file.lastIndexOf('.'))
  return {
    bytes,
    type: CONTENT_TYPES.get(extension) ?? 'application/octet-stream',
    mtimeMs: info.mtimeMs,
  }
}

/** Register the static prefix route; returns the disposer. */
export function registerPdfjsAssets(ctx) {
  return ctx.webServer.register({
    kind: 'prefix',
    path: PDFJS_PREFIX,
    handler: (req, res) => {
      void (async () => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1')
        const relative = decodeURIComponent(url.pathname.slice(PDFJS_PREFIX.length))
        const asset = await readAsset(relative)
        if (asset === null) {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
          res.end('not found')
          return
        }
        res.writeHead(200, {
          'content-type': asset.type,
          'content-length': asset.bytes.length,
          'cache-control': 'private, max-age=86400',
        })
        res.end(asset.bytes)
      })()
    },
  })
}
