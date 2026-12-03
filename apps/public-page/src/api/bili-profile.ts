import type { BiliUserApiResponse } from '@vtsuru/api/generated'

import type { BiliProfile } from './types'

function record(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) return { ...value }
  return undefined
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined
}

function official(value: unknown): BiliProfile['official'] {
  const info = record(value)
  return info && { title: text(info.title), desc: text(info.desc) }
}

export function readBiliProfile(payload: BiliUserApiResponse | null): BiliProfile | null {
  if (payload?.code !== 0) return null
  const card = record(payload.data?.card)
  if (!card) return null

  const pendant = record(card.pendant)
  const nameplate = record(card.nameplate)
  const levelInfo = record(card.level_info)
  const vip = record(record(card.vip)?.label)
  return {
    name: text(card.name),
    face: text(card.face),
    sign: text(card.sign),
    top_photo: text(card.top_photo),
    top_photo_v2: text(card.top_photo_v2),
    fans: count(card.fans),
    follower: count(card.follower),
    follower_count: count(card.follower_count),
    attention: count(card.attention),
    friend: count(card.friend),
    archive_count: count(card.archive_count),
    video: count(card.video),
    likes: count(card.likes),
    like_num: count(card.like_num),
    level: count(card.level),
    pendant: pendant && {
      image: text(pendant.image),
      image_enhance: text(pendant.image_enhance),
      image_enhance_frame: text(pendant.image_enhance_frame),
    },
    nameplate: nameplate && { image: text(nameplate.image), name: text(nameplate.name) },
    level_info: levelInfo && { current_level: count(levelInfo.current_level) },
    official: official(card.official),
    Official: official(card.Official),
    official_verify: official(card.official_verify),
    vip: vip && { label: { text: text(vip.text) } },
  }
}
