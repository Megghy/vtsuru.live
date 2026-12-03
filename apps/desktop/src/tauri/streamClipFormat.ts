interface ClipSegment {
  name: string
  duration: number
}

export function selectClipSegments(playlist: string, seconds: number): ClipSegment[] {
  const segments: ClipSegment[] = []
  let duration = 0
  for (const line of playlist.split(/\r?\n/)) {
    if (line.startsWith('#EXTINF:')) {
      duration = Number.parseFloat(line.slice(8))
    } else if (line && !line.startsWith('#')) {
      if (/^segment_\d+\.ts$/.test(line) && Number.isFinite(duration) && duration > 0) {
        segments.push({ name: line, duration })
      }
      duration = 0
    }
  }

  let total = 0
  let first = segments.length
  while (first > 0 && total < seconds) {
    total += segments[--first]!.duration
  }
  return segments.slice(first)
}

export function clipBufferArgs(
  source: string,
  segmentPattern: string,
  playlist: string,
  segmentSeconds: number,
  bufferSeconds: number,
): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-rw_timeout',
    '15000000',
    '-reconnect',
    '1',
    '-reconnect_streamed',
    '1',
    '-reconnect_delay_max',
    '5',
    '-user_agent',
    'Mozilla/5.0',
    '-headers',
    'Referer: https://live.bilibili.com/\r\nOrigin: https://live.bilibili.com\r\n',
    '-i',
    source,
    '-map',
    '0:v:0?',
    '-map',
    '0:a:0?',
    '-c',
    'copy',
    '-f',
    'hls',
    '-hls_time',
    String(segmentSeconds),
    '-hls_list_size',
    String(Math.ceil(bufferSeconds / segmentSeconds) + 1),
    '-hls_delete_threshold',
    '3',
    '-hls_flags',
    'delete_segments+temp_file',
    '-hls_segment_filename',
    segmentPattern,
    playlist,
  ]
}

export function clipExportArgs(manifest: string, path: string): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-n',
    '-f',
    'concat',
    '-safe',
    '1',
    '-i',
    manifest,
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    path,
  ]
}

export function clipConcatManifest(segments: readonly ClipSegment[]): string {
  return `ffconcat version 1.0\n${segments.map(({ name, duration }) => `file '${name}'\nduration ${duration.toFixed(6)}\n`).join('')}`
}
