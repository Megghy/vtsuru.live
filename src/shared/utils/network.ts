/**
 * 严格匹配 `/obs` 根路径及其子路径，避免误匹配 `/obs-store/` 等非 OBS 路由。
 */
export function isObsRoutePath(pathname: string): boolean {
  return pathname === '/obs' || pathname.startsWith('/obs/')
}

function isPrivateOrLoopbackIpv4(a: number, b: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  return false
}

function parseIpv4MappedIpv6(host: string): [number, number, number, number] | null {
  const dotted = /^(?:0*:)*ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (dotted) {
    return [Number(dotted[1]), Number(dotted[2]), Number(dotted[3]), Number(dotted[4])]
  }
  const hex = /^(?:0*:)*ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host)
  if (hex) {
    const hi = Number.parseInt(hex[1], 16)
    const lo = Number.parseInt(hex[2], 16)
    return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]
  }
  return null
}

/**
 * 判断主机名是否属于本机回环、未指定或私网/链路本地地址。
 * 兼容尾部点（`localhost.`）、完整 `127.0.0.0/8` / `0.0.0.0/8` 段及 IPv4 映射 IPv6（`::ffff:7f00:1`）。
 */
export function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '')
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h === '::1' || h === '::') return true

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)
  if (ipv4) {
    return isPrivateOrLoopbackIpv4(Number(ipv4[1]), Number(ipv4[2]))
  }

  const mapped = parseIpv4MappedIpv6(h)
  if (mapped) {
    return isPrivateOrLoopbackIpv4(mapped[0], mapped[1])
  }

  if (h.includes(':') && /^(?:fc|fd|fe[89ab])/.test(h)) {
    return true
  }

  return false
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}
