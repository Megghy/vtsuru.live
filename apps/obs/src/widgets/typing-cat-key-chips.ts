import * as THREE from 'three'

type Chip = {
  element: HTMLSpanElement
  key: THREE.Mesh
  releaseAt: number
}

export function createTypingCatKeyChips(container: HTMLElement) {
  const active = new Map<string, Chip>()
  const fading = new Set<Chip>()
  const position = new THREE.Vector3()
  const size = new THREE.Vector2()

  function fade(chip: Chip) {
    fading.add(chip)
    const animation = chip.element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 180,
      fill: 'forwards',
    })
    animation.onfinish = () => {
      chip.element.remove()
      fading.delete(chip)
    }
  }

  function release(code: string) {
    const chip = active.get(code)
    if (!chip) return
    active.delete(code)
    fade(chip)
  }

  return {
    show(code: string, label: string, key: THREE.Mesh, hold: boolean) {
      const releaseAt = performance.now() + (hold ? 1400 : 200)
      const current = active.get(code)
      if (current) {
        current.releaseAt = releaseAt
        return
      }
      const element = document.createElement('span')
      element.className =
        'pointer-events-none absolute top-0 left-0 rounded-md border border-zinc-900 bg-stone-50 px-1.5 py-px font-sans text-[11px] leading-tight font-bold whitespace-nowrap text-zinc-900 opacity-0 shadow-sm'
      element.textContent = label
      element.dataset.typingCatKey = code
      active.set(code, { element, key, releaseAt })
      container.appendChild(element)
    },
    release,
    update(now: number, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
      if (!active.size && !fading.size) return
      renderer.getSize(size)
      for (const [code, chip] of active) {
        if (now >= chip.releaseAt) release(code)
      }
      for (const chips of [active.values(), fading.values()]) {
        for (const { element, key } of chips) {
          key.getWorldPosition(position)
          position.y += 0.36
          position.project(camera)
          element.style.transform = `translate3d(${((position.x + 1) * size.x) / 2}px, ${((1 - position.y) * size.y) / 2}px, 0) translate(-50%, -100%)`
          element.style.opacity = '1'
        }
      }
    },
    clear() {
      for (const chips of [active.values(), fading.values()]) {
        for (const { element } of chips) {
          for (const animation of element.getAnimations()) animation.cancel()
          element.remove()
        }
      }
      active.clear()
      fading.clear()
    },
  }
}
