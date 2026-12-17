/**
 * dsh-study — agent tools.
 *
 * Same operations the panel uses, exposed to the model so a conversation can
 * drive the study workflow: add a video, capture a frame into a note, read and
 * write notes.
 */
import { createHash } from 'node:crypto'
import { fetchView, parseInput } from './bili.mjs'
import { captureAutoNote, ensureVideo, parseAt, resolveBvid } from './capture.mjs'
import { formatClock } from './vision.mjs'

const text = (value) => [{ type: 'text', text: value }]

function clock(value) {
  return formatClock(value)
}

function docKey(path) {
  return 'doc-' + createHash('sha1').update(String(path)).digest('hex').slice(0, 16)
}

/** Panel config with the login stored by the panel layered over it. */
async function settingsFor(store, config) {
  const credential = await store.credential()
  const stored = String(credential?.sessdata ?? '').trim()
  const sessdata = stored || String(config?.sessdata ?? '').trim()
  return sessdata ? { ...config, sessdata } : config
}

function renderNotes(video, notes) {
  if (!notes.length) return text(`${video?.title ?? video?.bvid ?? '该对象'}还没有笔记。`)
  const lines = notes.map((note, index) => `${index + 1}. [${clock(note.tSec)}] (${note.source})\n${note.body}`)
  return text(`# ${video?.title ?? video?.bvid ?? '笔记'}\n\n${lines.join('\n\n')}`)
}

/** Register the three study tools on this plugin's context. */
export function registerStudyTools(ctx, store, config) {
  const disposers = []

  disposers.push(ctx.tools.register({
    name: 'study_capture',
    description: '自动记笔记：从 B站视频的指定时间点抽出一帧画面，用支持图片输入的模型解析成笔记（只有「画面要点」小节），保存到学习笔记并返回。适合“把这一刻的画面记下来”。',
    parameters: {
      type: 'object',
      properties: {
        video: { type: 'string', description: 'BV 号或 B站视频链接。' },
        at: { type: 'string', description: '时间点，mm:ss 或 h:mm:ss，也接受纯秒数。' },
        page: { type: 'integer', description: '分P 序号，默认 1。' },
      },
      required: ['video'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => text(value?.note ? `已记笔记（${clock(value.note.tSec)}，来源：${value.note.source}）\n\n${value.note.body}` : '没有生成笔记。'),
    },
    async execute(args) {
      const bvid = resolveBvid(args.video)
      if (!bvid) throw new Error('没有识别出 BV 号：' + String(args.video))
      const result = await captureAutoNote(ctx, store, await settingsFor(store, config), {
        bvid,
        tSec: parseAt(args.at),
        page: Number(args.page) || 1,
      })
      if (!result.ok) throw new Error(`抓帧失败：${result.detail ?? result.error}`)
      // `undefined` fields (an absent warning, say) make the tool result fail the
      // lossless-JSON check, so hand back a plain JSON copy.
      const plain = JSON.parse(JSON.stringify(result))
      if (result.duplicate) return { duplicate: true, note: plain.note }
      return plain
    },
  }))

  disposers.push(ctx.tools.register({
    name: 'study_notes',
    description: '读取或写入学习笔记。action=list 列出某个视频（或某个文档路径）的笔记；action=add 追加一条手写笔记；action=delete 删除一条。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'delete'], description: '要执行的操作。' },
        video: { type: 'string', description: 'BV 号或链接；与 file 二选一。' },
        file: { type: 'string', description: '文档的绝对路径；与 video 二选一。' },
        body: { type: 'string', description: 'action=add 时的笔记正文（Markdown）。' },
        at: { type: 'string', description: 'action=add 时的时间点，可省略。' },
        id: { type: 'string', description: 'action=delete 时的笔记 id。' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => {
        if (value?.notes) return renderNotes(value.video, value.notes)
        return text(value?.deleted ? '已删除。' : '完成。')
      },
    },
    async execute(args) {
      const videoInput = String(args.video ?? '').trim()
      const bvid = videoInput ? resolveBvid(videoInput) : ''
      const key = bvid || (args.file ? docKey(args.file) : '')
      if (!key) throw new Error('需要 video（BV 号/链接）或 file（文档路径）之一')
      const data = await store.notes(key)
      const record = bvid ? (await store.listVideos()).find((item) => item.bvid === bvid) : undefined

      if (args.action === 'list') return { key, video: record ?? { bvid: key }, notes: data.notes }
      if (args.action === 'add') {
        const body = String(args.body ?? '').trim()
        if (!body) throw new Error('body 不能为空')
        const note = {
          id: `note-${Date.now().toString(36)}`,
          tSec: parseAt(args.at),
          body,
          frame: '',
          source: 'manual',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
        data.notes.push(note)
        await store.saveNotes(key, data.notes)
        return { key, video: record ?? { bvid: key }, notes: data.notes, added: note }
      }
      if (args.action === 'delete') {
        const id = String(args.id ?? '')
        const before = data.notes.length
        const notes = data.notes.filter((note) => note.id !== id)
        if (notes.length === before) throw new Error('没找到这条笔记：' + id)
        await store.saveNotes(key, notes)
        return { key, deleted: true, notes }
      }
      throw new Error('未知 action：' + String(args.action))
    },
  }))

  disposers.push(ctx.tools.register({
    name: 'study_library',
    description: '管理学习面板的视频库：action=list 列出已收藏视频；action=add 按链接/BV 号加入并返回标题、时长、分P；action=remove 移除。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'remove'], description: '要执行的操作。' },
        video: { type: 'string', description: 'BV 号或链接（add/remove 必填）。' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => {
        if (Array.isArray(value?.videos)) {
          if (!value.videos.length) return text('视频库是空的。')
          return text(value.videos.map((item, index) => `${index + 1}. ${item.title} — ${item.bvid}（${clock(item.duration)}）`).join('\n'))
        }
        return text(value?.video ? `已加入：${value.video.title}（${value.video.bvid}）` : '完成。')
      },
    },
    async execute(args) {
      if (args.action === 'list') return { videos: await store.listVideos() }
      const bvid = resolveBvid(args.video)
      if (!bvid) throw new Error('没有识别出 BV 号：' + String(args.video ?? ''))
      if (args.action === 'remove') {
        await store.removeVideo(bvid)
        return { removed: bvid, videos: await store.listVideos() }
      }
      if (args.action === 'add') {
        const parsed = parseInput(String(args.video))
        const view = await fetchView(parsed ?? { bvid }, await settingsFor(store, config))
        const record = await store.upsertVideo({ ...view, lastAt: new Date().toISOString() })
        return { video: record }
      }
      throw new Error('未知 action：' + String(args.action))
    },
  }))

  return () => { for (const dispose of disposers) dispose() }
}

/** Kept for callers that only need to make sure a video exists. */
export { ensureVideo }
