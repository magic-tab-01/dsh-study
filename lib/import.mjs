/**
 * dsh-study — import a Bilibili client download folder.
 *
 * The client stores one DASH track per file (`<id>-<page>-<quality>.m4s`) and
 * prefixes every file with nine ASCII zeros, so neither a player nor ffmpeg can
 * open them. Importing strips that prefix, pairs the video track with the audio
 * track and remuxes them into one playable MP4 without re-encoding.
 */
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { spawn } from 'node:child_process'

const HEADER_BYTES = 9
const M4S_RE = /^(.+)-(\d+)\.m4s$/i

/** Audio quality ids start with 302, video ids with 300/301. */
function isAudioQuality(code) {
  return String(code).startsWith('302')
}

/** The client writes one videoInfo.json per cached page. */
async function readVideoInfo(dir) {
  try {
    const parsed = JSON.parse(await readFile(join(dir, 'videoInfo.json'), 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function safeFileName(value) {
  return String(value ?? '')
    .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
}

/** `BV1xx-P2-汉语配音.mp4`, falling back to the cache id. */
function outputName({ info, key, page }) {
  const bvid = typeof info?.bvid === 'string' ? info.bvid : ''
  const title = safeFileName(info?.title)
  const base = bvid || key.replace(/-\d+$/, '')
  const parts = [base]
  if (Number(page) > 0) parts.push(`P${Number(page)}`)
  if (title) parts.push(title)
  return `${parts.join('-')}.mp4`
}

async function stripHeader(source, target) {
  await new Promise((resolve, reject) => {
    const input = createReadStream(source, { start: HEADER_BYTES })
    const output = createWriteStream(target)
    input.on('error', reject)
    output.on('error', reject)
    output.on('finish', resolve)
    input.pipe(output)
  })
}

async function remux(ffmpeg, videoFile, audioFile, output, timeoutMs = 180000) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', videoFile]
  if (audioFile) args.push('-i', audioFile)
  args.push('-c', 'copy')
  if (audioFile) args.push('-map', '0:v:0', '-map', '1:a:0')
  args.push('-movflags', '+faststart', output)
  return await new Promise((resolve) => {
    const child = spawn(ffmpeg, args, { stdio: 'ignore', windowsHide: true })
    const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch {} }, timeoutMs)
    child.on('error', () => { clearTimeout(timer); resolve(false) })
    child.on('exit', (code) => { clearTimeout(timer); resolve(code === 0) })
  })
}

/**
 * Import every track pair found in one cache folder.
 * @returns {Promise<{ok: boolean, outputs?: object[], error?: string}>}
 */
export async function importBiliCache(dir, ffmpeg) {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (error) {
    return { ok: false, error: '目录不可读：' + String(error?.message ?? error) }
  }

  const groups = new Map()
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const match = M4S_RE.exec(entry.name)
    if (match === null) continue
    const key = match[1]
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ file: join(dir, entry.name), code: match[2] })
  }
  if (groups.size === 0) return { ok: false, error: '这个目录里没有 .m4s 分轨文件' }

  const tempDir = join(dir, '.dsh-import')
  await mkdir(tempDir, { recursive: true })
  const outputs = []
  const info = await readVideoInfo(dir)

  try {
    for (const [key, files] of groups) {
      const audio = files.find((item) => isAudioQuality(item.code))
      const video = files.find((item) => !isAudioQuality(item.code))
      if (video === undefined) continue

      const videoTemp = join(tempDir, `${key}-v.mp4`)
      await stripHeader(video.file, videoTemp)
      let audioTemp = null
      if (audio !== undefined) {
        audioTemp = join(tempDir, `${key}-a.m4a`)
        await stripHeader(audio.file, audioTemp)
      }

      // The `-<n>-` in the file name is the download stream index, not the
      // video page; videoInfo.json carries the real page number.
      const idMatch = /^(.+?)-(\d+)$/.exec(key)
      const page = Number(info?.p) || Number(idMatch?.[2]) || 1
      const name = outputName({ info, key, page })
      const output = join(dir, name)

      const ok = await remux(ffmpeg, videoTemp, audioTemp, output)
      if (!ok) continue
      const written = await stat(output).catch(() => null)
      outputs.push({ path: output, name, bytes: written?.size ?? 0 })
    }
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {})
  }

  if (outputs.length === 0) return { ok: false, error: '合并失败，可能不是完整的 B站缓存' }
  return { ok: true, outputs, dir: basename(dir) }
}
