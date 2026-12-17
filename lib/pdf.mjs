/**
 * dsh-study — render PDF pages to images.
 *
 * poppler's `pdftoppm` is the smallest dependency that gives real page
 * rendering, so pages are rasterised into the same cache folder the slide
 * viewer already reads from.
 */
import { createHash } from 'node:crypto'
import { openSync, closeSync } from 'node:fs'
import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { spawn } from 'node:child_process'

/** Run a poppler tool and return its stdout (written to a file, no pipes). */
async function capture(tool, args, outFile, timeoutMs) {
  const fd = openSync(outFile, 'w')
  try {
    return await new Promise((resolve) => {
      const child = spawn(tool, args, { stdio: ['ignore', fd, 'ignore'], windowsHide: true })
      const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch {} }, timeoutMs)
      child.on('error', () => { clearTimeout(timer); resolve(false) })
      child.on('exit', (code) => { clearTimeout(timer); resolve(code === 0) })
    })
  } finally {
    closeSync(fd)
  }
}

/** One string per PDF page, or an empty list when text extraction fails. */
async function extractText({ file, dir, pdftotext, timeoutMs }) {
  const outFile = join(dir, 'text.txt')
  const ok = await capture(pdftotext, ['-layout', '-enc', 'UTF-8', file, '-'], outFile, timeoutMs)
  if (!ok) return []
  let raw = ''
  try { raw = await readFile(outFile, 'utf8') } catch { return [] }
  return raw.split('\f').map((page) => page.replace(/\s+$/, ''))
}

/** Cache folder shared by every page of one PDF. */
async function pdfCacheDir(file, cacheRoot) {
  const info = await stat(file)
  const key = createHash('sha1').update(`pdf|${file}|${info.size}|${info.mtimeMs}`).digest('hex').slice(0, 16)
  const dir = join(cacheRoot, key)
  await mkdir(dir, { recursive: true })
  return dir
}

/** Page count through `pdfinfo`; 0 when it cannot be read. */
export async function pdfPageCount({ file, pdfinfo = 'pdfinfo', cacheRoot, timeoutMs = 30000 }) {
  let info
  try { info = await stat(file) } catch { return { ok: false, error: 'not_found' } }
  if (!info.isFile()) return { ok: false, error: 'not_a_file' }
  const dir = await pdfCacheDir(file, cacheRoot)
  const metaFile = join(dir, 'info.json')
  try {
    const cached = JSON.parse(await readFile(metaFile, 'utf8'))
    if (cached.pages > 0) return { ok: true, pages: cached.pages, dir, cached: true }
  } catch { /* not counted yet */ }

  const outFile = join(dir, 'info.txt')
  const ok = await capture(pdfinfo, [file], outFile, timeoutMs)
  if (!ok) return { ok: false, error: 'pdfinfo 读取失败（装 poppler，或检查 PDF 是否加密）' }
  let raw = ''
  try { raw = await readFile(outFile, 'utf8') } catch { raw = '' }
  const pages = Number((/^Pages:\s+(\d+)/mi.exec(raw) ?? [])[1] ?? 0)
  if (!pages) return { ok: false, error: '读不出页数' }
  await writeFile(metaFile, JSON.stringify({ file, pages }), 'utf8')
  return { ok: true, pages, dir }
}

/**
 * Render one page on demand — a whole large deck in one go is slow enough to be
 * killed by the timeout, and the reader only needs the page in front of it.
 */
export async function renderPdfPage({
  file, cacheRoot, page, pdftoppm = 'pdftoppm', pdftotext = 'pdftotext', width = 1600, timeoutMs = 60000,
}) {
  const number = Math.max(1, Math.floor(Number(page) || 1))
  let info
  try { info = await stat(file) } catch { return { ok: false, error: 'not_found' } }
  if (!info.isFile()) return { ok: false, error: 'not_a_file' }

  const dir = await pdfCacheDir(file, cacheRoot)
  const image = join(dir, `p${number}.png`)
  const textFile = join(dir, `p${number}.txt`)

  let imageReady = false
  try { imageReady = (await stat(image)).size > 0 } catch { imageReady = false }

  if (!imageReady) {
    const root = join(dir, `p${number}`)
    const ok = await capture(pdftoppm, [
      '-png', '-singlefile',
      '-f', String(number), '-l', String(number),
      '-scale-to-x', String(width), '-scale-to-y', '-1',
      file, root,
    ], join(dir, 'render.log'), timeoutMs)
    if (!ok) {
      return {
        ok: false,
        error: '这一页渲染失败（文件过大或已加密；可在配置里调大超时/换 pdftoppm 路径）',
      }
    }
  }

  let text = ''
  const haveText = await stat(textFile).then(() => true).catch(() => false)
  if (!haveText) {
    await capture(pdftotext, ['-layout', '-enc', 'UTF-8', '-f', String(number), '-l', String(number), file, '-'], textFile, timeoutMs)
  }
  try { text = (await readFile(textFile, 'utf8')).replace(/\s+$/, '') } catch { text = '' }

  return { ok: true, page: number, path: image, text }
}

/**
 * Export every page of `file` to PNG, reusing a previous run when the file has
 * not changed.
 * @returns {Promise<{ok: boolean, dir?: string, slides?: object[], error?: string}>}
 */
export async function exportPdfPages({ file, cacheRoot, pdftoppm = 'pdftoppm', pdftotext = 'pdftotext', width = 1600, timeoutMs = 120000 }) {
  let info
  try {
    info = await stat(file)
  } catch {
    return { ok: false, error: 'not_found' }
  }
  if (!info.isFile()) return { ok: false, error: 'not_a_file' }

  const key = createHash('sha1').update(`pdf|${file}|${info.size}|${info.mtimeMs}`).digest('hex').slice(0, 16)
  const dir = join(cacheRoot, key)
  const meta = join(dir, 'meta.json')

  try {
    const cached = JSON.parse(await readFile(meta, 'utf8'))
    if (Array.isArray(cached.slides) && cached.slides.length > 0) {
      return { ok: true, dir, slides: cached.slides, cached: true }
    }
  } catch { /* not rendered yet */ }

  await mkdir(dir, { recursive: true })
  const root = join(dir, basename(file, '.pdf').replace(/[\\/:*?"<>|]/g, '_') || 'page')

  const result = await new Promise((resolve) => {
    const child = spawn(pdftoppm, [
      '-png',
      '-scale-to-x', String(width),
      '-scale-to-y', '-1',
      file,
      root,
    ], { stdio: 'ignore', windowsHide: true })
    const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch {} }, timeoutMs)
    child.on('error', (error) => { clearTimeout(timer); resolve({ ok: false, error: String(error?.message ?? error) }) })
    child.on('exit', (code) => { clearTimeout(timer); resolve({ ok: code === 0, error: code === 0 ? '' : `pdftoppm exit ${code}` }) })
  })

  if (!result.ok) {
    return {
      ok: false,
      error: /ENOENT/.test(result.error)
        ? '找不到 pdftoppm（安装 poppler，或在配置里填 pdftoppm 的绝对路径）'
        : `PDF 渲染失败：${result.error}`,
    }
  }

  let names = []
  try {
    names = (await readdir(dir)).filter((name) => /\.png$/i.test(name) && name.startsWith(basename(root)))
  } catch { names = [] }
  if (names.length === 0) return { ok: false, error: '渲染完成但没有生成图片' }

  const slides = names
    .map((name) => ({ name, index: Number((/-(\d+)\.png$/i.exec(name) ?? [])[1] ?? 0) }))
    .sort((a, b) => a.index - b.index)
    .map((item, position) => ({ index: position + 1, name: item.name, path: join(dir, item.name) }))

  // Page text alongside the picture: the raster is not selectable on its own.
  const texts = await extractText({ file, dir, pdftotext, timeoutMs })
  slides.forEach((slide) => {
    const text = texts[slide.index - 1]
    if (typeof text === 'string' && text.trim()) slide.text = text
  })

  await writeFile(meta, JSON.stringify({ file, slides }, null, 2), 'utf8')
  return { ok: true, dir, slides }
}
