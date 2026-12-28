// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { hideThenFocusNeighbour } from './useFloatingMenu'

const heading = (id: string, focusable: boolean) => {
  const element = document.createElement('header')
  element.dataset.id = id
  if (focusable) element.tabIndex = 0
  document.body.append(element)
  return element
}

const headings = () => [...document.querySelectorAll<HTMLElement>('header')]
const isHeading = (id: string) => (element: HTMLElement) => element.dataset.id === id
const removeHeading = (id: string) => () => headings().find(isHeading(id))?.remove()

describe('hideThenFocusNeighbour', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('skips an unfocusable neighbour and focuses the next focusable one', async () => {
    heading('todo', true)
    heading('no-status', false)
    const done = heading('done', true)

    await hideThenFocusNeighbour(headings, isHeading('todo'), removeHeading('todo'))

    expect(document.activeElement).toBe(done)
  })

  it('falls back to the previous focusable item when none follows', async () => {
    const todo = heading('todo', true)
    heading('no-status', false)
    heading('done', true)

    await hideThenFocusNeighbour(headings, isHeading('done'), removeHeading('done'))

    expect(document.activeElement).toBe(todo)
  })
})
