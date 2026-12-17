/**
 * dsh-study — one auto-note pass.
 *
 * Shared by the panel's `/study/api?action=capture` route and the agent's
 * `study_capture` tool so both callers produce exactly the same note.
 */
import { randomUUID } from 'node:crypto'
import { fetchStream, fetchSubtitles, fetchVideoshot, fetchView, parseInput, sliceTranscript } from './bili.mjs'
import { averageHash, findFrame, frameExt, grabFromSprite, grabFromStream, hamming } from './frames.mjs'
import { describeFrame, formatClock, pickVisionModel } from './vision.mjs'

const BV_RE = /^[A-Za-z0-9_-]{1,32}$/

/** Accept "BV1xx", a URL, or an already-resolved bvid. */
export function resolveBvid(input) {
  const text = String(input ?? '').trim()
  if (!text) return ''
  if (BV_RE.test(text)) return text
  const parsed = parseInput(text)
  return parsed?.bvid ?? ''
}

/** `mm:ss`, `h:mm:ss`, or a bare number of seconds. */
export function parseAt(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.floor(value))
  const text = String(value ?? '').trim()
  if (!text) return 0
  if (/^\d+$/.test(text)) return Math.max(0, Number(text))
  const parts = text.split(':').map((piece) => Number(piece))
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1])
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2])
  return 0
}

export async function ensureVideo(store, config, bvid) {
  const existing = (await store.listVideos()).find((v) => v.bvid === bvid)
  if (existing !== undefined) return existing
  const view = await fetchView({ bvid }, config)
  return store.upsertVideo({ ...view, lastAt: new Date().toISOString() })
}

/**
 * Capture one frame and turn it into a note.
 * @returns {Promise<{ok: true, note: object, source: string, warning?: string, duplicate?: boolean} | {ok: false, error: string, detail?: string, attempts?: object[]}>}
 */
export async function captureAutoNote(ctx, store, config, { bvid, tSec, page = 1 }) {
  const key = String(bvid ?? '')
  if (!BV_RE.test(key)) return { ok: false, error: 'bad_bvid' }
  const at = Math.max(0, Math.floor(Number(tSec) || 0))
  const pageNumber = Math.max(1, Number(page) || 1)

  const record = await ensureVideo(store, config, key)
  const cid = record.pages?.[pageNumber - 1]?.cid ?? record.cid
  if (!cid) return { ok: false, error: 'no_cid' }

  await store.frameDir(key)
  const ext = frameExt(config)
  const out = store.framePath(key, at, ext)
  const ffmpeg = config.ffmpeg || 'ffmpeg'
  // 0 keeps the source resolution; a positive value caps the stored width.
  const width = Number.isFinite(Number(config.frameWidth)) ? Math.max(0, Number(config.frameWidth)) : 0

  // L1: the video stream. L2: the storyboard sprite.
  let grabbed = { ok: false, source: 'none', attempts: [] }
  let streamError = ''
  try {
    const stream = await fetchStream({ bvid: key, cid }, config)
    grabbed = await grabFromStream({ ffmpeg, url: stream.url, backups: stream.backups, t: at, out, width })
    if (!grabbed.ok) streamError = grabbed.error ?? 'stream failed'
  } catch (error) {
    streamError = String(error?.message ?? error)
  }
  if (!grabbed.ok) {
    try {
      const meta = await fetchVideoshot({ bvid: key, cid }, config)
      const sprite = await grabFromSprite({ ffmpeg, meta, t: at, out, width })
      if (sprite.ok) grabbed = sprite
    } catch (error) {
      streamError = `${streamError} / ${String(error?.message ?? error)}`
    }
  }
  if (!grabbed.ok) {
    return {
      ok: false,
      error: 'capture_failed',
      detail: streamError,
      attempts: grabbed.attempts ?? [],
    }
  }

  const hash = await averageHash({ ffmpeg, file: out })
  const data = await store.notes(key)
  const newest = data.notes[data.notes.length - 1]
  if (hash && newest?.hash && newest.warning === undefined && hamming(hash, newest.hash) <= 4) {
    await store.touchVideo(key, { lastAt: new Date().toISOString() })
    return { ok: true, duplicate: true, note: newest, source: grabbed.source }
  }

  let transcript = ''
  try {
    const sub = await fetchSubtitles({ bvid: key, cid }, config)
    if (sub.available) {
      transcript = sliceTranscript(sub.lines, at - 60, at + 60)
        .slice(0, 40)
        .map((line) => line.text)
        .join(' ')
    }
  } catch { /* subtitles are optional */ }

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
      meta: { title: record.title, owner: record.owner, t: at },
      transcript,
    })
    if (described.ok) {
      bodyText = described.text
      model = described.model
    } else {
      warning = described.reason
      if (described.detail) warning += `: ${described.detail}`
    }
  }
  if (!bodyText) {
    bodyText = [
      '## 画面',
      `（自动解析未完成：${warning || 'unknown'}）`,
      '',
      '> 帧图已保存，可在笔记里查看；配置支持图片输入的模型后可重新解析。',
    ].join('\n')
  }

  const note = {
    id: randomUUID(),
    tSec: at,
    body: bodyText,
    frame: `${key}/${at}.${ext}`,
    source: grabbed.source,
    hash,
    model,
    warning: warning || undefined,
    transcript: transcript ? transcript.slice(0, 2000) : undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  data.notes.push(note)
  await store.saveNotes(key, data.notes)
  await store.touchVideo(key, { lastAt: new Date().toISOString(), lastT: at })
  return { ok: true, note, source: grabbed.source, warning: warning || undefined, clock: formatClock(at) }
}

/** Re-run the vision pass over an already captured frame. */
export async function reparseNote(ctx, store, config, { bvid, id }) {
  const key = String(bvid ?? '')
  if (!BV_RE.test(key)) return { ok: false, error: 'bad_bvid' }
  const data = await store.notes(key)
  const note = data.notes.find((n) => n.id === id)
  if (note === undefined) return { ok: false, error: 'note_not_found' }
  if (!note.frame) return { ok: false, error: 'no_frame' }
  const file = await findFrame(store, key, note.tSec)
  if (file === null) return { ok: false, error: 'frame_missing' }
  const record = (await store.listVideos()).find((v) => v.bvid === key)
  const vision = await pickVisionModel(ctx, config)
  if (vision === null) return { ok: false, error: 'no_vision_model' }
  const described = await describeFrame(ctx, {
    file,
    provider: vision.provider,
    model: vision.model,
    meta: { title: record?.title, owner: record?.owner, t: note.tSec },
    transcript: note.transcript ?? '',
  })
  if (!described.ok) return { ok: false, error: described.reason, detail: described.detail }
  note.body = described.text
  note.model = described.model
  note.warning = undefined
  note.updatedAt = new Date().toISOString()
  await store.saveNotes(key, data.notes)
  return { ok: true, note }
}
