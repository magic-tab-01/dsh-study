/**
 * dsh-study — translate a selection, dictionary-style for a single word.
 *
 * The text route of the configured model is reused; results are cached in memory
 * per (kind, text) so re-selecting the same word is instant.
 */
import { createHash } from 'node:crypto'

const CACHE_LIMIT = 200
const MAX_INPUT = 4000
const cache = new Map()

/** A lone token (not a phrase) gets the dictionary treatment. */
export function isSingleWord(text) {
  const value = String(text ?? '').trim()
  if (value === '' || value.length > 40) return false
  if (/\s/.test(value)) return false
  // Letters only, optionally hyphenated or possessive; single CJK words count too.
  return /^[\p{L}][\p{L}\p{M}'’\-]*$/u.test(value)
}

/** Prefer the configured route, else the first text-capable model advertised. */
export async function pickTextModel(ctx, config = {}) {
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
      if (modalities.includes('text')) return { provider: id, model: model.id, source: 'auto' }
    }
  }
  return null
}

const WORD_PROMPT = (word, context) => `你是英汉词典。用户选中了一个单词：\`${word}\`${context ? `\n它所在的句子（供判断词义，不要翻译这句）：${context}` : ''}

只输出下面的 Markdown，不要额外说明：

## ${word}
**读音**：如果这个词有常见音标就给出，没有就省略这一行
**释义**：词性 + 中文释义，1–3 条，用 \`- \` 列表
**例句**：
- 英文例句（用这个词的常见搭配）
  - 中文翻译
- 再来一条不同用法的例句
  - 中文翻译

如果这个词有多义，按常用程度排序，只保留最常用的 2 个义项。`

const TEXT_PROMPT = (text) => `把下面的内容翻译成简体中文。要求：
- 只输出译文，不要解释、不要加引号
- 保留专有名词、代码、公式和数字原样
- 学术文本保持准确，不要意译过度
- 如果原文已是中文，就改写成更通顺的表述

原文：
"""
${text}
"""`

function cacheKey(kind, text) {
  return `${kind}:${createHash('sha1').update(text).digest('hex').slice(0, 16)}`
}

async function streamText(llm, { provider, model, prompt, maxTokens }) {
  let text = ''
  let finishReason = ''
  const stream = llm.stream({
    provider,
    model,
    maxTokens,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
  })
  for await (const chunk of stream) {
    if (chunk?.type === 'text-delta') text += chunk.text
    else if (chunk?.type === 'finish') finishReason = String(chunk.reason ?? '')
  }
  return { text: text.trim(), finishReason }
}

/**
 * Translate or define `text`.
 * @returns {Promise<{ok: true, kind: 'word'|'text', output: string, model: object} | {ok: false, reason: string, detail?: string}>}
 */
export async function translateSelection(ctx, config, { text, context = '' }) {
  const value = String(text ?? '').trim().slice(0, MAX_INPUT)
  if (value === '') return { ok: false, reason: 'EMPTY' }

  const llm = ctx.get('llm')
  if (llm === undefined) return { ok: false, reason: 'NO_LLM' }
  const model = await pickTextModel(ctx, config)
  if (model === null) return { ok: false, reason: 'NO_TEXT_MODEL' }

  const kind = isSingleWord(value) ? 'word' : 'text'
  const key = cacheKey(kind, value)
  const hit = cache.get(key)
  if (hit !== undefined) return { ...hit, cached: true }

  const prompt = kind === 'word'
    ? WORD_PROMPT(value, String(context ?? '').trim().slice(0, 400))
    : TEXT_PROMPT(value)

  let result
  try {
    result = await streamText(llm, { provider: model.provider, model: model.model, prompt, maxTokens: 1200 })
  } catch (error) {
    return { ok: false, reason: 'LLM_FAILED', detail: String(error?.message ?? error) }
  }
  if (result.text === '') {
    return { ok: false, reason: 'EMPTY_ANSWER', detail: result.finishReason }
  }

  const payload = { ok: true, kind, output: result.text, model }
  cache.set(key, payload)
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value)
  return payload
}
