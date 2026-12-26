import { BUTTONS } from './core.js'

const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'KeyX', 'KeyZ', 'ShiftRight', 'Enter']

export function padMask(pad) {
  if (!pad || pad.mapping !== 'standard') return 0
  const [x, y] = pad.axes
  const directions = [x > 0.5, x < -0.5, y < -0.5, y > 0.5]
  return [15, 14, 12, 13, 0, 1, 8, 9].reduce((mask, index, bit) =>
    mask | ((directions[bit] || pad.buttons[index]?.pressed) ? 1 << bit : 0), 0)
}

export function direction(x, y) {
  if (Math.hypot(x, y) < 0.16 || Math.max(Math.abs(x), Math.abs(y)) > 1.4) return 0
  const horizontal = Math.abs(x) > Math.abs(y) * 0.47 ? (x > 0 ? 1 : 2) : 0
  const vertical = Math.abs(y) > Math.abs(x) * 0.47 ? (y > 0 ? 8 : 4) : 0
  return horizontal | vertical
}

export class Controls {
  pointers = new Map()
  keyboard = 0
  gamepad = 0
  mask = 0

  constructor(onGesture, onPause) {
    this.buttons = BUTTONS.map(name => document.querySelector('[data-key="' + name + '"]'))
    const cross = document.querySelector('.cross')
    for (const element of [cross, ...this.buttons.slice(4)]) {
      const update = event => {
        let value = 0
        if (element === cross) {
          const box = cross.getBoundingClientRect()
          value = direction(2 * (event.clientX - box.left) / box.width - 1,
                            2 * (event.clientY - box.top) / box.height - 1)
        } else {
          value = 1 << BUTTONS.indexOf(element.dataset.key)
        }
        this.pointers.set(event.pointerId, value)
        this.sync()
      }
      element.addEventListener('pointerdown', event => {
        if (event.button !== 0) return
        event.preventDefault()
        element.setPointerCapture(event.pointerId)
        onGesture(element.dataset.key)
        update(event)
      })
      element.addEventListener('pointermove', event => {
        if (this.pointers.has(event.pointerId)) update(event)
      })
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        element.addEventListener(type, event => {
          this.pointers.delete(event.pointerId)
          this.sync()
        })
      }
      element.addEventListener('contextmenu', event => event.preventDefault())
    }
    // Let assistive technology and focused buttons issue a short press.
    this.buttons.forEach((element, index) => {
      element.addEventListener('click', event => {
        if (event.detail !== 0) return
        onGesture(BUTTONS[index])
        const source = Symbol()
        this.pointers.set(source, 1 << index)
        this.sync()
        setTimeout(() => {
          this.pointers.delete(source)
          this.sync()
        }, 110)
      })
    })
    window.addEventListener('keydown', event => {
      if (document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target.closest('button,input') && ['Enter', 'Space'].includes(event.code)) return
      if (event.code === 'Space') {
        event.preventDefault()
        if (!event.repeat) onPause()
        return
      }
      const bit = keys.indexOf(event.code === 'ShiftLeft' ? 'ShiftRight' : event.code)
      if (bit < 0) return
      event.preventDefault()
      if (!event.repeat) onGesture(BUTTONS[bit])
      this.keyboard |= 1 << bit
      this.sync()
    })
    window.addEventListener('keyup', event => {
      const bit = keys.indexOf(event.code === 'ShiftLeft' ? 'ShiftRight' : event.code)
      if (bit >= 0) this.keyboard &= ~(1 << bit)
      this.sync()
    })
    window.addEventListener('blur', () => this.clear())
  }

  clear() {
    this.keyboard = this.gamepad = 0
    this.pointers.clear()
    this.sync()
  }

  poll() {
    let value = 0
    try {
      for (const pad of navigator.getGamepads?.() || []) value |= padMask(pad)
    } catch { /* Embedded contexts may disable the Gamepad API. */ }
    if (value !== this.gamepad) {
      this.gamepad = value
      this.sync()
    }
    return this.mask
  }

  sync() {
    let mask = this.keyboard | this.gamepad
    for (const value of this.pointers.values()) mask |= value
    if ((mask & 3) === 3) mask &= ~3
    if ((mask & 12) === 12) mask &= ~12
    if (mask === this.mask) return
    this.mask = mask
    this.buttons.forEach((element, index) => element.classList.toggle('pressed', Boolean(mask & (1 << index))))
  }
}
