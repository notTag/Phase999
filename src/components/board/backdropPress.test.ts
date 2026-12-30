// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { useBackdropPress } from './backdropPress'

const setup = () => {
  const backdrop = document.createElement('div')
  const stepZone = document.createElement('div')
  stepZone.dataset.backdrop = ''
  const modalButton = document.createElement('button')
  backdrop.append(stepZone, modalButton)
  const close = vi.fn()
  const { notePressTarget, closeIfPressStartedOnBackdrop } = useBackdropPress()
  backdrop.addEventListener('pointerdown', (event) => notePressTarget(event as PointerEvent))
  backdrop.addEventListener('click', (event) => closeIfPressStartedOnBackdrop(event, close))
  const press = (target: HTMLElement) => target.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }))
  const click = (target: HTMLElement) => target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  return { backdrop, stepZone, modalButton, close, press, click }
}

describe('useBackdropPress', () => {
  it('closes on a press and click on the backdrop or a step zone', () => {
    const { backdrop, stepZone, close, press, click } = setup()
    press(backdrop)
    click(backdrop)
    press(stepZone)
    click(stepZone)
    expect(close).toHaveBeenCalledTimes(2)
  })

  it('stays open when a backdrop press is followed by a keyboard click inside the modal', () => {
    const { backdrop, modalButton, close, press, click } = setup()
    press(backdrop)
    click(modalButton)
    expect(close).not.toHaveBeenCalled()
  })

  it('stays open when a press inside the modal is released over the backdrop', () => {
    const { backdrop, modalButton, close, press, click } = setup()
    press(modalButton)
    click(backdrop)
    expect(close).not.toHaveBeenCalled()
  })

  it('stays open when the press on the backdrop was taken by an edge resize', () => {
    const { backdrop, close, press, click } = setup()
    backdrop.addEventListener('pointerdown', (event) => event.preventDefault(), true)
    press(backdrop)
    click(backdrop)
    expect(close).not.toHaveBeenCalled()
  })
})
