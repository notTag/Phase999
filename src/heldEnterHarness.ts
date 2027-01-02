import { ignoreHeldEnterOnButtons } from '@/heldEnter'

export const isHeldEnterIgnored = (target: EventTarget, options: KeyboardEventInit = {}) => {
  const turnOff = ignoreHeldEnterOnButtons()
  const heldEnter = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true, ...options })
  target.dispatchEvent(heldEnter)
  turnOff()
  return heldEnter.defaultPrevented
}
