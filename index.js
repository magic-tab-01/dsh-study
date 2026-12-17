/**
 * dsh-study — Host half.
 *
 * Owns two HTTP surfaces the panel uses: `/study/api` for everything JSON-ish
 * (Bilibili metadata and streams, frame extraction, the vision pass, notes, the
 * document browser) and `/study/pdfjs` for the vendored pdf.js browser build.
 * Writing state on the Host (instead of the browser) keeps it readable by other
 * tools and lets the agent work with the same files.
 */
import { createStore } from './lib/store.mjs'
import { registerStudyRoutes } from './lib/routes.mjs'
import { registerStudyTools } from './lib/tools.mjs'
import { registerPdfjsAssets } from './lib/pdfjs.mjs'

export const inject = ['webServer', 'tools']

export function apply(ctx, config) {
  const store = createStore()
  const settings = config ?? {}
  ctx.effect(() => registerStudyRoutes(ctx, store, settings), 'dsh-study: /study/api route')
  ctx.effect(() => registerPdfjsAssets(ctx), 'dsh-study: /study/pdfjs assets')
  ctx.effect(() => registerStudyTools(ctx, store, settings), 'dsh-study: agent tools')
}
