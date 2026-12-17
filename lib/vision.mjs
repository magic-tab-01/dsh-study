/**
 * dsh-study — vision pass over one captured frame.
 *
 * The frame is committed as a durable DSH attachment and sent as an image
 * block through `ctx.llm.stream`. The model is chosen from configuration first,
 * then by scanning advertised routes for one that declares image input; with no
 * such route the caller stores the frame and reports the limitation instead of
 * pretending a textual guess is the picture.
 */
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

const SYSTEM = [
  '你把视频画面转换成给学习者复习用的笔记。',
  '只输出 Markdown，不要自我介绍、不要用“这张图片”一类元话语。',
  '只写「画面要点」小节：不要输出画面文字、不要解释术语、不要写总结或建议。',
  '看不清的内容不要编造，宁可少写。',
].join('')

const STRUCTURE = [
  '## 画面要点',
  '- 3–6 条要点，每条一句话，直白描述这一帧画面里真正重要的内容',
].join('\n')

/** Choose the configured model, else the first advertised route that accepts images. */
export async function pickVisionModel(ctx, config = {}) {
  const llm = ctx.get('llm')
  if (llm === undefined) return null

  const configured = config.vision ?? {}
  if (configured.provider && configured.model) {
    return { provider: configured.provider, model: configured.model, source: 'config' }
  }

  let providers = []
  try { providers = llm.listProviders() ?? [] } catch { providers = [] }
  for (const provider of providers) {
    const id = typeof provider === 'string' ? provider : provider?.id
    if (!id) continue
    let models = []
    try { models = await llm.listModels(id) } catch { models = [] }
    for (const model of models) {
      const modalities = model?.inputModalities ?? []
      if (modalities.includes('image')) return { provider: id, model: model.id, source: 'auto' }
    }
  }
  return null
}

/**
 * Describe one frame.
 * @returns {Promise<{ok: true, text: string, model: object} | {ok: false, reason: string, detail?: string}>}
 */
export async function describeFrame(ctx, { file, provider, model, meta = {}, transcript = '' }) {
  const llm = ctx.get('llm')
  const attachments = ctx.get('attachments')
  if (llm === undefined) return { ok: false, reason: 'NO_LLM' }
  if (attachments === undefined) return { ok: false, reason: 'NO_ATTACHMENTS' }

  const bytes = await readFile(file)
  // Frames are stored losslessly as PNG by default; keep the declared media type
  // in sync or the attachment is rejected.
  const mediaType = /\.png$/i.test(file) ? 'image/png' : 'image/jpeg'
  let ref
  try {
    ref = await attachments.saveImage({ data: bytes, mediaType, name: basename(file) })
  } catch (error) {
    return { ok: false, reason: 'ATTACHMENT_FAILED', detail: String(error?.message ?? error) }
  }

  const facts = [
    meta.title ? `视频标题：${meta.title}` : '',
    meta.owner ? `UP 主：${meta.owner}` : '',
    Number.isFinite(meta.t) ? `画面时间点：约 ${formatClock(meta.t)}` : '',
  ].filter(Boolean).join('\n')

  const buildPrompt = (withTranscript) => [
    facts,
    withTranscript && transcript ? `\n这一分钟左右的字幕（供参照，可能不准）：\n${transcript}` : '',
    `\n请按下面的结构写笔记：\n${STRUCTURE}`,
  ].filter(Boolean).join('\n')

  /** One streamed attempt; returns the text (possibly empty) and the terminal reason. */
  const attempt = async (prompt) => {
    let text = ''
    let finishReason = ''
    try {
      const stream = llm.stream({
        provider,
        model,
        system: SYSTEM,
        maxTokens: 2000,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', attachment: ref },
            { type: 'text', text: prompt },
          ],
        }],
      })
      for await (const chunk of stream) {
        if (chunk?.type === 'text-delta') text += chunk.text
        else if (chunk?.type === 'finish') finishReason = String(chunk.reason ?? '')
      }
    } catch (error) {
      return { text: '', finishReason: 'ERROR: ' + String(error?.message ?? error) }
    }
    return { text: text.trim(), finishReason }
  }

  let result = await attempt(buildPrompt(true))
  // A long transcript can consume the budget before any prose is emitted; retry
  // once with just the picture rather than returning an empty note.
  if (result.text === '' && transcript) result = await attempt(buildPrompt(false))

  if (result.text === '') return { ok: false, reason: 'EMPTY_ANSWER', detail: result.finishReason }
  return { ok: true, text: result.text, model: { provider, model } }
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`
}
