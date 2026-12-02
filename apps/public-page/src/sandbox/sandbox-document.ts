import { CUSTOM_TSX_LIMITS } from '@vtsuru/scene-core/user-page'

export interface SandboxThemePayload {
  isDark: boolean
  primaryColor: string
  accentColor: string
  bgColor: string
  fgColor: string
  cardBg: string
  borderColor: string
  mutedColor: string
  radius: string
  fontFamily: string
}

export interface BuildSandboxDocumentOptions {
  channelId: string
  compiledFactoryJs: string
  safeCss: string
  theme: SandboxThemePayload
  assets: Record<string, string>
}

function generateNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function escapeScriptText(value: string): string {
  return value.replaceAll('</script', '<\\/script')
}

function buildAssetCssVars(assets: Record<string, string>): string {
  const lines: string[] = []
  for (const [key, url] of Object.entries(assets)) {
    if (!CUSTOM_TSX_LIMITS.assetKeyRegex.test(key) || !url) continue
    const safeUrl = url.replaceAll('"', '\\"')
    lines.push(`--vtsuru-asset-${key}: url("${safeUrl}");`)
  }
  return lines.join('\n')
}

const MINI_RUNTIME_JS = String.raw`
(() => {
  const Fragment = Symbol('Fragment');
  let rootContainer = null;
  let rootComponent = null;
  let hookStates = [];
  let hookEffects = [];
  let hookIndex = 0;
  let renderScheduled = false;
  let pendingCleanups = [];

  function createElement(type, props, ...children) {
    const flat = [];
    const pushChild = (c) => {
      if (Array.isArray(c)) {
        for (const item of c) pushChild(item);
      } else if (c !== null && c !== undefined && c !== false && c !== true) {
        flat.push(c);
      }
    };
    pushChild(children);
    return { type, props: props || {}, children: flat };
  }

  function scheduleRender() {
    if (renderScheduled) return;
    renderScheduled = true;
    queueMicrotask(() => {
      renderScheduled = false;
      renderNow();
    });
  }

  function useState(initial) {
    const idx = hookIndex++;
    if (!(idx in hookStates)) {
      hookStates[idx] = typeof initial === 'function' ? initial() : initial;
    }
    const setState = (next) => {
      const prev = hookStates[idx];
      const value = typeof next === 'function' ? next(prev) : next;
      if (!Object.is(prev, value)) {
        hookStates[idx] = value;
        scheduleRender();
      }
    };
    return [hookStates[idx], setState];
  }

  function useReducer(reducer, initialArg, init) {
    const idx = hookIndex++;
    if (!(idx in hookStates)) {
      hookStates[idx] = typeof init === 'function' ? init(initialArg) : initialArg;
    }
    const dispatch = (action) => {
      const next = reducer(hookStates[idx], action);
      if (!Object.is(hookStates[idx], next)) {
        hookStates[idx] = next;
        scheduleRender();
      }
    };
    return [hookStates[idx], dispatch];
  }

  function useRef(initial) {
    const idx = hookIndex++;
    if (!(idx in hookStates)) {
      hookStates[idx] = { current: initial };
    }
    return hookStates[idx];
  }

  function depsChanged(prev, next) {
    if (!prev || !next || prev.length !== next.length) return true;
    for (let i = 0; i < prev.length; i += 1) {
      if (!Object.is(prev[i], next[i])) return true;
    }
    return false;
  }

  function useMemo(factory, deps) {
    const idx = hookIndex++;
    const prev = hookStates[idx];
    if (!prev || depsChanged(prev.deps, deps)) {
      const value = factory();
      hookStates[idx] = { value, deps };
      return value;
    }
    return prev.value;
  }

  function useCallback(fn, deps) {
    return useMemo(() => fn, deps);
  }

  function useEffect(effect, deps) {
    const idx = hookIndex++;
    const prev = hookStates[idx];
    if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
      hookStates[idx] = { deps, cleanup: prev ? prev.cleanup : undefined };
      hookEffects.push({ idx, effect });
    }
  }

  function createContext(defaultValue) {
    const ctx = { _value: defaultValue };
    ctx.Provider = ({ value, children }) => {
      ctx._value = value;
      return createElement(Fragment, null, children);
    };
    return ctx;
  }

  function useContext(ctx) {
    return ctx._value;
  }

  function applyProp(el, key, value) {
    if (key === 'key' || key === 'children') return;
    if (key === 'ref' && value) {
      if (typeof value === 'function') value(el);
      else if (typeof value === 'object') value.current = el;
      return;
    }
    if (key === 'className' || key === 'class') {
      el.setAttribute('class', value ? String(value) : '');
      return;
    }
    if (key === 'style' && value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (v !== null && v !== undefined) {
          if (k.startsWith('--')) el.style.setProperty(k, String(v));
          else el.style[k] = typeof v === 'number' && !/^(opacity|zIndex|fontWeight|lineHeight|flex|order|gridColumn|gridRow)$/i.test(k) ? v + 'px' : String(v);
        }
      }
      return;
    }
    if (key.startsWith('on') && typeof value === 'function') {
      const evtName = key.slice(2).toLowerCase();
      el.addEventListener(evtName, value);
      return;
    }
    if (key === 'value' || key === 'checked' || key === 'disabled' || key === 'selected') {
      el[key] = value;
      return;
    }
    if (key === 'dangerouslySetInnerHTML') return;
    if (value === true) el.setAttribute(key, '');
    else if (value !== false && value !== null && value !== undefined) {
      if (key === 'href' || key === 'src') {
        const str = String(value).trim();
        if (/^javascript:/i.test(str)) return;
      }
      el.setAttribute(key, String(value));
    }
  }

  function toDom(node) {
    if (node === null || node === undefined || node === false || node === true) {
      return document.createTextNode('');
    }
    if (typeof node === 'string' || typeof node === 'number') {
      return document.createTextNode(String(node));
    }
    if (Array.isArray(node)) {
      const frag = document.createDocumentFragment();
      for (const item of node) frag.appendChild(toDom(item));
      return frag;
    }
    if (node.type === Fragment) {
      const frag = document.createDocumentFragment();
      for (const child of node.children) frag.appendChild(toDom(child));
      return frag;
    }
    if (typeof node.type === 'function') {
      const rendered = node.type({ ...node.props, children: node.children });
      return toDom(rendered);
    }
    const isSvg = node.type === 'svg' || node.type === 'path' || node.type === 'circle' || node.type === 'rect' || node.type === 'line' || node.type === 'polyline';
    const el = isSvg ? document.createElementNS('http://www.w3.org/2000/svg', node.type) : document.createElement(node.type);
    for (const [k, v] of Object.entries(node.props || {})) {
      applyProp(el, k, v);
    }
    for (const child of node.children) {
      el.appendChild(toDom(child));
    }
    return el;
  }

  function renderNow() {
    if (!rootContainer || !rootComponent) return;
    hookIndex = 0;
    hookEffects = [];
    try {
      const tree = rootComponent({});
      const dom = toDom(tree);
      rootContainer.replaceChildren(dom);
      const effectsToRun = hookEffects.slice();
      for (const item of effectsToRun) {
        const entry = hookStates[item.idx];
        if (entry && typeof entry.cleanup === 'function') {
          try { entry.cleanup(); } catch {}
        }
        const cleanup = item.effect();
        if (entry) entry.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      window.__vtsuruReportError && window.__vtsuruReportError(msg);
      rootContainer.textContent = '组件渲染异常：' + msg;
    }
  }

  function dayjs(input) {
    const d = input === undefined ? new Date() : input instanceof Date ? new Date(input.getTime()) : new Date(input);
    const pad = (n) => String(n).padStart(2, '0');
    return {
      valueOf: () => d.getTime(),
      unix: () => Math.floor(d.getTime() / 1000),
      toDate: () => new Date(d.getTime()),
      format(tpl = 'YYYY-MM-DD HH:mm:ss') {
        return tpl
          .replaceAll('YYYY', String(d.getFullYear()))
          .replaceAll('MM', pad(d.getMonth() + 1))
          .replaceAll('DD', pad(d.getDate()))
          .replaceAll('HH', pad(d.getHours()))
          .replaceAll('mm', pad(d.getMinutes()))
          .replaceAll('ss', pad(d.getSeconds()));
      },
    };
  }

  window.__vtsuruReact = Object.freeze({
    Fragment,
    createElement,
    useState,
    useReducer,
    useEffect,
    useMemo,
    useCallback,
    useRef,
    createContext,
    useContext,
  });
  window.__vtsuruDayjs = dayjs;
  window.__vtsuruMount = (comp, container) => {
    for (const fn of pendingCleanups) { try { fn(); } catch {} }
    pendingCleanups = [];
    hookStates = [];
    rootComponent = comp;
    rootContainer = container;
    renderNow();
  };
})();
`

function createSandboxBridgeScript(channelId: string, assets: Record<string, string>): string {
  const safeAssets = JSON.stringify(assets).replaceAll('<', '\\u003c')
  return `(() => {
  const channel = ${JSON.stringify(channelId)};
  const assets = Object.freeze(${safeAssets});
  const pending = new Map();
  const listeners = new Set();
  let seq = 0;

  window.__vtsuruReportError = (msg) => {
    parent.postMessage({ __vtsuruBridge: true, channelId: channel, direction: 'error', error: String(msg || '') }, '*');
  };

  window.addEventListener('error', (event) => {
    window.__vtsuruReportError(event.message || 'Sandbox runtime error');
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    window.__vtsuruReportError(reason instanceof Error ? reason.message : String(reason || 'Unhandled rejection'));
  });

  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const msg = event.data;
    if (!msg || msg.__vtsuruBridge !== true || msg.channelId !== channel) return;
    if (msg.direction === 'event' && msg.event === 'theme-change') {
      const theme = msg.payload;
      const style = document.documentElement.style;
      style.setProperty('--foreground', theme.fgColor);
      style.setProperty('--muted-foreground', theme.mutedColor);
      style.setProperty('--background', theme.bgColor);
      style.setProperty('--card', theme.cardBg);
      style.setProperty('--popover', theme.cardBg);
      style.setProperty('--border', theme.borderColor);
      style.setProperty('--primary', theme.primaryColor);
      style.setProperty('--primary-readable', theme.accentColor);
      style.colorScheme = theme.isDark ? 'dark' : 'light';
      for (const fn of listeners) {
        try { fn(theme); } catch (err) { console.error(err); }
      }
      return;
    }
    if (msg.direction !== 'to-sandbox') return;
    const entry = pending.get(msg.requestId);
    if (!entry) return;
    pending.delete(msg.requestId);
    clearTimeout(entry.timer);
    if (msg.ok) entry.resolve(msg.data);
    else entry.reject(new Error(msg.error || 'Bridge request failed'));
  });

  const call = (method, params) => new Promise((resolve, reject) => {
    const requestId = ++seq;
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error('Bridge request timed out'));
    }, 15000);
    pending.set(requestId, { resolve, reject, timer });
    parent.postMessage({ __vtsuruBridge: true, channelId: channel, direction: 'to-host', requestId, method, params }, '*');
  });

  const sdk = {};
  for (const method of ['getContext', 'getSongs', 'getSongRequestState', 'getSchedule', 'getCheckInRanking', 'getQuestions', 'getPointGoods', 'getVideoCollects']) {
    sdk[method] = (params) => call(method, params);
  }
  sdk.getAssetUrl = (key) => (Object.hasOwn(assets, key) ? assets[key] : null);
  sdk.requestSong = (value) => call('requestSong', value);
  sdk.openQuestionBox = (value) => call('openQuestionBox', value);
  sdk.navigate = (value) => call('navigate', value);
  sdk.copyText = (value) => call('copyText', value);
  sdk.toast = (message, type = 'info') => call('toast', { message, type });
  sdk.onThemeChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  sdk.reportHeight = (height) => {
    parent.postMessage({ __vtsuruBridge: true, channelId: channel, direction: 'height', height }, '*');
  };
  Object.defineProperty(window, 'vtsuru', { value: Object.freeze(sdk), writable: false, configurable: false });

  const report = () => {
    const root = document.getElementById('sandbox-root');
    const h = Math.max(root ? root.scrollHeight : 0, document.documentElement.scrollHeight);
    if (h > 0) sdk.reportHeight(h);
  };
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(report);
    window.addEventListener('DOMContentLoaded', () => {
      const root = document.getElementById('sandbox-root');
      if (root) ro.observe(root);
      report();
    });
  }
  window.addEventListener('load', report);
})();`
}

export function buildSandboxDocument(options: BuildSandboxDocumentOptions): string {
  const nonce = generateNonce()
  const { theme, safeCss, compiledFactoryJs, channelId, assets } = options
  const assetVars = buildAssetCssVars(assets)

  const csp = [
    "default-src 'none'",
    "connect-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src 'nonce-${nonce}' 'unsafe-inline'`,
    'img-src https: data: blob:',
    'media-src https: data: blob:',
    'font-src https: data:',
  ].join('; ')

  const baseCss = `
:root {
  color-scheme: ${theme.isDark ? 'dark' : 'light'};
  --foreground: ${theme.fgColor};
  --card-foreground: ${theme.fgColor};
  --muted-foreground: ${theme.mutedColor};
  --background: ${theme.bgColor};
  --card: ${theme.cardBg};
  --popover: ${theme.cardBg};
  --border: ${theme.borderColor};
  --primary: ${theme.primaryColor};
  --primary-readable: ${theme.accentColor};
  --radius: ${theme.radius};
  --vtsuru-page-font-family: ${theme.fontFamily};
  ${assetVars}
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--foreground);
  font-family: var(--vtsuru-page-font-family, system-ui, -apple-system, sans-serif);
  font-size: 14px;
  line-height: 1.5;
  overflow-x: hidden;
}
#sandbox-root {
  width: 100%;
  min-width: 0;
}
`

  const bootScript = `
(() => {
  const mountTarget = document.getElementById('sandbox-root');
  if (!mountTarget) return;
  try {
    const factory = ${escapeScriptText(compiledFactoryJs)};
    const Component = factory(window.__vtsuruReact, window.__vtsuruDayjs);
    if (typeof Component !== 'function') {
      mountTarget.textContent = '未找到默认导出的 React 组件（请使用 export default function）';
      return;
    }
    window.__vtsuruMount(Component, mountTarget);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    window.__vtsuruReportError && window.__vtsuruReportError(msg);
    mountTarget.textContent = '沙箱初始化失败：' + msg;
  }
})();
`

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<style nonce="${nonce}">${baseCss}\n${safeCss.replaceAll('</style', '<\\/style')}</style>
</head>
<body>
<div id="sandbox-root"></div>
<script nonce="${nonce}">${escapeScriptText(createSandboxBridgeScript(channelId, assets))}</script>
<script nonce="${nonce}">${escapeScriptText(MINI_RUNTIME_JS)}</script>
<script nonce="${nonce}">${bootScript}</script>
</body>
</html>`
}
