import { describe, expect, it } from 'vitest'

import type { UserPagesSettings } from '@/domains/user-page/types'

import { areSettingsEquivalent } from '../editorHelpers'
import { getUserPagesLocalDraftKey, parseUserPagesLocalDraft } from '../useUserPagesLocalDraftStorage'
import { selectInitialSettings } from '../useUserPageStateLoader'

const published: UserPagesSettings = {
  version: 2,
  home: { mode: 'legacy' },
  pages: {},
}

function localDraft(settings: UserPagesSettings, base: UserPagesSettings = published) {
  return { settings, baseSnapshot: JSON.stringify(base) }
}

describe('user page local draft recovery', () => {
  it('账号 key 相互隔离', () => {
    expect(getUserPagesLocalDraftKey(1)).not.toBe(getUserPagesLocalDraftKey(2))
  })

  it('本地内容与服务端不同时恢复本地内容并保持未保存状态', () => {
    const local: UserPagesSettings = {
      ...published,
      pages: { works: { mode: 'legacy', title: '本地修改' } },
    }
    const selected = selectInitialSettings({ draft: null, published }, localDraft(local))

    expect(selected.settings).toBe(local)
    expect(selected.savedSettings).toBe(published)
    expect(selected.dirty).toBe(true)
  })

  it('本地内容与服务端一致时保持已保存状态', () => {
    const selected = selectInitialSettings(
      { draft: null, published },
      localDraft(structuredClone(published)),
    )

    expect(selected.settings).toBe(published)
    expect(selected.dirty).toBe(false)
    expect(selected.source).toBe('published')
  })

  it('保留只有全局主题的服务端草稿', () => {
    const draft: UserPagesSettings = {
      ...published,
      theme: { fontFamily: 'Huninn' },
    }
    const selected = selectInitialSettings({ draft, published }, null)

    expect(selected.settings).toBe(draft)
    expect(selected.source).toBe('draft')
  })

  it('服务端已变化时忽略基于旧版本的本地内容', () => {
    const currentDraft: UserPagesSettings = {
      ...published,
      home: { mode: 'legacy', title: '服务端当前版本' },
      theme: { fontFamily: 'Huninn' },
    }
    const staleLocal: UserPagesSettings = {
      ...published,
      pages: { works: { mode: 'legacy', title: '旧本地修改' } },
    }
    const selected = selectInitialSettings({ draft: currentDraft, published }, localDraft(staleLocal))

    expect(selected.settings).toBe(currentDraft)
    expect(selected.dirty).toBe(false)
    expect(selected.source).toBe('draft')
    expect(selected.conflict?.settings).toBe(staleLocal)
  })

  it('旧版未知基线的本地内容保留为待处理冲突', () => {
    const staleLocal: UserPagesSettings = {
      ...published,
      pages: { works: { mode: 'legacy', title: '旧版本地修改' } },
    }
    const selected = selectInitialSettings(
      { draft: null, published },
      { settings: staleLocal, baseSnapshot: null },
    )

    expect(selected.settings).toBe(published)
    expect(selected.conflict?.settings).toBe(staleLocal)
  })

  it('服务端没有配置时仅恢复基于空服务端的本地内容', () => {
    const local: UserPagesSettings = {
      ...published,
      pages: { works: { mode: 'legacy', title: '首次本地修改' } },
    }
    const selected = selectInitialSettings(
      { draft: null, published: null },
      { settings: local, baseSnapshot: '' },
    )

    expect(selected.settings).toBe(local)
    expect(selected.dirty).toBe(true)
    expect(selected.conflict).toBeNull()
  })

  it('解析本地草稿时保留合法 savedAt 并兼容缺少 savedAt 的快照', () => {
    const withTimestamp = parseUserPagesLocalDraft(
      JSON.stringify({
        settings: published,
        baseSnapshot: JSON.stringify(published),
        savedAt: 1700000000000,
      }),
    )
    const withoutTimestamp = parseUserPagesLocalDraft(
      JSON.stringify({
        settings: published,
        baseSnapshot: JSON.stringify(published),
        savedAt: 'invalid',
      }),
    )

    expect(withTimestamp?.savedAt).toBe(1700000000000)
    expect(withoutTimestamp?.savedAt).toBeUndefined()
  })

  it('解析本地草稿时保留 baseRevision 并兼容缺少该字段的旧快照', () => {
    const withRevision = parseUserPagesLocalDraft(
      JSON.stringify({
        settings: published,
        baseSnapshot: JSON.stringify(published),
        baseRevision: 'rev-1',
      }),
    )
    const legacy = parseUserPagesLocalDraft(
      JSON.stringify({
        settings: published,
        baseSnapshot: JSON.stringify(published),
      }),
    )

    expect(withRevision?.baseRevision).toBe('rev-1')
    expect(legacy?.baseRevision).toBeUndefined()
  })

  it('仅文件签名地址或 S3 预签名参数刷新时不触发版本冲突', () => {
    const makeBlockSettings = (sig: string, amzSig: string, hash: string): UserPagesSettings => ({
      version: 2,
      background: {
        pageBackgroundImageFile: {
          id: 42,
          name: 'bg.png',
          hash,
          path: `https://files.vtsuru.suki.club/file-object/42?fid=42&sig=${sig}`,
        },
      },
      home: {
        mode: 'block',
        block: {
          version: 1,
          blocks: [
            {
              id: 'b1',
              type: 'richText',
              props: {
                html: `<p><img src="https://files.vtsuru.suki.club/file-object/7?fid=7&amp;sig=${sig}"><img src="https://s3.example.com/bucket/vtsuru/objects/abc?X-Amz-Algorithm=AWS4-HMAC-SHA256&amp;X-Amz-Date=20261229T061300Z&amp;X-Amz-Signature=${amzSig}&amp;imageSlim"></p>`,
                imagesFile: [
                  {
                    id: 7,
                    name: 'pic.png',
                    hash,
                    path: `https://files.vtsuru.suki.club/file-object/7?fid=7&sig=${sig}`,
                  },
                ],
              },
            },
          ],
        },
      },
      pages: {},
    })

    const oldSnapshot = makeBlockSettings('1700000.old', 'oldamzsig', 'local-hash')
    const refreshedServer = makeBlockSettings('1700900.new', 'newamzsig', '')

    // 即使是没有 baseRevision 的旧本地快照，签名刷新后也应视为无冲突并直接采用最新云端配置
    const selected = selectInitialSettings(
      { revision: 'rev-same', draft: refreshedServer, published: refreshedServer },
      localDraft(oldSnapshot, oldSnapshot),
    )

    expect(selected.conflict).toBeNull()
    expect(selected.dirty).toBe(false)
    expect(selected.settings).toBe(refreshedServer)
    expect(areSettingsEquivalent(oldSnapshot, refreshedServer)).toBe(true)
  })

  it('签名刷新时若本地确实有未保存修改，按基线正常恢复且不误报冲突', () => {
    const oldServer: UserPagesSettings = {
      version: 2,
      background: {
        pageBackgroundImageFile: { id: 42, path: 'https://files.vtsuru.suki.club/file-object/42?fid=42&sig=1.old' },
      },
      home: { mode: 'legacy', title: '原标题' },
      pages: {},
    }
    const refreshedServer: UserPagesSettings = {
      version: 2,
      background: {
        pageBackgroundImageFile: { id: 42, path: 'https://files.vtsuru.suki.club/file-object/42?fid=42&sig=2.new' },
      },
      home: { mode: 'legacy', title: '原标题' },
      pages: {},
    }
    const editedLocal: UserPagesSettings = {
      ...oldServer,
      home: { mode: 'legacy', title: '本地新标题' },
    }

    const selected = selectInitialSettings(
      { revision: 'rev-1', draft: refreshedServer, published: refreshedServer },
      { settings: editedLocal, baseSnapshot: JSON.stringify(oldServer), baseRevision: 'rev-1' },
    )

    expect(selected.conflict).toBeNull()
    expect(selected.dirty).toBe(true)
    expect(selected.settings).toBe(editedLocal)
  })

  it('替换了不同文件 ID 时仍能准确识别配置变化与真实冲突', () => {
    const serverWithFileA: UserPagesSettings = {
      version: 2,
      background: {
        pageBackgroundImageFile: { id: 10, path: 'https://files.vtsuru.suki.club/file-object/10?fid=10&sig=1.a' },
      },
      home: { mode: 'legacy' },
      pages: {},
    }
    const serverWithFileB: UserPagesSettings = {
      version: 2,
      background: {
        pageBackgroundImageFile: { id: 11, path: 'https://files.vtsuru.suki.club/file-object/11?fid=11&sig=1.b' },
      },
      home: { mode: 'legacy' },
      pages: {},
    }
    const localWithFileC: UserPagesSettings = {
      version: 2,
      background: {
        pageBackgroundImageFile: { id: 12, path: 'https://files.vtsuru.suki.club/file-object/12?fid=12&sig=1.c' },
      },
      home: { mode: 'legacy' },
      pages: {},
    }

    expect(areSettingsEquivalent(serverWithFileA, serverWithFileB)).toBe(false)
    const selected = selectInitialSettings(
      { revision: 'rev-2', draft: serverWithFileB, published: null },
      { settings: localWithFileC, baseSnapshot: JSON.stringify(serverWithFileA), baseRevision: 'rev-1' },
    )

    expect(selected.conflict?.settings).toBe(localWithFileC)
    expect(selected.settings).toBe(serverWithFileB)
  })

  it('不将第三方同路径 URL 误判为同一文件，且保留 URL fragment 与含括号文件名差异', () => {
    const withHtml = (html: string): UserPagesSettings => ({
      version: 2,
      home: {
        mode: 'block',
        block: { version: 1, blocks: [{ id: 'b1', type: 'richText', props: { html } }] },
      },
      pages: {},
    })

    // 不同第三方域名即使路径都是 /file-object/42 也不能视为等价
    expect(
      areSettingsEquivalent(
        withHtml('<img src="https://a.example/file-object/42">'),
        withHtml('<img src="https://b.example/file-object/42">'),
      ),
    ).toBe(false)

    // 同一站内文件或 S3 文件改变 fragment 时仍能识别差异
    expect(
      areSettingsEquivalent(
        withHtml('<img src="https://files.vtsuru.suki.club/file-object/42?fid=42&sig=1.a#icon-a">'),
        withHtml('<img src="https://files.vtsuru.suki.club/file-object/42?fid=42&sig=2.b#icon-b">'),
      ),
    ).toBe(false)
    expect(
      areSettingsEquivalent(
        withHtml('<img src="https://files.vtsuru.suki.club/file-object/42?fid=42&sig=1.a#icon-a">'),
        withHtml('<img src="https://files.vtsuru.suki.club/file-object/42?fid=42&sig=2.b#icon-a">'),
      ),
    ).toBe(true)

    // 文件名含括号的 S3 预签名 URL 与 CSS url(...) 内的签名刷新均应归一化为等价
    expect(
      areSettingsEquivalent(
        withHtml(
          '<img src="https://s3.example.com/photo(1).png?X-Amz-Signature=old"><div style="background:url(https://files.vtsuru.suki.club/file-object/7?fid=7&sig=1.a)"></div>',
        ),
        withHtml(
          '<img src="https://s3.example.com/photo(1).png?X-Amz-Signature=new"><div style="background:url(https://files.vtsuru.suki.club/file-object/7?fid=7&sig=2.b)"></div>',
        ),
      ),
    ).toBe(true)
  })

  it('baseRevision 变化但当前基线内容等价时允许恢复本地修改；云端为空且 revision 变化时保留冲突', () => {
    const editedLocal: UserPagesSettings = {
      ...published,
      home: { mode: 'legacy', title: '本地修改' },
    }

    // 例如另一窗口仅执行了发布动作导致 revision 变化，但草稿基线内容一致
    const recovered = selectInitialSettings(
      { revision: 'rev-2', draft: published, published },
      { settings: editedLocal, baseSnapshot: JSON.stringify(published), baseRevision: 'rev-1' },
    )
    expect(recovered.conflict).toBeNull()
    expect(recovered.dirty).toBe(true)
    expect(recovered.settings).toBe(editedLocal)

    // 云端为空且 revision 已变化时不静默覆盖，保留冲突提示
    const emptyServerConflict = selectInitialSettings(
      { revision: 'rev-new', draft: null, published: null },
      { settings: editedLocal, baseSnapshot: '', baseRevision: 'rev-old' },
    )
    expect(emptyServerConflict.conflict?.settings).toBe(editedLocal)
    expect(emptyServerConflict.dirty).toBe(false)
  })

  it('不同分支的本地草稿不会跨分支误恢复', () => {
    const editedLocal: UserPagesSettings = {
      ...published,
      home: { mode: 'legacy', title: 'agent 分支的本地修改' },
    }
    const selected = selectInitialSettings(
      { revision: 'commit-1', draft: published, published, refName: 'draft' },
      {
        settings: editedLocal,
        baseSnapshot: JSON.stringify(published),
        baseRevision: 'commit-1',
        refName: 'agent/cyberpunk',
      },
    )
    expect(selected.settings).toBe(published)
    expect(selected.dirty).toBe(false)
    expect(selected.conflict).toBeNull()
  })
})
