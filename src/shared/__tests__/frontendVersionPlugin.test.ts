import { describe, expect, it, vi } from 'vitest'

import { frontendVersionPlugin, resolveFrontendBuildVersion } from '../../../scripts/frontendVersionPlugin'

describe('frontendVersionPlugin', () => {
  it('resolves BUILD_VERSION and BUILD_TIME from env when valid', () => {
    const info = resolveFrontendBuildVersion(
      {
        BUILD_VERSION: '20261213_221000-a1b2c3d',
        BUILD_TIME: '2026-12-13T14:10:00Z',
      },
      new Date('2026-01-01T00:00:00Z'),
    )

    expect(info).toEqual({
      version: '20261213_221000-a1b2c3d',
      builtAt: '2026-12-13T14:10:00.000Z',
    })
  })

  it('rejects BUILD_TIME without explicit timezone and falls back to UTC timestamp', () => {
    const info = resolveFrontendBuildVersion(
      { BUILD_VERSION: '  ', BUILD_TIME: '2026-12-13T14:10:00' },
      new Date('2026-12-13T14:10:05.000Z'),
    )

    expect(info).toEqual({
      version: '20261213_141005',
      builtAt: '2026-12-13T14:10:05.000Z',
    })
  })

  it('injects version meta tags into index.html and emits version.json', () => {
    const info = {
      version: '20261213_221000-a1b2c3d',
      builtAt: '2026-12-13T14:10:00Z',
    }
    const plugin = frontendVersionPlugin(info)

    const transformHook = plugin.transformIndexHtml
    expect(typeof transformHook).toBe('function')
    const tags = (transformHook as () => unknown[])()
    expect(tags).toEqual([
      {
        tag: 'meta',
        attrs: { name: 'vtsuru-version', content: info.version },
        injectTo: 'head',
      },
      {
        tag: 'meta',
        attrs: { name: 'vtsuru-built-at', content: info.builtAt },
        injectTo: 'head',
      },
    ])

    const emitFile = vi.fn()
    const generateBundle = plugin.generateBundle
    expect(typeof generateBundle).toBe('function')
    ;(generateBundle as unknown as (this: { emitFile: typeof emitFile }) => void).call({ emitFile })

    expect(emitFile).toHaveBeenCalledWith({
      type: 'asset',
      fileName: 'version.json',
      source: `${JSON.stringify(info, null, 2)}\n`,
    })
  })
})
