import { SongPlatform } from '@vtsuru/api/generated'
import { describe, expect, it } from 'vitest'

import { parseSongCsv, SONG_CSV_TEMPLATE } from './songCsv'

describe('song list CSV', () => {
  it('accepts the current export format and quoted fields across lines', async () => {
    const [song] = await parseSongCsv(
      '\uFEFF歌名,翻译名,歌手,语种,标签,熟练度,SC门槛,置顶,备注,试听链接\r\n' +
        '"好,歌",Good,"甲/乙",国语,"流行,经典",拿手,30,是,"第一行\r\n第二行 ""引用""",https://example.com/song',
    )
    expect(song).toMatchObject({
      name: '好,歌',
      translateName: 'Good',
      author: ['甲', '乙'],
      language: ['国语'],
      tags: ['流行', '经典'],
      options: { scMinPrice: 30 },
      isPinned: true,
      description: '第一行\r\n第二行 "引用"',
      url: 'https://example.com/song',
    })
  })

  it('reads legacy source identity, flags, aliases and thresholds', async () => {
    const [song] = await parseSongCsv(
      'ID,名称,来自,sourceId,暂不接歌,置顶,别名,点歌门槛\n42,歌,Bilibili,BV42,是,否,旧名/别名,舰长;SC>=50;粉丝牌>=12',
    )
    expect(song).toMatchObject({
      id: 42,
      name: '歌',
      from: SongPlatform.Bilibili,
      sourceId: 'BV42',
      isDisabled: true,
      isPinned: false,
      aliases: ['旧名', '别名'],
      options: { needJianzhang: true, scMinPrice: 50, fanMedalMinLevel: 12 },
    })
    await expect(parseSongCsv(SONG_CSV_TEMPLATE)).resolves.toHaveLength(1)
  })

  it('reports missing columns and malformed quotes', async () => {
    await expect(parseSongCsv('作者,语言\nA,中文')).rejects.toThrow('CSV 缺少「名称」列')
    await expect(parseSongCsv('名称\n"未闭合')).rejects.toThrow()
  })
})
