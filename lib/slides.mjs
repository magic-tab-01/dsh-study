/**
 * dsh-study — render a PowerPoint deck to images.
 *
 * Extracting text from PPTX would lose the layout that makes slides worth
 * reading, so the deck is opened by the local PowerPoint via COM and each slide
 * is exported as a PNG into a cache directory keyed by the file's identity.
 */
import { createHash } from 'node:crypto'
import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { spawn } from 'node:child_process'

const EXPORT_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
try {
  $deck = $app.Presentations.Open($env:DSH_SLIDES_IN, $true, $false, $false)
  try {
    $deck.Export($env:DSH_SLIDES_OUT, 'PNG', [int]$env:DSH_SLIDES_W, [int]$env:DSH_SLIDES_H)
  } finally {
    $deck.Close()
  }
} finally {
  $app.Quit()
}
`

/**
 * Export every slide of `file` to PNG, reusing a previous run when the file has
 * not changed.
 * @returns {Promise<{ok: boolean, dir?: string, slides?: object[], error?: string}>}
 */
export async function exportSlides({ file, cacheRoot, width = 1600, height = 900, timeoutMs = 180000 }) {
  let info
  try {
    info = await stat(file)
  } catch {
    return { ok: false, error: 'not_found' }
  }
  if (!info.isFile()) return { ok: false, error: 'not_a_file' }

  const key = createHash('sha1').update(`${file}|${info.size}|${info.mtimeMs}`).digest('hex').slice(0, 16)
  const dir = join(cacheRoot, key)
  const meta = join(dir, 'meta.json')

  try {
    const cached = JSON.parse(await readFile(meta, 'utf8'))
    if (Array.isArray(cached.slides) && cached.slides.length > 0) {
      return { ok: true, dir, slides: cached.slides, cached: true }
    }
  } catch { /* not exported yet */ }

  await mkdir(dir, { recursive: true })
  const scriptFile = join(dir, 'export.ps1')
  await writeFile(scriptFile, EXPORT_SCRIPT, 'utf8')

  const ok = await new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptFile], {
      env: {
        ...process.env,
        DSH_SLIDES_IN: file,
        DSH_SLIDES_OUT: dir,
        DSH_SLIDES_W: String(width),
        DSH_SLIDES_H: String(height),
      },
      stdio: 'ignore',
      windowsHide: true,
    })
    const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch {} }, timeoutMs)
    child.on('error', () => { clearTimeout(timer); resolve(false) })
    child.on('exit', (code) => { clearTimeout(timer); resolve(code === 0) })
  })

  if (!ok) {
    return { ok: false, error: 'PowerPoint 未能导出（可能没有安装 PowerPoint，或文件已损坏）' }
  }

  let names = []
  try {
    names = (await readdir(dir)).filter((name) => /\.(png|jpe?g)$/i.test(name))
  } catch { names = [] }
  if (names.length === 0) return { ok: false, error: '导出完成但没有生成图片' }

  const slides = names
    .map((name) => ({ name, index: Number((/(\d+)/.exec(name) ?? [])[1] ?? 0) }))
    .sort((a, b) => a.index - b.index)
    .map((item, position) => ({ index: position + 1, name: item.name, path: join(dir, item.name) }))

  await writeFile(meta, JSON.stringify({ file, slides }, null, 2), 'utf8')
  return { ok: true, dir, slides }
}
