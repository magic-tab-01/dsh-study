/**
 * dsh-study — PDF annotations.
 *
 * One document per file under `annotations/<key>.json`. Rectangles are stored
 * normalized to the page (0..1) so a highlight survives zoom changes, and every
 * mutation is a validated read-modify-write with an atomic rename so a crash can
 * never leave a half-written file behind.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const KINDS = new Set(['highlight', 'underline', 'note', 'question'])
const COLORS = new Set(['yellow', 'green', 'blue', 'pink', 'purple'])
const MAX_RECTS = 60
const MIN_RECT = 0.001
const MAX_TEXT = 4000
const MAX_ITEMS = 5000

const KEY_RE = /^[A-Za-z0-9_-]{1,64}$/

function clamp01(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.min(1, Math.max(0, number))
}

/** Keep only well-formed rectangles, clamped into the page box. */
function cleanRects(input) {
  if (!Array.isArray(input)) return []
  const out = []
  for (const rect of input.slice(0, MAX_RECTS)) {
    if (rect === null || typeof rect !== 'object') continue
    const x = clamp01(rect.x)
    const y = clamp01(rect.y)
    const w = Math.min(1 - x, clamp01(rect.w))
    const h = Math.min(1 - y, clamp01(rect.h))
    if (w < MIN_RECT || h < MIN_RECT) continue
    out.push({ x, y, w, h })
  }
  return out
}

function cleanText(value) {
  return String(value ?? '').slice(0, MAX_TEXT)
}

/** Path of one document's annotation file. */
export function annotationFile(store, key) {
  return join(store.root, 'annotations', `${key}.json`)
}

async function readDocument(store, key) {
  const file = annotationFile(store, key)
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    if (parsed && Array.isArray(parsed.items)) {
      return { schemaVersion: 1, key, items: parsed.items, updatedAt: parsed.updatedAt ?? '' }
    }
  } catch { /* missing or corrupt: start empty */ }
  return { schemaVersion: 1, key, items: [], updatedAt: '' }
}

async function writeDocument(store, key, items) {
  const file = annotationFile(store, key)
  await mkdir(dirname(file), { recursive: true })
  const document_ = { schemaVersion: 1, key, items, updatedAt: new Date().toISOString() }
  const temp = `${file}.${process.pid}.tmp`
  await writeFile(temp, JSON.stringify(document_, null, 2), 'utf8')
  await rename(temp, file)
  return document_
}

/** Statistics shown in the reader rail. */
export function annotationStats(items) {
  const stats = { total: items.length, highlights: 0, notes: 0, questions: 0 }
  for (const item of items) {
    if (item.kind === 'highlight' || item.kind === 'underline') stats.highlights += 1
    else if (item.kind === 'note') stats.notes += 1
    else if (item.kind === 'question') stats.questions += 1
  }
  return stats
}

export async function listAnnotations(store, key) {
  if (!KEY_RE.test(String(key ?? ''))) throw new Error('bad_key')
  const document_ = await readDocument(store, key)
  return { ...document_, stats: annotationStats(document_.items) }
}

/** Append one annotation; returns the document and the stored item. */
export async function addAnnotation(store, key, input = {}) {
  if (!KEY_RE.test(String(key ?? ''))) throw new Error('bad_key')
  const kind = KINDS.has(input.kind) ? input.kind : 'highlight'
  const color = COLORS.has(input.color) ? input.color : 'yellow'
  const page = Math.max(1, Math.floor(Number(input.page) || 1))
  const rects = cleanRects(input.rects)
  if (rects.length === 0) throw new Error('empty_rects')
  const quote = cleanText(input.quote)
  const comment = cleanText(input.comment)

  const document_ = await readDocument(store, key)
  if (document_.items.length >= MAX_ITEMS) throw new Error('too_many')
  const item = {
    id: `a-${randomUUID().replace(/-/g, '').slice(0, 8)}`,
    page,
    kind,
    color,
    rects,
    quote,
    comment,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  const saved = await writeDocument(store, key, [...document_.items, item])
  return { document: saved, item, stats: annotationStats(saved.items) }
}

/** Patch comment / color / kind of one annotation. */
export async function updateAnnotation(store, key, id, patch = {}) {
  if (!KEY_RE.test(String(key ?? ''))) throw new Error('bad_key')
  const document_ = await readDocument(store, key)
  const index = document_.items.findIndex((item) => item.id === id)
  if (index < 0) throw new Error('not_found')
  const current = document_.items[index]
  const next = { ...current }
  if (patch.comment !== undefined) next.comment = cleanText(patch.comment)
  if (COLORS.has(patch.color)) next.color = patch.color
  if (KINDS.has(patch.kind)) next.kind = patch.kind
  next.updatedAt = new Date().toISOString()
  const items = document_.items.slice()
  items[index] = next
  const saved = await writeDocument(store, key, items)
  return { document: saved, item: next, stats: annotationStats(saved.items) }
}

export async function removeAnnotation(store, key, id) {
  if (!KEY_RE.test(String(key ?? ''))) throw new Error('bad_key')
  const document_ = await readDocument(store, key)
  const items = document_.items.filter((item) => item.id !== id)
  if (items.length === document_.items.length) throw new Error('not_found')
  const saved = await writeDocument(store, key, items)
  return { document: saved, stats: annotationStats(saved.items) }
}

/** Delete a document's annotation file (used when a file is removed). */
export async function dropAnnotations(store, key) {
  if (!KEY_RE.test(String(key ?? ''))) return false
  try {
    await unlink(annotationFile(store, key))
    return true
  } catch {
    return false
  }
}
