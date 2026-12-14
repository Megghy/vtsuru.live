const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [role="checkbox"], [role="button"], [role="menuitem"], [data-row-click-ignore]'

export function shouldOpenRowOnClick(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  const selection = window.getSelection?.()?.toString().trim()
  if (selection) return false
  const target = event.target
  if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) return false
  return true
}
