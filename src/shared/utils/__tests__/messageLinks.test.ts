import { describe, expect, it } from 'vitest'

import { extractMessageLinks, parseMessageLinks } from '../messageLinks'

describe('messageLinks', () => {
  it('提取正文中的裸 BV 号、含参数 B 站视频链接、av 号与 b23 短链', () => {
    const text =
      '推荐看 BV1EW411R77n，还有这个 https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=1m35s，老视频 av170001 和短链 https://b23.tv/abc123！'

    const { segments, links } = parseMessageLinks(text)

    expect(links).toHaveLength(4)
    expect(links[0]).toMatchObject({
      kind: 'bili-video',
      bvid: 'BV1EW411R77n',
      needsResolve: false,
      href: 'https://www.bilibili.com/video/BV1EW411R77n',
    })
    expect(links[1]).toMatchObject({
      kind: 'bili-video',
      bvid: 'BV1xx411c7mD',
      page: 2,
      startTime: 95,
      href: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=95',
    })
    expect(links[2]).toMatchObject({
      kind: 'bili-video',
      aid: 170001,
      needsResolve: true,
    })
    expect(links[3]).toMatchObject({
      kind: 'bili-short',
      label: 'b23.tv/abc123',
      needsResolve: true,
    })

    // 确认尾标点没有被吞进链接，完整还原原始文本
    expect(segments.map((s) => s.text).join('')).toBe(text)
  })

  it('区分 B 站空间、直播间、动态与普通外链，并保留平衡括号', () => {
    const text =
      'UP空间 https://space.bilibili.com/703007996 直播间 https://live.bilibili.com/21452505 动态 https://www.bilibili.com/opus/123456 (https://en.wikipedia.org/wiki/VTuber_(term))'

    const links = extractMessageLinks(text)
    expect(links.map((l) => [l.kind, l.label, l.href])).toEqual([
      ['bili-space', 'B站空间 · UID 703007996', 'https://space.bilibili.com/703007996'],
      ['bili-live', 'B站直播间 · 21452505', 'https://live.bilibili.com/21452505'],
      ['bili-dynamic', 'B站动态', 'https://www.bilibili.com/opus/123456'],
      ['external', 'en.wikipedia.org/wiki/VTuber_(term)', 'https://en.wikipedia.org/wiki/VTuber_(term)'],
    ])
  })

  it('不会误判 AV1 编码名、长字母数字哈希或不安全协议', () => {
    const text = '推流用 AV1 编码，token=abcBV1EW411R77nxyz，不要点 javascript:alert(1)'
    expect(extractMessageLinks(text)).toEqual([])
  })

  it('同条消息重复出现相同 BV 号时正文均高亮但提取条去重，且区分 BV 主体大小写', () => {
    const text = '看 bv1EW411R77n 或者 https://www.bilibili.com/video/BV1EW411R77n 以及不同视频 BV1ew411R77n'
    const { segments, links } = parseMessageLinks(text)
    expect(segments.filter((s) => s.type === 'link')).toHaveLength(3)
    expect(links.map((l) => l.bvid)).toEqual(['BV1EW411R77n', 'BV1ew411R77n'])
  })

  it('保留非 B 站中文路径，同时截断紧贴在 B 站链接后的中文，并识别无协议 b23 短链', () => {
    const text =
      '看这个https://www.bilibili.com/video/BV1EW411R77n太强了 百科 https://zh.wikipedia.org/wiki/虚拟主播 短链 b23.tv/xyz789哈哈'
    const { segments, links } = parseMessageLinks(text)
    expect(links.map((l) => [l.kind, l.href])).toEqual([
      ['bili-video', 'https://www.bilibili.com/video/BV1EW411R77n'],
      ['external', 'https://zh.wikipedia.org/wiki/%E8%99%9A%E6%8B%9F%E4%B8%BB%E6%92%AD'],
      ['bili-short', 'https://b23.tv/xyz789'],
    ])
    expect(segments.map((s) => s.text).join('')).toBe(text)
  })

  it('不把超长后缀视频路径误识别为 B 站视频', () => {
    const links = extractMessageLinks(
      'https://www.bilibili.com/video/BV1EW411R77nExtra https://www.bilibili.com/video/av1234abc',
    )
    expect(links.map((l) => l.kind)).toEqual(['external', 'external'])
  })
})
