/**
 * dsh-study 鈥?frame capture.
 *
 * Primary path: ffmpeg reads the DASH stream URL directly and seeks with
 * `-ss` (measured 0.9鈥?.3 s for a 1280px frame). The stream URL comes from
 * Bilibili's own playurl response, so no browser pixels are involved and the
 * frame is the clean video image without player chrome.
 *
 * Fallback: the storyboard sprite (`videoshot`), 160x90 thumbnails 鈥?enough to
 * know what is on screen, too small to OCR.
 *
 * `-tls_verify 0` is only ever used as a retry: some environments cannot reach
 * the native certificate store (DSH's own sandbox blocks it), and the media CDN
 * is a secondary hop whose URL was obtained over a verified API call.
 */
import { spawn } from 'node:child_process'
import { mkdir, readFile, writeFile, stat, unlink } from 'node:fs/promises'
import { openSync, closeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const REFERER = 'https://www.bilibili.com/'

/**
 * Run one child process with file-backed stdio.
 *
 * Piped stdio is unusable in confined environments (DSH's own sandbox refuses
 * the named pipe), so stderr goes to a temporary file that is read back only
 * when the process fails.
 */
async function run(bin, args, timeout = 90000) {
  const errFile = join(tmpdir(), `dsh-study-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.log`)
  const fd = openSync(errFile, 'w')
  const result = await new Promise((resolve) => {
    let settled = false
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', fd], windowsHide: true })
    const timer = setTimeout(() => {
      try { child.kill() } catch {}
      if (!settled) { settled = true; resolve({ ok: false, code: 'timeout' }) }
    }, timeout)
    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ ok: false, code: 'spawn', stderr: String(error?.message ?? error) })
    })
    child.on('exit', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(code === 0 ? { ok: true } : { ok: false, code, signal })
    })
  })
  try { closeSync(fd) } catch {}
  if (!result.ok && result.stderr === undefined) {
    try { result.stderr = (await readFile(errFile, 'utf8')).slice(-800) } catch {}
  }
  try { await unlink(errFile) } catch {}
  return result
}

function headersArgs() {
  return ['-referer', REFERER, '-user_agent', UA]
}

/**
 * Quality flags: PNG is written losslessly (the point of keeping the original
 * frame), JPEG gets a near-lossless quantizer.
 */
function qualityArgs(out) {
  return /\.jpe?g$/i.test(out) ? ['-q:v', '2'] : []
}

/** Stored frame extension: PNG by default, JPEG only when asked for. */
export function frameExt(config = {}) {
  return String(config?.frameFormat ?? 'png').toLowerCase() === 'jpeg' ? 'jpg' : 'png'
}

/** Existing frame file, PNG preferred and JPEG kept for notes made earlier. */
export async function findFrame(store, key, t) {
  for (const ext of ['png', 'jpg']) {
    const file = store.framePath(key, t, ext)
    try {
      await stat(file)
      return file
    } catch { /* try the next extension */ }
  }
  return null
}

/**
 * Extract one frame from a remote stream.
 * `width` <= 0 keeps the source resolution — the note keeps the real picture,
 * and the model adapter downsizes per route anyway.
 * @returns {Promise<{ok: boolean, source: string, attempts: object[], error?: string}>}
 */
export async function grabFromStream({ ffmpeg, url, backups = [], t, out, width = 0 }) {
  const attempts = []
  await mkdir(dirname(out), { recursive: true })
  const urls = [url, ...backups].filter(Boolean)
  for (const target of urls) {
    for (const tls of [true, false]) {
      const args = [
        '-hide_banner', '-loglevel', 'error', '-y',
        ...(tls ? [] : ['-tls_verify', '0']),
        ...headersArgs(),
        '-ss', String(Math.max(0, Math.floor(t))),
        '-i', target,
        '-frames:v', '1',
        ...(Number(width) > 0 ? ['-vf', `scale='min(${Number(width)},iw)':-2`] : []),
        ...qualityArgs(out),
        out,
      ]
      const started = Date.now()
      const result = await run(ffmpeg, args)
      let bytes = 0
      try { bytes = (await stat(out)).size } catch {}
      attempts.push({ host: safeHost(target), tls, ok: result.ok && bytes > 0, ms: Date.now() - started, bytes, stderr: result.ok ? undefined : result.stderr?.slice(-200) })
      if (result.ok && bytes > 0) {
        return { ok: true, source: 'ffmpeg', attempts }
      }
      try { await unlink(out) } catch {}
    }
  }
  const last = attempts[attempts.length - 1]
  return { ok: false, source: 'ffmpeg', attempts, error: last?.stderr || 'ffmpeg could not read the stream' }
}

/** Extract one cell of the storyboard sprite and crop it to a still. */
export async function grabFromSprite({ ffmpeg, meta, t, out, width = 1280 }) {
  if (!meta || !meta.sheets?.length) return { ok: false, source: 'sprite', error: 'no storyboard available' }
  const index = meta.index
  if (!index.length) return { ok: false, source: 'sprite', error: 'storyboard has no timeline' }
  // Nearest timeline entry.
  let best = 0
  let bestDelta = Infinity
  index.forEach((value, i) => {
    const delta = Math.abs(Number(value) - t)
    if (delta < bestDelta) { bestDelta = delta; best = i }
  })
  const perSheet = Math.max(1, meta.cols * meta.rows)
  const sheet = Math.floor(best / perSheet)
  const cell = best % perSheet
  const sheetUrl = meta.sheets[Math.min(sheet, meta.sheets.length - 1)]
  if (!sheetUrl) return { ok: false, source: 'sprite', error: 'storyboard sheet missing' }

  await mkdir(dirname(out), { recursive: true })
  const sheetFile = join(dirname(out), `_sprite-${sheet}.jpg`)
  try {
    const res = await fetch(sheetUrl, { headers: { 'User-Agent': UA, Referer: REFERER }, signal: AbortSignal.timeout(20000) })
    if (!res.ok) throw new Error(`sprite ${res.status}`)
    await writeFile(sheetFile, Buffer.from(await res.arrayBuffer()))
  } catch (error) {
    return { ok: false, source: 'sprite', error: String(error?.message ?? error) }
  }

  const x = (cell % meta.cols) * meta.cellWidth
  const y = Math.floor(cell / meta.cols) * meta.cellHeight
  const result = await run(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', sheetFile,
    '-vf', `crop=${meta.cellWidth}:${meta.cellHeight}:${x}:${y},scale=${width}:-2`,
    '-frames:v', '1',
    ...qualityArgs(out),
    out,
  ])
  let bytes = 0
  try { bytes = (await stat(out)).size } catch {}
  return result.ok && bytes > 0
    ? { ok: true, source: 'sprite', at: Number(index[best]), bytes }
    : { ok: false, source: 'sprite', error: result.stderr || 'crop failed' }
}

/** Extract one frame from a local file (no network, no TLS). */
export async function grabFromFile({ ffmpeg, file, t, out, width = 0 }) {
  await mkdir(dirname(out), { recursive: true })
  const result = await run(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-ss', String(Math.max(0, Math.floor(t))),
    '-i', file,
    '-frames:v', '1',
    ...(Number(width) > 0 ? ['-vf', `scale='min(${Number(width)},iw)':-2`] : []),
    ...qualityArgs(out),
    out,
  ])
  let bytes = 0
  try { bytes = (await stat(out)).size } catch {}
  return result.ok && bytes > 0
    ? { ok: true, source: 'local', bytes }
    : { ok: false, source: 'local', error: result.stderr?.slice(-300) || 'ffmpeg could not read the file' }
}

/** 64-bit average hash used to skip a note for an unchanged picture. */
export async function averageHash({ ffmpeg, file }) {
  const raw = join(dirname(file), `_hash-${process.pid}-${Date.now()}.raw`)
  try {
    const result = await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vf', 'scale=8:8,format=gray', '-f', 'rawvideo', raw], 20000)
    if (!result.ok) return ''
    const buffer = await readFile(raw)
    if (buffer.length < 64) return ''
    const bytes = buffer.subarray(0, 64)
    const avg = bytes.reduce((sum, value) => sum + value, 0) / bytes.length
    return [...bytes].map(value => (value > avg ? '1' : '0')).join('')
  } catch {
    return ''
  } finally {
    try { await unlink(raw) } catch {}
  }
}

export function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return Number.MAX_SAFE_INTEGER
  let distance = 0
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) distance += 1
  return distance
}

function safeHost(url) {
  try { return new URL(url).host } catch { return 'invalid' }
}

/** Resolve the configured ffmpeg binary and report whether it runs. */
export async function probeFfmpeg(bin) {
  const result = await run(bin || 'ffmpeg', ['-hide_banner', '-version'], 15000)
  return result.ok
}
