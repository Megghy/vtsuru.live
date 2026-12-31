export const setTimeout = (...args: Parameters<typeof globalThis.setTimeout>) =>
  globalThis.setTimeout(...args)

export const clearTimeout = (...args: Parameters<typeof globalThis.clearTimeout>) =>
  globalThis.clearTimeout(...args)

export const setInterval = (...args: Parameters<typeof globalThis.setInterval>) =>
  globalThis.setInterval(...args)

export const clearInterval = (...args: Parameters<typeof globalThis.clearInterval>) =>
  globalThis.clearInterval(...args)
