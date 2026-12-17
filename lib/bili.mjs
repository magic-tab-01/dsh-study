/**
 * dsh-study — Bilibili read-only client.
 *
 * Anonymous access is enough for metadata, the 480P DASH stream and the
 * storyboard sprite. A SESSDATA cookie additionally unlocks higher quality and
 * CC/AI subtitles; without it those endpoints simply come back empty.
 *
 * WBI signing is deliberately not implemented: the legacy playurl endpoint
 * answers without it (verified 2026-11-30), and search is out of scope.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const REFERER = 'https://www.bilibili.com/'

const BV_RE = /BV[0-9A-Za-z]{10}/
const AV_RE = /av(\d+)/i

let spiCache = { at: 0, cookie: '' }
/** Subtitle tracks change rarely; the endpoint itself is load-balanced unevenly. */
const subtitleCache = new Map()

function headers(cookie) {
  return {
    'User-Agent': UA,
    Referer: REFERER,
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    ...(cookie ? { Cookie: cookie } : {}),
  }
}

async function json(url, cookie, timeoutMs = 15000) {
  const res = await fetch(url, { headers: headers(cookie), signal: AbortSignal.timeout(timeoutMs) })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { throw new Error(`bilibili returned non-JSON (${res.status})`) }
  return body
}

/** Parse a pasted URL, BV id, av id or share text into a video request. */
export function parseInput(input) {
  const text = String(input ?? '').trim()
  if (!text) return null
  const bv = text.match(BV_RE)
  const av = bv ? null : text.match(AV_RE)
  const pageMatch = text.match(/[?&]p=(\d+)/)
  const tMatch = text.match(/[?&]t=(\d+)/)
  return {
    bvid: bv ? bv[0] : '',
    aid: av ? Number(av[1]) : 0,
    page: pageMatch ? Math.max(1, Number(pageMatch[1])) : 1,
    t: tMatch ? Math.max(0, Number(tMatch[1])) : 0,
  }
}

/** Anonymous buvid cookie; Bilibili hands out better defaults with it set. */
async function anonymousCookie() {
  if (spiCache.cookie && Date.now() - spiCache.at < 30 * 60 * 1000) return spiCache.cookie
  try {
    const body = await json('https://api.bilibili.com/x/frontend/finger/spi')
    const b3 = body?.data?.b_3
    const b4 = body?.data?.b_4
    if (b3) spiCache = { at: Date.now(), cookie: `buvid3=${b3}${b4 ? `; buvid4=${b4}` : ''}` }
  } catch { /* anonymous without buvid still works */ }
  return spiCache.cookie
}

/** Cookie header: the user's SESSDATA when configured, plus an anonymous buvid. */
export async function cookieFor(config = {}) {
  const parts = []
  const sess = String(config.sessdata ?? '').trim()
  if (sess) parts.push(`SESSDATA=${sess}`)
  const anon = await anonymousCookie()
  if (anon) parts.push(anon)
  return parts.join('; ')
}

/** Video metadata, normalized for the panel. */
export async function fetchView({ bvid, aid }, config = {}) {
  const cookie = await cookieFor(config)
  const query = bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`
  const body = await json(`https://api.bilibili.com/x/web-interface/view?${query}`, cookie)
  if (body?.code !== 0) throw new Error(body?.message || `view failed (${body?.code})`)
  const d = body.data
  return {
    bvid: d.bvid,
    aid: d.aid,
    cid: d.cid,
    title: d.title,
    desc: (d.desc ?? '').slice(0, 300),
    owner: d.owner?.name ?? '',
    duration: d.duration ?? 0,
    cover: normalizeUrl(d.pic),
    pages: (d.pages ?? []).map(p => ({ page: p.page, cid: p.cid, part: p.part, duration: p.duration })),
    pubdate: d.pubdate ?? 0,
  }
}

/**
 * Resolve a playable DASH video stream.
 * Logged-in requests ask for 1080P; anonymous ones are capped at 480P by
 * Bilibili regardless of what `qn` asks for, so the granted quality is reported
 * back rather than the requested one.
 */
export async function fetchStream({ bvid, cid }, config = {}) {
  const cookie = await cookieFor(config)
  const loggedIn = Boolean(String(config.sessdata ?? '').trim())
  const qn = String(config.quality ?? (loggedIn ? 80 : 64))
  const fourk = loggedIn ? '1' : '0'
  const url = `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&qn=${qn}&fnval=4048&fnver=0&fourk=${fourk}`
  const body = await json(url, cookie)
  if (body?.code !== 0) throw new Error(body?.message || `playurl failed (${body?.code})`)
  const dash = body.data?.dash
  const videos = [...(dash?.video ?? [])].filter(v => v.baseUrl || v.base_url)
  if (!videos.length) {
    const durl = body.data?.durl?.[0]?.url
    if (durl) return { url: durl, width: 0, height: 0, quality: body.data.quality, backups: [], mode: 'durl' }
    throw new Error('playurl returned no stream')
  }
  videos.sort((a, b) => (b.width * b.height) - (a.width * a.height))
  const best = videos[0]
  return {
    url: best.baseUrl ?? best.base_url,
    backups: [...(best.backupUrl ?? best.backup_url ?? [])],
    width: best.width,
    height: best.height,
    quality: body.data.quality,
    // Bilibili reports the requested `qn` in `quality` even when it silently
    // granted a lower stream, so the label follows the real frame height.
    label: qualityLabelForHeight(best.height),
    loggedIn,
    mode: 'dash',
  }
}

/** Short quality label for a real frame height. */
export function qualityLabelForHeight(height) {
  const h = Number(height) || 0
  if (h >= 2000) return '4K'
  if (h >= 1400) return '2K'
  if (h >= 1000) return '1080P'
  if (h >= 700) return '720P'
  if (h >= 470) return '480P'
  if (h >= 340) return '360P'
  return h ? `${h}P` : ''
}

/**
 * Progressive MP4 (durl) for in-panel playback.
 * Bilibili caps this endpoint at 720P for every account — the 1080P track only
 * exists as a separate DASH video stream — but unlike the embed iframe it does
 * carry our login, includes the audio track and supports byte ranges, so the
 * panel can play and seek it directly.
 */
export async function fetchProgressive({ bvid, cid }, config = {}) {
  const cookie = await cookieFor(config)
  const qn = String(config.playQuality ?? 64)
  const url = `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&qn=${qn}&fnval=0&fnver=0&fourk=1`
  const body = await json(url, cookie)
  if (body?.code !== 0) throw new Error(body?.message || `playurl failed (${body?.code})`)
  const item = body.data?.durl?.[0]
  if (!item?.url) throw new Error('playurl returned no progressive stream')
  return {
    url: item.url,
    backups: item.backup_url ?? [],
    size: item.size ?? 0,
    quality: body.data.quality,
    label: qualityLabel(body.data.quality),
    format: body.data.format ?? '',
  }
}

/** Raw DASH tracks (video + audio) at the highest quality the account may use. */
export async function fetchDashRaw({ bvid, cid }, config = {}) {
  const cookie = await cookieFor(config)
  const loggedIn = Boolean(String(config.sessdata ?? '').trim())
  const qn = String(config.quality ?? (loggedIn ? 80 : 64))
  const url = `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&qn=${qn}&fnval=4048&fnver=0&fourk=${loggedIn ? 1 : 0}`
  const body = await json(url, cookie)
  if (body?.code !== 0) throw new Error(body?.message || `playurl failed (${body?.code})`)
  return { dash: body.data?.dash, quality: body.data?.quality, accept: body.data?.accept_description }
}

/** Map Bilibili's quality code to the short label shown in the panel. */export function qualityLabel(quality) {
  const code = Number(quality)
  const table = {
    6: '240P', 16: '360P', 32: '480P', 64: '720P', 74: '720P60',
    80: '1080P', 112: '1080P+', 116: '1080P60', 120: '4K', 125: 'HDR', 126: '杜比', 127: '8K',
  }
  return table[code] ?? (code ? `${code}` : '')
}

/** Validate a SESSDATA cookie against the account endpoint. */
export async function checkLogin(sessdata) {
  const value = String(sessdata ?? '').trim()
  if (!value) return { loggedIn: false }
  const cookie = `SESSDATA=${value}`
  try {
    const body = await json('https://api.bilibili.com/x/web-interface/nav', cookie)
    const data = body?.data ?? {}
    if (body?.code === 0 && data.isLogin === true) {
      return { loggedIn: true, uname: data.uname ?? '', vip: data.vipStatus === 1 }
    }
    return { loggedIn: false, code: body?.code, message: body?.message }
  } catch (error) {
    return { loggedIn: false, message: String(error?.message ?? error) }
  }
}

/** Storyboard sprite metadata: sheets of img_x_len x img_y_len thumbnails. */
export async function fetchVideoshot({ bvid, cid }, config = {}) {
  const cookie = await cookieFor(config)
  const body = await json(`https://api.bilibili.com/x/player/videoshot?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&index=1`, cookie)
  if (body?.code !== 0 || !body.data?.image) return null
  const d = body.data
  return {
    sheets: String(d.image).split(',').filter(Boolean).map(normalizeUrl),
    index: Array.isArray(d.index) ? d.index : [],
    cols: Number(d.img_x_len) || 10,
    rows: Number(d.img_y_len) || 10,
    cellWidth: Number(d.img_x_size) || 160,
    cellHeight: Number(d.img_y_size) || 90,
  }
}

/**
 * CC/AI subtitles, when the account may read them.
 *
 * The endpoint is load-balanced across backends that do not always expose the
 * same tracks (a call may answer `zh` + `en`, the next only `ai-zh`), so an
 * empty answer is retried once and the best available track is preferred.
 */
export async function fetchSubtitles({ bvid, cid }, config = {}) {
  const cacheKey = `sub:${bvid}:${cid}`
  const cached = subtitleCache.get(cacheKey)
  if (cached !== undefined && Date.now() - cached.at < 10 * 60 * 1000) return cached.value

  const result = await loadSubtitles({ bvid, cid }, config)
  // Only positive answers are cached: the endpoint regularly answers with an
  // empty list for a moment, and a cached miss would hide the tracks for good.
  if (result.available) {
    subtitleCache.set(cacheKey, { value: result, at: Date.now() })
    if (subtitleCache.size > 60) subtitleCache.delete(subtitleCache.keys().next().value)
  }
  return result
}

async function loadSubtitles({ bvid, cid }, config = {}) {
  const cookie = await cookieFor(config)
  const url = `https://api.bilibili.com/x/player/v2?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}`
  const rank = (item) => {
    const lan = String(item.lan ?? '')
    if (lan === 'zh') return 0
    if (lan === 'zh-CN' || lan === 'zh-Hans') return 1
    if (lan.startsWith('zh')) return 2
    if (lan.startsWith('ai-zh')) return 3
    if (lan.startsWith('en')) return 4
    return 5
  }

  let best = null
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const body = await json(url, cookie)
    const list = body?.data?.subtitle?.subtitles ?? []
    if (list.length > 0) {
      best = [...list].sort((a, b) => rank(a) - rank(b))
      // A human Chinese track is worth taking; an `ai-zh` answer may come from a
      // backend that hides the uploaded `zh`/`en` tracks, so look once more.
      if (rank(best[0]) <= 2) break
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 500))
  }
  if (best === null) return { available: false, lines: [] }

  // Uploaders sometimes park a one-line spam track on `zh-CN`; the real
  // transcript may sit on `zh`. Walk the ranked tracks and take the first one
  // that actually covers the video, so Chinese wins over English when both exist.
  let chosen = null
  for (const track of best.slice(0, 4)) {
    const subtitleUrl = normalizeUrl(track.subtitle_url ?? '')
    if (!subtitleUrl) continue
    let lines = []
    try {
      const sub = await json(subtitleUrl, cookie)
      lines = (sub?.body ?? []).map(item => ({
        from: Number(item.from),
        to: Number(item.to),
        text: String(item.content ?? ''),
      }))
    } catch {
      continue
    }
    if (lines.length < 3) continue
    chosen = { lan: track.lan, lines }
    break
  }
  if (chosen === null) return { available: false, lines: [] }
  return { available: true, lan: chosen.lan, lines: chosen.lines }
}

/** Lines within [from, to] seconds, merged into a compact transcript. */
export function sliceTranscript(lines, from, to) {
  return lines.filter(l => l.to >= from && l.from <= to)
}

export function normalizeUrl(value) {
  if (!value) return ''
  if (value.startsWith('//')) return `https:${value}`
  return value
}

export const BILI_UA = UA
export const BILI_REFERER = REFERER
