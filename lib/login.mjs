/**
 * dsh-study — Bilibili QR login.
 *
 * The app never asks for a password: it shows the official login QR, the user
 * scans it with the Bilibili mobile app, and the poll response hands back the
 * session cookies. Only SESSDATA is kept.
 */
import qrcode from './vendor/qrcode.mjs'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const HEADERS = {
  'User-Agent': UA,
  Referer: 'https://www.bilibili.com/',
  Origin: 'https://www.bilibili.com',
  Accept: 'application/json, text/plain, */*',
}

async function call(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000), redirect: 'manual' })
  const text = await res.text()
  let body = null
  try { body = JSON.parse(text) } catch { /* poll may answer an empty body */ }
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  return { status: res.status, body, cookies }
}

/** Ask for one login QR; the SVG is rendered by the Host so the panel stays dependency-free. */
export async function startQrLogin() {
  const { body } = await call('https://passport.bilibili.com/x/passport-login/web/qrcode/generate')
  if (body?.code !== 0 || !body.data?.url || !body.data?.qrcode_key) {
    throw new Error(body?.message || '生成二维码失败')
  }
  const url = body.data.url
  const qr = qrcode(0, 'M')
  qr.addData(url)
  qr.make()
  return {
    key: body.data.qrcode_key,
    url,
    svg: qr.createSvgTag(4, 8),
    expiresIn: 180,
  }
}

/**
 * Poll one login attempt.
 * @returns {Promise<{state: 'waiting'|'scanned'|'expired'|'ok'|'error', sessdata?: string, message?: string}>}
 */
export async function pollQrLogin(key) {
  const safe = String(key ?? '').trim()
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(safe)) return { state: 'error', message: '无效的二维码' }
  const { body, cookies } = await call(`https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=${encodeURIComponent(safe)}`)
  const data = body?.data ?? {}
  const code = Number(data.code)
  if (code === 86101) return { state: 'waiting' }
  if (code === 86090) return { state: 'scanned' }
  if (code === 86038) return { state: 'expired', message: '二维码已过期' }
  if (code === 0) {
    const sessdata = extractSessdata(cookies, data.url)
    if (!sessdata) return { state: 'error', message: '登录成功但没有拿到 SESSDATA' }
    return { state: 'ok', sessdata }
  }
  return { state: 'waiting', message: data.message ?? '' }
}

function extractSessdata(cookies, url) {
  for (const cookie of cookies ?? []) {
    const match = /(?:^|;\s*)SESSDATA=([^;]+)/.exec(cookie)
    if (match) return decodeURIComponent(match[1])
  }
  if (typeof url === 'string' && url) {
    try {
      const parsed = new URL(url, 'https://www.bilibili.com')
      const value = parsed.searchParams.get('sessdata') ?? parsed.searchParams.get('SESSDATA')
      if (value) return decodeURIComponent(value)
    } catch { /* ignore */ }
  }
  return ''
}
