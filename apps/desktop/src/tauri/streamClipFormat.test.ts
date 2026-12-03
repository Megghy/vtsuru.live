import { expect, it } from 'vitest'

import { clipConcatManifest, selectClipSegments } from './streamClipFormat'

it('uses the latest complete HLS segments in chronological order with their real durations', () => {
  const playlist = [
    '#EXTM3U',
    '#EXT-X-MEDIA-SEQUENCE:8',
    '#EXTINF:6.0,',
    'segment_00000008.ts',
    '#EXTINF:3.2,',
    'segment_00000009.ts',
    '#EXTINF:4.9,',
    'segment_00000010.ts',
    '#EXTINF:10.0,',
    '',
  ].join('\r\n')
  const segments = selectClipSegments(playlist, 7)
  expect(segments).toEqual([
    { name: 'segment_00000009.ts', duration: 3.2 },
    { name: 'segment_00000010.ts', duration: 4.9 },
  ])
  expect(clipConcatManifest(segments)).toBe(
    "ffconcat version 1.0\nfile 'segment_00000009.ts'\nduration 3.200000\nfile 'segment_00000010.ts'\nduration 4.900000\n",
  )
})

it('excludes non-segment paths and lines without a valid duration', () => {
  expect(
    selectClipSegments(
      '#EXTINF:3,\n../another.ts\nsegment_00000003.ts\n#EXTINF:0,\nsegment_00000004.ts',
      10,
    ),
  ).toEqual([])
})
