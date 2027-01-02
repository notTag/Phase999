const REPEATING_CONTROLS = '[data-repeats-while-held]'

const ignoreHeldEnter = (event: KeyboardEvent) => {
  const isHeldEnter = event.repeat && event.key === 'Enter'
  if (!isHeldEnter || !(event.target instanceof Element)) return
  const isButton = event.target.matches('button, summary')
  const keepsRepeating = event.target.closest(REPEATING_CONTROLS) !== null
  if (isButton && !keepsRepeating) event.preventDefault()
}

export const ignoreHeldEnterOnButtons = () => {
  window.addEventListener('keydown', ignoreHeldEnter, true)
  return () => window.removeEventListener('keydown', ignoreHeldEnter, true)
}
