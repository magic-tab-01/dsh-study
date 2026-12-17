/**
 * dsh-study — 1080P playback.
 *
 * Bilibili only exposes 1080P as DASH: a video-only track and an audio-only
 * track, both fragmented MP4. A <video> element cannot play two tracks, so the
 * Host remuxes them on the fly with ffmpeg (`-c copy`, no re-encode) into one
 * fragmented MP4 and pipes it to the panel, which feeds it to MSE.
 *
 * Seeking restarts the pipe at the new timestamp; that costs about a second and
 * avoids implementing a full DASH segment scheduler.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const REFERER = 'https://www.bilibili.com/'

/** Choose the most compatible 1080P video track and the best audio track. */
export function pickDashTracks(stream) {
  const videos = [...(stream?.video ?? [])].filter((item) => item.baseUrl || item.base_url)
  const audios = [...(stream?.audio ?? [])].filter((item) => item.baseUrl || item.base_url)
  if (!videos.length) return null

  const codecRank = (codec) => {
    const value = String(codec ?? '')
    if (value.startsWith('avc1')) return 0
    if (value.startsWith('hev1') || value.startsWith('hvc1')) return 1
    if (value.startsWith('av01')) return 2
    return 3
  }
  videos.sort((a, b) => {
    const heightDelta = (b.height ?? 0) - (a.height ?? 0)
    if (heightDelta !== 0) return heightDelta
    const codecDelta = codecRank(a.codecs) - codecRank(b.codecs)
    if (codecDelta !== 0) return codecDelta
    return (b.bandwidth ?? 0) - (a.bandwidth ?? 0)
  })
  audios.sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0))

  const video = videos[0]
  const audio = audios[0]
  // PCDN nodes (mcdn / edge partner hosts) frequently ignore byte-range reads,
  // which ffmpeg needs to seek; prefer the first-party mirrors first.
  const order = (list) => [...list].filter(Boolean).sort((a, b) => rankHost(a) - rankHost(b))
  return {
    video: {
      url: video.baseUrl ?? video.base_url,
      backups: order([...(video.backupUrl ?? video.backup_url ?? [])]),
      codecs: video.codecs ?? 'avc1.640028',
      width: video.width ?? 0,
      height: video.height ?? 0,
      bandwidth: video.bandwidth ?? 0,
    },
    audio: audio
      ? {
          url: audio.baseUrl ?? audio.base_url,
          backups: order([...(audio.backupUrl ?? audio.backup_url ?? [])]),
          codecs: audio.codecs ?? 'mp4a.40.2',
        }
      : null,
  }
}

/** Lower is better: first-party mirrors seek reliably, PCDN nodes may not. */
function rankHost(url) {
  try {
    const host = new URL(url).hostname
    if (host.endsWith('bilivideo.com')) return 0
    if (host.endsWith('bilivideo.cn')) return 1
    if (host.includes('mcdn')) return 3
    return 2
  } catch {
    return 4
  }
}

/**
 * Every (video, audio) URL pair worth trying, best host first.
 * A node that answers 200 to a Range request while ignoring it makes ffmpeg
 * emit the init segment and stop, so the caller walks this list.
 */
export function trackAttempts(tracks) {
  const videos = [...new Set([tracks.video.url, ...(tracks.video.backups ?? [])])]
    .filter(Boolean)
    .sort((a, b) => rankHost(a) - rankHost(b))
  const audios = tracks.audio
    ? [...new Set([tracks.audio.url, ...(tracks.audio.backups ?? [])])]
        .filter(Boolean)
        .sort((a, b) => rankHost(a) - rankHost(b))
    : []
  return videos.map((videoUrl, index) => ({
    videoUrl,
    audioUrl: audios.length === 0 ? null : audios[Math.min(index, audios.length - 1)],
    host: (() => { try { return new URL(videoUrl).hostname } catch { return 'invalid' } })(),
  }))
}

/**
 * ffmpeg arguments that remux both DASH tracks into one fragmented MP4 on
 * stdout. `frag_keyframe+empty_moov` keeps the moov at the front so MSE can
 * start playing before the file ends.
 *
 * Seeking is a two-stage move: both inputs seek coarsely to `t - LOOKBACK`,
 * then one output `-ss` trims the merged timeline. Seeking the two inputs
 * independently desynchronises them — the video lands on a keyframe while the
 * audio lands 5 s later — and the output trim applies to the already merged
 * timeline, so audio and video stay together.
 */
export function remuxArgs({ tracks, t, ffmpeg, insecureTls = true }) {
  const LOOKBACK = 20
  const target = Math.max(0, Math.floor(t))
  const inputSeek = Math.max(0, target - LOOKBACK)
  const outputTrim = target - inputSeek
  const headers = `Referer: ${REFERER}\r\nUser-Agent: ${UA}\r\n`
  // ffmpeg input options apply to the next `-i` only, so every URL input needs
  // its own TLS flag.
  const tls = insecureTls ? ['-tls_verify', '0'] : []
  const input = (url) => [...tls, '-ss', String(inputSeek), '-headers', headers, '-i', url]
  const args = ['-hide_banner', '-loglevel', 'error', ...input(tracks.video.url)]
  if (tracks.audio) {
    args.push(...input(tracks.audio.url))
    args.push('-map', '0:v:0', '-map', '1:a:0')
  } else {
    args.push('-map', '0:v:0')
  }
  if (outputTrim > 0) args.push('-ss', String(outputTrim))
  args.push(
    '-c', 'copy',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
    '-f', 'mp4',
    'pipe:1',
  )
  return args
}

/** Remux arguments for one explicit URL pair from {@link trackAttempts}. */
export function remuxArgsForPair({ tracks, pair, t, insecureTls = true }) {
  const patched = {
    video: { ...tracks.video, url: pair.videoUrl },
    audio: tracks.audio && pair.audioUrl ? { ...tracks.audio, url: pair.audioUrl } : null,
  }
  return remuxArgs({ tracks: patched, t, insecureTls })
}

/** The MSE MIME string for a pair of tracks, or '' when unsupported. */
export function dashMime(tracks) {
  const video = String(tracks.video.codecs ?? '').split('.')[0]
  const audio = String(tracks.audio?.codecs ?? '').split('.')[0]
  if (!video) return ''
  return audio ? `video/mp4; codecs="${tracks.video.codecs},${tracks.audio.codecs}"` : `video/mp4; codecs="${tracks.video.codecs}"`
}
