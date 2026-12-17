/**
 * dsh-study 鈥?HTTP API for the panel.
 *
 * One exact route `/study/api` owned by the Host plugin. The browser reaches it
 * same-origin in the Web profile, and on Desktop the `dsh-app://app` protocol
 * handler forwards every non-static path to the Host with the session cookie,
 * so no extra transport is involved. Reads use GET, mutations use POST with a
 * JSON content type (cross-site forms cannot produce one without a preflight).
 */
import { appendFile, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import {
  checkLogin, fetchDashRaw, fetchProgressive, fetchStream, fetchSubtitles, fetchView, parseInput, qualityLabel, qualityLabelForHeight, sliceTranscript,
} from './bili.mjs'
import { averageHash, findFrame, frameExt, grabFromFile, hamming, probeFfmpeg } from './frames.mjs'
import { describeFrame, formatClock, pickVisionModel } from './vision.mjs'
import { captureAutoNote, ensureVideo, reparseNote } from './capture.mjs'
import { pollQrLogin, startQrLogin } from './login.mjs'
import { importBiliCache } from './import.mjs'
import { exportSlides } from './slides.mjs'
import { exportPdfPages, pdfPageCount, renderPdfPage } from './pdf.mjs'
import { addAnnotation, listAnnotations, removeAnnotation, updateAnnotation } from './annotations.mjs'
import { translateSelection } from './translate.mjs'
import { dashMime, pickDashTracks, remuxArgsForPair, trackAttempts } from './dash.mjs'

const ROUTE = '/study/api'
const MAX_BODY_BYTES = 256 * 1024
const BV_RE = /^[A-Za-z0-9_-]{1,32}$/
const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/
const VIDEO_EXT = new Map([
  ['.mp4', 'video/mp4'], ['.m4v', 'video/mp4'], ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm'], ['.mkv', 'video/x-matroska'], ['.avi', 'video/x-msvideo'],
  ['.ts', 'video/mp2t'], ['.flv', 'video/x-flv'], ['.wmv', 'video/x-ms-wmv'],
])
const SLIDE_EXT = new Set(['.pptx', '.ppt', '.pptm', '.ppsx'])

export function registerStudyRoutes(ctx, store, config) {
  return ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    handler: (req, res) => { void handle(req, res, ctx, store, config) },
  })
}

async function handle(req, res, ctx, store, config) {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const method = (req.method ?? 'GET').toUpperCase()
  const action = url.searchParams.get('action') ?? ''
  try {
    if (method === 'GET' || method === 'HEAD') return await handleGet(action, url, req, res, ctx, store, config)
    if (method === 'POST') return await handlePost(action, req, res, ctx, store, config)
    return sendJson(res, 405, { ok: false, error: 'method_not_allowed' })
  } catch (error) {
    const message = String(error?.message ?? error)
    return sendJson(res, 500, { ok: false, error: 'internal', message })
  }
}

// ---- reads ---------------------------------------------------------------

async function handleGet(action, url, req, res, ctx, store, config) {
  switch (action) {
    case 'state': {
      const videos = await store.listVideos()
      const notes = {}
      for (const video of videos) notes[video.bvid] = (await store.notes(video.bvid)).notes
      const vision = await pickVisionModel(ctx, config)
      const prefs = await store.prefs()
      const credential = await store.credential()
      return sendJson(res, 200, {
        ok: true,
        port: Number(req.socket?.localPort ?? 0) || 0,
        videos,
        notes,
        docsRoot: prefs.docsRoot || docsRootOf(config),
        playbackRate: Number(prefs.playbackRate) > 0 ? Number(prefs.playbackRate) : 1,
        last: prefs.last ?? null,
        capabilities: {
          ffmpeg: config.ffmpeg || 'ffmpeg',
          ffmpegReady: await probeFfmpeg(config.ffmpeg || 'ffmpeg'),
          vision: vision === null ? null : { provider: vision.provider, model: vision.model, source: vision.source },
          loggedIn: Boolean(String(credential.sessdata ?? '').trim()),
          uname: credential.uname ?? '',
          vip: credential.vip === true,
          quality: credential.sessdata ? '1080P' : '480P',
        },
      })
    }
    case 'video': {
      const bvid = url.searchParams.get('bvid') ?? ''
      if (!BV_RE.test(bvid)) return sendJson(res, 400, { ok: false, error: 'bad_bvid' })
      let record = (await store.listVideos()).find(v => v.bvid === bvid)
      if (record === undefined) {
        const view = await fetchView({ bvid }, config)
        record = await store.upsertVideo({ ...view, lastAt: new Date().toISOString() })
      }
      const page = Math.max(1, Number(url.searchParams.get('page') ?? 1))
      const cid = record.pages?.[page - 1]?.cid ?? record.cid
      const effective = withCredential(config, await store.credential())
      const pageDuration = Math.max(0, Math.floor(record.pages?.[page - 1]?.duration ?? record.duration ?? 0))
      let dash = null
      try {
        const tracks = await dashTracks(bvid, page, cid, effective)
        if (tracks) {
          dash = {
            mime: dashMime(tracks),
            height: tracks.video.height,
            label: qualityLabelForHeight(tracks.video.height),
          }
        }
      } catch { dash = null }
      let stream = null
      try {
        const cached = await streamSource(bvid, page, cid, effective)
        stream = { label: cached.label, quality: cached.quality, mode: 'progressive' }
      } catch (error) {
        stream = { error: String(error?.message ?? error) }
      }
      return sendJson(res, 200, {
        ok: true,
        video: record,
        page,
        cid,
        pageDuration,
        stream,
        dash,
      })
    }
    case 'frame': {
      const key = url.searchParams.get('key') || url.searchParams.get('bvid') || ''
      const t = Number(url.searchParams.get('t') ?? 0)
      if (!KEY_RE.test(key) || !Number.isFinite(t)) return sendJson(res, 400, { ok: false, error: 'bad_request' })
      const file = await findFrame(store, key, t)
      if (file === null) return sendJson(res, 404, { ok: false, error: 'frame_not_found' })
      let bytes
      try { bytes = await readFile(file) } catch { return sendJson(res, 404, { ok: false, error: 'frame_not_found' }) }
      res.writeHead(200, {
        'content-type': /\.png$/i.test(file) ? 'image/png' : 'image/jpeg',
        'content-length': bytes.length,
        'cache-control': 'private, max-age=86400',
      })
      res.end(bytes)
      return undefined
    }
    case 'subtitle': {
      const bvid = url.searchParams.get('bvid') ?? ''
      const cid = Number(url.searchParams.get('cid') ?? 0)
      const t = Number(url.searchParams.get('t') ?? 0)
      if (!BV_RE.test(bvid) || !cid) return sendJson(res, 400, { ok: false, error: 'bad_request' })
      const sub = await fetchSubtitles({ bvid, cid }, withCredential(config, await store.credential()))
      if (!sub.available) return sendJson(res, 200, { ok: true, available: false, lines: [] })
      if (url.searchParams.get('full') === '1') {
        return sendJson(res, 200, { ok: true, available: true, lan: sub.lan, lines: sub.lines.slice(0, 4000) })
      }
      return sendJson(res, 200, { ok: true, available: true, lan: sub.lan, lines: sliceTranscript(sub.lines, t - 60, t + 60) })
    }
    case 'docs': {
      const target = resolve(url.searchParams.get('path') || docsRootOf(config))
      let dirents
      try { dirents = await readdir(target, { withFileTypes: true }) } catch (error) {
        return sendJson(res, 200, { ok: false, error: 'unreadable', message: String(error?.message ?? error), path: target })
      }
      const entries = []
      for (const dirent of dirents.slice(0, 500)) {
        const full = join(target, dirent.name)
        let size = 0
        try { size = dirent.isDirectory() ? 0 : (await stat(full)).size } catch { size = 0 }
        entries.push({ name: dirent.name, path: full, dir: dirent.isDirectory(), size })
      }
      entries.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
      const parent = dirname(target)
      return sendJson(res, 200, { ok: true, path: target, parent: parent === target ? '' : parent, entries })
    }
    case 'doc': {
      const target = resolve(String(url.searchParams.get('path') ?? ''))
      let info
      try { info = await stat(target) } catch { return sendJson(res, 200, { ok: false, error: 'not_found' }) }
      if (!info.isFile()) return sendJson(res, 200, { ok: false, error: 'not_a_file' })
      const ext = extname(target).toLowerCase()
      if (VIDEO_EXT.has(ext)) {
        return sendJson(res, 200, {
          ok: true,
          kind: 'video',
          name: basename(target),
          path: target,
          bytes: info.size,
          key: docKeyFor(target),
          mime: VIDEO_EXT.get(ext),
        })
      }
      if (ext === '.pdf') {
        return sendJson(res, 200, {
          ok: true,
          kind: 'pdf',
          name: basename(target),
          path: target,
          bytes: info.size,
          key: docKeyFor(target),
        })
      }
      if (SLIDE_EXT.has(ext)) {
        return sendJson(res, 200, {
          ok: true,
          kind: 'slides',
          name: basename(target),
          path: target,
          bytes: info.size,
          key: docKeyFor(target),
        })
      }
      if (info.size > 2 * 1024 * 1024) return sendJson(res, 200, { ok: true, kind: 'too-large', name: basename(target), bytes: info.size })
      const buffer = await readFile(target)
      if (buffer.includes(0)) return sendJson(res, 200, { ok: true, kind: 'binary', name: basename(target), bytes: info.size, path: target })
      return sendJson(res, 200, {
        ok: true,
        kind: 'text',
        name: basename(target),
        path: target,
        bytes: info.size,
        markdown: ['.md', '.markdown', '.mdx'].includes(ext),
        key: docKeyFor(target),
        text: buffer.toString('utf8').slice(0, 400_000),
      })
    }
    case 'notes': {
      const key = String(url.searchParams.get('key') ?? '')
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(key)) return sendJson(res, 400, { ok: false, error: 'bad_key' })
      return sendJson(res, 200, { ok: true, key, notes: (await store.notes(key)).notes })
    }
    case 'account': {
      const credential = await store.credential()
      const sessdata = String(credential.sessdata ?? config.sessdata ?? '').trim()
      if (!sessdata) return sendJson(res, 200, { ok: true, loggedIn: false, quality: '480P' })
      const check = await checkLogin(sessdata)
      if (check.loggedIn) return sendJson(res, 200, { ok: true, loggedIn: true, uname: check.uname, vip: check.vip, quality: '1080P' })
      return sendJson(res, 200, { ok: true, loggedIn: false, message: check.message ?? '登录已失效', quality: '480P' })
    }
    case 'qr.poll': {
      const key = url.searchParams.get('key') ?? ''
      const result = await pollQrLogin(key)
      if (result.state !== 'ok') return sendJson(res, 200, { ok: true, ...result })
      const check = await checkLogin(result.sessdata)
      if (!check.loggedIn) {
        return sendJson(res, 200, { ok: false, state: 'error', message: check.message ?? '登录态校验失败' })
      }
      const saved = await store.saveCredential({
        sessdata: result.sessdata,
        uname: check.uname,
        vip: check.vip === true,
        checkedAt: new Date().toISOString(),
      })
      return sendJson(res, 200, { ok: true, state: 'ok', uname: saved.uname, vip: saved.vip, quality: '1080P' })
    }
    case 'stream': {
      const bvid = url.searchParams.get('bvid') ?? ''
      const page = Math.max(1, Number(url.searchParams.get('page') ?? 1))
      if (!BV_RE.test(bvid)) return sendJson(res, 400, { ok: false, error: 'bad_bvid' })
      const effective = withCredential(config, await store.credential())
      let record
      try {
        record = await ensureVideo(store, effective, bvid)
      } catch (error) {
        return sendJson(res, 200, { ok: false, error: 'video_unavailable', message: String(error?.message ?? error) })
      }
      const cid = record.pages?.[page - 1]?.cid ?? record.cid
      if (!cid) return sendJson(res, 400, { ok: false, error: 'no_cid' })
      let source
      try {
        source = await streamSource(bvid, page, cid, effective)
      } catch (error) {
        return sendJson(res, 200, { ok: false, error: 'stream_unavailable', message: String(error?.message ?? error) })
      }
      await logRequest(store, 'stream', { bvid, page, range: String(req.headers.range ?? '') })
      return await proxyStream(req, res, source)    }
    case 'dash': {
      const bvid = url.searchParams.get('bvid') ?? ''
      const page = Math.max(1, Number(url.searchParams.get('page') ?? 1))
      const at = Math.max(0, Number(url.searchParams.get('t') ?? 0))
      await logRequest(store, 'dash', { bvid, page, t: at })
      if (!BV_RE.test(bvid)) return sendJson(res, 400, { ok: false, error: 'bad_bvid' })
      const effective = withCredential(config, await store.credential())
      let record
      try {
        record = await ensureVideo(store, effective, bvid)
      } catch (error) {
        return sendJson(res, 200, { ok: false, error: 'video_unavailable', message: String(error?.message ?? error) })
      }
      const cid = record.pages?.[page - 1]?.cid ?? record.cid
      if (!cid) return sendJson(res, 400, { ok: false, error: 'no_cid' })
      // A multi-part video reports the whole series' duration; a seek is only
      // meaningful inside the current part.
      const pageDuration = Math.max(0, Math.floor(record.pages?.[page - 1]?.duration ?? record.duration ?? 0))
      const clamped = pageDuration > 0 ? Math.min(at, Math.max(0, pageDuration - 10)) : at
      let tracks
      try {
        tracks = await dashTracks(bvid, page, cid, effective)
      } catch (error) {
        return sendJson(res, 200, { ok: false, error: 'dash_unavailable', message: String(error?.message ?? error) })
      }
      if (!tracks) return sendJson(res, 200, { ok: false, error: 'dash_empty' })
      return await pipeRemux(req, res, config, tracks, clamped)
    }
    case 'slidefile': {
      // Only slides the exporter produced are readable through this route.
      const target = resolve(String(url.searchParams.get('path') ?? ''))
      const root = resolve(join(store.root, 'slides'))
      if (!target.startsWith(root + sep)) return sendJson(res, 403, { ok: false, error: 'forbidden' })
      let bytes
      try { bytes = await readFile(target) } catch { return sendJson(res, 404, { ok: false, error: 'not_found' }) }
      res.writeHead(200, {
        'content-type': /\.jpe?g$/i.test(target) ? 'image/jpeg' : 'image/png',
        'content-length': bytes.length,
        'cache-control': 'private, max-age=86400',
      })
      res.end(bytes)
      return undefined
    }
    case 'local': {
      const target = resolve(String(url.searchParams.get('path') ?? ''))
      return await serveFileRange(req, res, store, target, {
        type: VIDEO_EXT.get(extname(target).toLowerCase()) || 'application/octet-stream',
        tag: 'local',
      })
    }
    case 'pdf': {
      // The reader streams the document through pdf.js, which needs ranges.
      const target = resolve(String(url.searchParams.get('path') ?? ''))
      return await serveFileRange(req, res, store, target, { type: 'application/pdf', tag: 'pdf' })
    }
    case 'annotations': {
      const key = String(url.searchParams.get('key') ?? '')
      if (!KEY_RE.test(key)) return sendJson(res, 400, { ok: false, error: 'bad_key' })
      return sendJson(res, 200, { ok: true, ...(await listAnnotations(store, key)) })
    }
    case 'health': {
      return sendJson(res, 200, {
        ok: true,
        ffmpeg: await probeFfmpeg(config.ffmpeg || 'ffmpeg'),
        vision: await pickVisionModel(ctx, config),
        root: store.root,
      })
    }
    default:
      return sendJson(res, 400, { ok: false, error: 'unknown_action' })
  }
}

// ---- writes --------------------------------------------------------------

async function handlePost(action, req, res, ctx, store, config) {
  const type = String(req.headers['content-type'] ?? '')
  if (!type.toLowerCase().includes('application/json')) {
    return sendJson(res, 415, { ok: false, error: 'json_required' })
  }
  const body = await readJsonBody(req)
  if (body === null) return sendJson(res, 400, { ok: false, error: 'bad_body' })

  switch (action) {
    case 'add': {
      const parsed = parseInput(body.input)
      if (parsed === null) return sendJson(res, 400, { ok: false, error: 'unrecognized_input' })
      if (!parsed.bvid && !parsed.aid) return sendJson(res, 400, { ok: false, error: 'no_bvid' })
      const view = await fetchView(parsed, config)
      const record = await store.upsertVideo({ ...view, lastAt: new Date().toISOString() })
      return sendJson(res, 200, { ok: true, video: record, page: parsed.page, t: parsed.t })
    }
    case 'remove': {
      await store.removeVideo(String(body.bvid ?? ''))
      return sendJson(res, 200, { ok: true })
    }
    case 'note.add': {
      const key = String(body.key ?? body.bvid ?? '')
      if (!KEY_RE.test(key)) return sendJson(res, 400, { ok: false, error: 'bad_key' })
      const data = await store.notes(key)
      const note = {
        id: randomUUID(),
        tSec: Math.max(0, Math.floor(Number(body.tSec ?? 0))),
        body: String(body.body ?? '').trim(),
        frame: /^[A-Za-z0-9_-]{1,64}\/\d+\.(png|jpg)$/.test(String(body.frame ?? '')) ? String(body.frame) : '',
        source: 'manual',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      if (!note.body) return sendJson(res, 400, { ok: false, error: 'empty_body' })
      data.notes.push(note)
      await store.saveNotes(key, data.notes)
      return sendJson(res, 200, { ok: true, note })
    }
    case 'note.update': {
      const key = String(body.key ?? body.bvid ?? '')
      const id = String(body.id ?? '')
      const data = await store.notes(key)
      const note = data.notes.find(n => n.id === id)
      if (note === undefined) return sendJson(res, 404, { ok: false, error: 'note_not_found' })
      if (typeof body.body === 'string') note.body = body.body.trim()
      if (Number.isFinite(Number(body.tSec))) note.tSec = Math.max(0, Math.floor(Number(body.tSec)))
      note.updatedAt = new Date().toISOString()
      await store.saveNotes(key, data.notes)
      return sendJson(res, 200, { ok: true, note })
    }
    case 'note.delete': {
      const key = String(body.key ?? body.bvid ?? '')
      const id = String(body.id ?? '')
      const data = await store.notes(key)
      const before = data.notes.length
      const notes = data.notes.filter(n => n.id !== id)
      if (notes.length === before) return sendJson(res, 404, { ok: false, error: 'note_not_found' })
      await store.saveNotes(key, notes)
      return sendJson(res, 200, { ok: true })
    }
    case 'prefs': {
      const patch = {}
      if (typeof body.docsRoot === 'string' && body.docsRoot.trim()) patch.docsRoot = resolve(body.docsRoot.trim())
      const rate = Number(body.playbackRate)
      if (Number.isFinite(rate) && rate >= 0.25 && rate <= 3) patch.playbackRate = rate
      const saved = await store.savePrefs(patch)
      return sendJson(res, 200, { ok: true, prefs: saved })
    }
    case 'qr.start': {
      const login = await startQrLogin()
      return sendJson(res, 200, { ok: true, key: login.key, svg: login.svg, expiresIn: login.expiresIn })
    }
    case 'credential': {
      if (body.clear === true) {
        await store.clearCredential()
        return sendJson(res, 200, { ok: true, loggedIn: false, quality: '480P' })
      }
      const sessdata = String(body.sessdata ?? '').trim().replace(/^SESSDATA=/, '')
      if (!sessdata) return sendJson(res, 400, { ok: false, error: 'empty_credential' })
      const check = await checkLogin(sessdata)
      if (!check.loggedIn) {
        return sendJson(res, 200, { ok: false, error: 'login_failed', message: check.message ?? '这个 SESSDATA 无效或已过期' })
      }
      const saved = await store.saveCredential({ sessdata, uname: check.uname, vip: check.vip === true, checkedAt: new Date().toISOString() })
      return sendJson(res, 200, { ok: true, loggedIn: true, uname: saved.uname, vip: saved.vip, quality: '1080P' })
    }
    case 'clientlog': {
      const line = {
        at: new Date().toISOString(),
        message: String(body.message ?? '').slice(0, 400),
        detail: String(body.detail ?? '').slice(0, 600),
        extra: body.extra && typeof body.extra === 'object' ? body.extra : undefined,
      }
      try {
        const file = join(store.root, 'client.log')
        let previous = ''
        try { previous = await readFile(file, 'utf8') } catch { previous = '' }
        const lines = previous.split('\n').filter(Boolean).slice(-199)
        lines.push(JSON.stringify(line))
        await writeFile(file, lines.join('\n') + '\n', 'utf8')
      } catch { /* diagnostics must never break playback */ }
      return sendJson(res, 200, { ok: true })
    }
    case 'importbili': {
      const dir = resolve(String(body.dir ?? ''))
      const result = await importBiliCache(dir, config.ffmpeg || 'ffmpeg')
      return sendJson(res, 200, result)
    }
    case 'slides': {
      const target = resolve(String(body.path ?? ''))
      const result = await exportSlides({ file: target, cacheRoot: join(store.root, 'slides') })
      return sendJson(res, 200, result)
    }
    case 'pdfinfo': {
      const target = resolve(String(body.path ?? ''))
      const result = await pdfPageCount({
        file: target,
        cacheRoot: join(store.root, 'slides'),
        pdfinfo: config.pdfinfo || 'pdfinfo',
      })
      return sendJson(res, 200, result)
    }
    case 'pdfpage': {
      const target = resolve(String(body.path ?? ''))
      const result = await renderPdfPage({
        file: target,
        cacheRoot: join(store.root, 'slides'),
        page: Number(body.page ?? 1),
        pdftoppm: config.pdftoppm || 'pdftoppm',
        pdftotext: config.pdftotext || 'pdftotext',
      })
      return sendJson(res, 200, result)
    }
    case 'rate': {
      // 0–5 stars: how much the video is worth studying. 0 clears the rating.
      const bvid = String(body.bvid ?? '')
      if (!BV_RE.test(bvid)) return sendJson(res, 400, { ok: false, error: 'bad_bvid' })
      const stars = Math.max(0, Math.min(5, Math.floor(Number(body.stars) || 0)))
      const record = await store.touchVideo(bvid, { stars })
      if (record === undefined) return sendJson(res, 404, { ok: false, error: 'not_found' })
      return sendJson(res, 200, { ok: true, bvid, stars: record.stars })
    }
    case 'progress': {
      // Remember where playback stopped so returning to the panel resumes there.
      const bvid = String(body.bvid ?? '')
      if (!BV_RE.test(bvid)) return sendJson(res, 400, { ok: false, error: 'bad_bvid' })
      const page = Math.max(1, Math.floor(Number(body.page) || 1))
      const t = Math.max(0, Math.floor(Number(body.t) || 0))
      const saved = await store.savePrefs({ last: { bvid, page, t, at: new Date().toISOString() } })
      // Per-video progress powering the library list, independent of "last".
      await store.touchVideo(bvid, { progress: { page, t, at: new Date().toISOString() } }).catch(() => {})
      return sendJson(res, 200, { ok: true, last: saved.last })
    }
    case 'translate': {
      const result = await translateSelection(ctx, config, {
        text: String(body.text ?? ''),
        context: String(body.context ?? ''),
      })
      return sendJson(res, 200, result)
    }
    case 'annotate.add': {
      const key = String(body.key ?? '')
      if (!KEY_RE.test(key)) return sendJson(res, 400, { ok: false, error: 'bad_key' })
      try {
        const result = await addAnnotation(store, key, body)
        return sendJson(res, 200, { ok: true, item: result.item, stats: result.stats, items: result.document.items })
      } catch (error) {
        return sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
      }
    }
    case 'annotate.update': {
      const key = String(body.key ?? '')
      if (!KEY_RE.test(key)) return sendJson(res, 400, { ok: false, error: 'bad_key' })
      try {
        const result = await updateAnnotation(store, key, String(body.id ?? ''), body)
        return sendJson(res, 200, { ok: true, item: result.item, stats: result.stats, items: result.document.items })
      } catch (error) {
        return sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
      }
    }
    case 'annotate.remove': {
      const key = String(body.key ?? '')
      if (!KEY_RE.test(key)) return sendJson(res, 400, { ok: false, error: 'bad_key' })
      try {
        const result = await removeAnnotation(store, key, String(body.id ?? ''))
        return sendJson(res, 200, { ok: true, stats: result.stats, items: result.document.items })
      } catch (error) {
        return sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
      }
    }
    case 'snapshot': {
      // Grab the picture only: used when a hand-written note should keep the
      // frame it was written about.
      const target = resolve(String(body.path ?? ''))
      const at = Math.max(0, Math.floor(Number(body.tSec ?? 0)))
      let info
      try { info = await stat(target) } catch { return sendJson(res, 404, { ok: false, error: 'not_found' }) }
      if (!info.isFile()) return sendJson(res, 400, { ok: false, error: 'not_a_file' })
      const key = docKeyFor(target)
      await store.frameDir(key)
      const ext = frameExt(config)
      const out = store.framePath(key, at, ext)
      const ffmpeg = config.ffmpeg || 'ffmpeg'
      const width = Number.isFinite(Number(config.frameWidth)) ? Math.max(0, Number(config.frameWidth)) : 0
      const grabbed = await grabFromFile({ ffmpeg, file: target, t: at, out, width })
      if (!grabbed.ok) return sendJson(res, 200, { ok: false, error: 'capture_failed', detail: grabbed.error })
      return sendJson(res, 200, { ok: true, frame: `${key}/${at}.${ext}` })
    }
    case 'localcapture': {
      const target = resolve(String(body.path ?? ''))
      const at = Math.max(0, Math.floor(Number(body.tSec ?? 0)))
      let info
      try { info = await stat(target) } catch { return sendJson(res, 404, { ok: false, error: 'not_found' }) }
      if (!info.isFile()) return sendJson(res, 400, { ok: false, error: 'not_a_file' })
      const key = docKeyFor(target)
      await store.frameDir(key)
      const ext = frameExt(config)
      const out = store.framePath(key, at, ext)
      const ffmpeg = config.ffmpeg || 'ffmpeg'
      const width = Number.isFinite(Number(config.frameWidth)) ? Math.max(0, Number(config.frameWidth)) : 0
      const grabbed = await grabFromFile({ ffmpeg, file: target, t: at, out, width })
      if (!grabbed.ok) {
        return sendJson(res, 200, { ok: false, error: 'capture_failed', detail: grabbed.error })
      }
      const hash = await averageHash({ ffmpeg, file: out })
      const data = await store.notes(key)
      const newest = data.notes[data.notes.length - 1]
      if (hash && newest?.hash && newest.warning === undefined && hamming(hash, newest.hash) <= 4) {
        return sendJson(res, 200, { ok: true, duplicate: true, note: newest })
      }
      // A Bilibili cache folder carries the real identity next to the tracks;
      // without it the note would only ever see a file name.
      const meta = await localVideoMeta(target)
      const effective = withCredential(config, await store.credential())
      let transcript = ''
      if (meta?.bvid && meta?.cid) {
        try {
          const sub = await fetchSubtitles({ bvid: meta.bvid, cid: meta.cid }, effective)
          if (sub.available) {
            transcript = sliceTranscript(sub.lines, at - 60, at + 60).slice(0, 40).map((line) => line.text).join(' ')
          }
        } catch { /* subtitles are optional */ }
      }
      const vision = await pickVisionModel(ctx, config)
      let bodyText = ''
      let model = null
      let warning = ''
      if (vision === null) {
        warning = 'NO_VISION_MODEL'
      } else {
        const described = await describeFrame(ctx, {
          file: out,
          provider: vision.provider,
          model: vision.model,
          meta: {
            title: meta?.groupTitle
              ? `${meta.groupTitle}${meta.p > 1 ? ` · P${meta.p}` : ''} ${meta.title}`.trim()
              : (meta?.title || basename(target)),
            owner: meta?.owner || '',
            t: at,
          },
          transcript,
        })
        if (described.ok) {
          bodyText = described.text
          model = described.model
        } else {
          warning = described.reason
        }
      }
      if (!bodyText) {
        bodyText = `## 画面\n（自动解析未完成：${warning || 'unknown'}）\n\n> 帧图已保存，配置支持图片输入的模型后可重新解析。`
      }
      const note = {
        id: randomUUID(),
        tSec: at,
        body: bodyText,
        frame: `${key}/${at}.${ext}`,
        source: 'local',
        hash,
        model,
        warning: warning || undefined,
        transcript: transcript ? transcript.slice(0, 2000) : undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      data.notes.push(note)
      await store.saveNotes(key, data.notes)
      return sendJson(res, 200, {
        ok: true,
        note,
        source: 'local',
        warning: warning || undefined,
        clock: formatClock(at),
      })
    }
    case 'capture': {
      const credential = await store.credential()
      const result = await captureAutoNote(ctx, store, withCredential(config, credential), {
        bvid: String(body.bvid ?? ''), tSec: body.tSec, page: body.page,
      })
      if (!result.ok) return sendJson(res, 200, { ok: false, ...result })
      return sendJson(res, 200, {
        ...result,
        frameUrl: result.note
          ? `${ROUTE}?action=frame&bvid=${encodeURIComponent(String(body.bvid ?? ''))}&t=${result.note.tSec}`
          : undefined,
      })
    }
    case 'reparse': {
      const credential = await store.credential()
      const result = await reparseNote(ctx, store, withCredential(config, credential), {
        bvid: String(body.bvid ?? ''), id: String(body.id ?? ''),
      })
      return sendJson(res, 200, result)
    }
    default:
      return sendJson(res, 400, { ok: false, error: 'unknown_action' })
  }
}

function docsRootOf(config) {
  const configured = String(config?.docsRoot ?? '').trim()
  if (configured) return resolve(configured)
  return process.cwd()
}

/** Panel config with the stored login layered over it. */
function withCredential(config, credential) {
  const stored = String(credential?.sessdata ?? '').trim()
  const sessdata = stored || String(config?.sessdata ?? '').trim()
  return sessdata ? { ...config, sessdata } : config
}

// ---- 1080P remux ---------------------------------------------------------

const dashCache = new Map()

/** Video + audio tracks for one page, cached alongside the stream URLs. */
async function dashTracks(bvid, page, cid, config) {
  const key = `d:${bvid}:${page}`
  const hit = dashCache.get(key)
  if (hit !== undefined && Date.now() - hit.at < STREAM_TTL_MS) return hit.tracks
  const raw = await fetchDashRaw({ bvid, cid }, config)
  const tracks = pickDashTracks(raw?.dash)
  if (tracks === null) return null
  dashCache.set(key, { tracks, at: Date.now() })
  if (dashCache.size > 50) dashCache.delete(dashCache.keys().next().value)
  return tracks
}

/**
 * Stream one ffmpeg remux to the panel.
 *
 * A CDN node that ignores byte ranges makes ffmpeg emit the init segment and
 * stop, so the response is only committed after real media arrives; before that
 * the next candidate host gets a turn.
 */
async function pipeRemux(req, res, config, tracks, at) {
  const pairs = trackAttempts(tracks)
  const insecureTls = config.insecureMediaTls !== false
  for (const pair of pairs) {
    const outcome = await attemptRemux(req, res, config, tracks, pair, at, insecureTls)
    if (outcome !== 'empty') return undefined
  }
  if (!res.headersSent) {
    sendJson(res, 200, { ok: false, error: 'dash_unavailable', detail: 'no CDN node served the seek range' })
  }
  return undefined
}

const COMMIT_BYTES = 96 * 1024

function attemptRemux(req, res, config, tracks, pair, at, insecureTls) {
  return new Promise((resolve) => {
    const args = remuxArgsForPair({ tracks, pair, t: at, insecureTls })
    let child
    try {
      child = spawn(config.ffmpeg || 'ffmpeg', args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
    } catch {
      resolve('empty')
      return
    }

    let settled = false
    let committed = false
    let bytes = 0
    let lastDataAt = Date.now()
    const chunks = []
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      clearInterval(stallWatch)
      resolve(value)
    }
    const kill = () => { try { child.kill('SIGKILL') } catch {} }
    const timer = setTimeout(() => {
      if (committed) return
      kill()
      finish('empty')
    }, 12000)
    // A node that answers the range request but never sends media writes the
    // init segment and waits; give up on it quickly instead of blocking the
    // other candidates.
    const stallWatch = setInterval(() => {
      if (settled || committed) return
      if (bytes > 0 && Date.now() - lastDataAt > 2500) {
        kill()
        finish('empty')
      }
    }, 700)

    child.stdout.on('data', (chunk) => {
      lastDataAt = Date.now()
      if (committed) { res.write(chunk); return }
      chunks.push(chunk)
      bytes += chunk.length
      if (bytes < COMMIT_BYTES) return
      committed = true
      res.writeHead(200, { 'content-type': 'video/mp4', 'cache-control': 'no-store' })
      for (const pending of chunks) res.write(pending)
      chunks.length = 0
    })
    child.stdout.on('error', () => {
      kill()
      if (committed) { try { res.end() } catch {} ; finish('streaming') } else finish('empty')
    })
    child.on('error', () => {
      if (committed) { try { res.end() } catch {} ; finish('streaming') } else finish('empty')
    })
    child.on('exit', () => {
      if (committed) { try { res.end() } catch {} ; finish('streaming') } else finish('empty')
    })
    req.on('close', () => {
      kill()
      finish(committed ? 'streaming' : 'aborted')
    })
  })
}

/** Identity of a Bilibili client cache folder, when the file sits in one. */
async function localVideoMeta(file) {
  try {
    const info = JSON.parse(await readFile(join(dirname(file), 'videoInfo.json'), 'utf8'))
    if (!info || typeof info !== 'object') return null
    return {
      title: typeof info.title === 'string' ? info.title : '',
      groupTitle: typeof info.groupTitle === 'string' ? info.groupTitle : '',
      owner: typeof info.uname === 'string' ? info.uname : '',
      bvid: typeof info.bvid === 'string' ? info.bvid : '',
      cid: Number(info.cid) || 0,
      p: Number(info.p) || 0,
    }
  } catch {
    return null
  }
}

/** Stable note key for one document path. */
function docKeyFor(path) {
  return 'doc-' + createHash('sha1').update(String(path)).digest('hex').slice(0, 16)
}

// ---- in-panel playback ---------------------------------------------------

const STREAM_TTL_MS = 8 * 60 * 1000
const streamCache = new Map()
const PROXY_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** Resolve (and briefly cache) one progressive stream URL for a page. */
async function streamSource(bvid, page, cid, config) {
  const key = `${bvid}:${page}`
  const hit = streamCache.get(key)
  if (hit !== undefined && Date.now() - hit.at < STREAM_TTL_MS) return hit
  const stream = await fetchProgressive({ bvid, cid }, config)
  const entry = {
    url: stream.url,
    backups: stream.backups ?? [],
    at: Date.now(),
    quality: stream.quality,
    label: stream.label,
  }
  streamCache.set(key, entry)
  if (streamCache.size > 50) streamCache.delete(streamCache.keys().next().value)
  return entry
}

/**
 * Stream the CDN file through the Host so the panel plays it same-origin.
 * Range requests pass through unchanged, which is what makes seeking work.
 */
async function proxyStream(req, res, source) {
  const candidates = [source.url, ...(source.backups ?? [])].filter(Boolean)
  let lastError = ''
  for (const target of candidates) {
    const headers = { 'User-Agent': PROXY_UA, Referer: 'https://www.bilibili.com/', Accept: '*/*' }
    if (req.headers.range) headers.Range = String(req.headers.range)
    let upstream
    try {
      upstream = await fetch(target, { headers })
    } catch (error) {
      lastError = String(error?.message ?? error)
      continue
    }
    if (!upstream.ok && upstream.status !== 206) {
      lastError = `upstream ${upstream.status}`
      try { await upstream.body?.cancel() } catch {}
      continue
    }
    const outgoing = {}
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const value = upstream.headers.get(name)
      if (value) outgoing[name] = value
    }
    if (!outgoing['accept-ranges']) outgoing['accept-ranges'] = 'bytes'
    if (!outgoing['content-type']) outgoing['content-type'] = 'video/mp4'
    outgoing['cache-control'] = 'no-store'
    res.writeHead(upstream.status, outgoing)
    if (req.method === 'HEAD' || upstream.body === null) {
      res.end()
      return undefined
    }
    Readable.fromWeb(upstream.body).pipe(res)
    return undefined
  }
  res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
  res.end(`stream unavailable: ${lastError}`)
  return undefined
}

/** Stream one local file with byte ranges (video seeking and pdf.js streaming). */
async function serveFileRange(req, res, store, target, { type, tag }) {
  let info
  try { info = await stat(target) } catch { return sendJson(res, 404, { ok: false, error: 'not_found' }) }
  if (!info.isFile()) return sendJson(res, 404, { ok: false, error: 'not_a_file' })
  await logRequest(store, tag, { range: String(req.headers.range ?? ''), method: req.method, size: info.size })

  const range = String(req.headers.range ?? '')
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (match !== null && (match[1] !== '' || match[2] !== '')) {
    let start
    let end
    if (match[1] === '') {
      // Suffix range (`bytes=-2048`): the LAST N bytes, not the first N.
      const length = Number(match[2])
      start = Math.max(0, info.size - length)
      end = info.size - 1
    } else {
      start = Number(match[1])
      end = match[2] === '' ? info.size - 1 : Math.min(Number(match[2]), info.size - 1)
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) {
      res.writeHead(416, { 'content-range': `bytes */${info.size}` })
      res.end()
      return undefined
    }
    res.writeHead(206, {
      'content-type': type,
      'content-length': end - start + 1,
      'content-range': `bytes ${start}-${end}/${info.size}`,
      'accept-ranges': 'bytes',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    })
    await logRequest(store, `${tag}-206`, { start, end, bytes: end - start + 1 })
    createReadStream(target, { start, end }).pipe(res)
    return undefined
  }

  res.writeHead(200, {
    'content-type': type,
    'content-length': info.size,
    'accept-ranges': 'bytes',
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
  })
  await logRequest(store, `${tag}-200`, { bytes: info.size })
  createReadStream(target).pipe(res)
  return undefined
}

/** Append one diagnostic line about a media request (Range headers included). */
async function logRequest(store, message, extra = {}) {
  try {
    await appendFile(
      join(store.root, 'requests.log'),
      JSON.stringify({ at: new Date().toISOString(), message, extra }) + '\n',
      'utf8',
    )
  } catch { /* diagnostics must never break playback */ }
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return null
    chunks.push(chunk)
  }
  if (size === 0) return {}
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
  })
  res.end(body)
}

/** Frame presence check used by the panel to decide whether to show a thumbnail. */
export async function frameExists(store, bvid, t) {
  if (!KEY_RE.test(String(bvid ?? ''))) return false
  return (await findFrame(store, bvid, t)) !== null
}
