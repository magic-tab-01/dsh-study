/**
 * dsh-study — persistence.
 *
 * Everything lives under $DSH_HOME/storages/study:
 *   videos.json          one array of video records
 *   notes/<key>.json     notes for one video (key = bvid) or one document (key = hash)
 *   frames/<key>/<t>.jpg captured frames served back to the panel
 *
 * Writes are serialized per file so concurrent requests cannot interleave.
 */
import { mkdir, readFile, writeFile, rename, chmod, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'

export function dataRoot() {
  const base = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  return join(base, 'storages', 'study')
}

function chainFor() {
  const chains = new Map()
  return (key, task) => {
    const prev = chains.get(key) ?? Promise.resolve()
    const next = prev.then(task, task)
    chains.set(key, next.catch(() => {}))
    return next
  }
}

export function createStore() {
  const root = dataRoot()
  const chain = chainFor()

  const videosFile = join(root, 'videos.json')
  const notesDir = join(root, 'notes')
  const framesRoot = join(root, 'frames')

  async function readJson(file, fallback) {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch (error) {
      if (error?.code === 'ENOENT') return fallback
      // A corrupt file must not take the panel down; keep a copy and start clean.
      try { await rename(file, `${file}.corrupt-${Date.now()}`) } catch {}
      return fallback
    }
  }

  async function writeJson(file, value) {
    await mkdir(join(file, '..'), { recursive: true })
    const tmp = `${file}.tmp-${process.pid}`
    await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
    await rename(tmp, file)
  }

  async function videos() {
    const data = await readJson(videosFile, { version: 1, videos: [] })
    return Array.isArray(data?.videos) ? data : { version: 1, videos: [] }
  }

  return {
    root,

    async listVideos() {
      return (await videos()).videos
    },

    async upsertVideo(record) {
      return chain(videosFile, async () => {
        const data = await videos()
        const index = data.videos.findIndex(v => v.bvid === record.bvid)
        if (index >= 0) data.videos[index] = { ...data.videos[index], ...record, updatedAt: new Date().toISOString() }
        else data.videos.unshift({ ...record, addedAt: new Date().toISOString() })
        await writeJson(videosFile, data)
        return index >= 0 ? data.videos[index] : data.videos[0]
      })
    },

    async removeVideo(bvid) {
      return chain(videosFile, async () => {
        const data = await videos()
        data.videos = data.videos.filter(v => v.bvid !== bvid)
        await writeJson(videosFile, data)
        return true
      })
    },

    async touchVideo(bvid, patch = {}) {
      return chain(videosFile, async () => {
        const data = await videos()
        const record = data.videos.find(v => v.bvid === bvid)
        if (record === undefined) return undefined
        Object.assign(record, patch, { lastAt: new Date().toISOString() })
        await writeJson(videosFile, data)
        return record
      })
    },

    async notes(key) {
      const data = await readJson(join(notesDir, `${key}.json`), { version: 1, key, notes: [] })
      return Array.isArray(data?.notes) ? data : { version: 1, key, notes: [] }
    },

    async saveNotes(key, notes) {
      return chain(join(notesDir, `${key}.json`), async () => {
        await writeJson(join(notesDir, `${key}.json`), { version: 1, key, notes })
        return notes
      })
    },

    /** Notes for every known key, used by the panel's initial load. */
    async allNotes(keys) {
      const out = {}
      for (const key of keys) out[key] = (await this.notes(key)).notes
      return out
    },

    async frameDir(key) {
      const dir = join(framesRoot, key)
      await mkdir(dir, { recursive: true })
      return dir
    },

    async prefs() {
      return readJson(join(root, 'prefs.json'), { version: 1 })
    },

    /** Stored Bilibili login: `{ sessdata, uname, checkedAt }` or `{}`. */
    async credential() {
      return readJson(join(root, 'credential.json'), { version: 1 })
    },

    async saveCredential(value) {
      return chain('credential', async () => {
        const next = { version: 1, ...value }
        await writeJson(join(root, 'credential.json'), next)
        try { await chmod(join(root, 'credential.json'), 0o600) } catch {}
        return next
      })
    },

    async clearCredential() {
      return chain('credential', async () => {
        try { await unlink(join(root, 'credential.json')) } catch {}
        return { version: 1 }
      })
    },

    async savePrefs(patch) {
      return chain('prefs', async () => {
        const current = await this.prefs()
        const next = { ...current, ...patch, version: 1 }
        await writeJson(join(root, 'prefs.json'), next)
        return next
      })
    },

    framesRoot() {
      return framesRoot
    },

    framePath(key, t, ext = 'png') {
      const suffix = String(ext).replace(/^\./, '').toLowerCase()
      return join(framesRoot, key, `${Math.max(0, Math.floor(t))}.${suffix === 'jpg' ? 'jpg' : 'png'}`)
    },
  }
}
