import { describe, expect, it } from 'vitest'
import { useTicketSelection } from './useTicketSelection'

const lanes: Record<string, string[]> = { todo: ['a', 'b', 'c', 'd'], doing: ['x', 'y', 'z'] }
const selectionOnBoard = () => {
  const selection = useTicketSelection((laneId) => lanes[laneId])
  const selectedIds = () => [...selection.selectedTicketIds.value].sort()
  return { ...selection, selectedIds }
}

describe('useTicketSelection (#362)', () => {
  it('measures every range from the same anchor and never unchecks', () => {
    const { toggleTicketSelected, selectTicketRange, selectedIds } = selectionOnBoard()
    toggleTicketSelected('b')
    selectTicketRange('todo', 'd')
    selectTicketRange('todo', 'a')
    expect(selectedIds()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('starts a new anchor when the old one is in another lane', () => {
    const { toggleTicketSelected, selectTicketRange, selectedIds } = selectionOnBoard()
    toggleTicketSelected('a')
    selectTicketRange('doing', 'x')
    selectTicketRange('doing', 'z')
    expect(selectedIds()).toEqual(['a', 'x', 'y', 'z'])
  })

  it('keeps an unchecked card as the anchor', () => {
    const { toggleTicketSelected, selectTicketRange, selectedIds } = selectionOnBoard()
    toggleTicketSelected('a')
    toggleTicketSelected('a')
    selectTicketRange('todo', 'b')
    expect(selectedIds()).toEqual(['a', 'b'])
  })

  it('does not range from a ticket Auto Run just launched', () => {
    const { toggleTicketSelected, deselectTickets, selectTicketRange, selectedIds } = selectionOnBoard()
    toggleTicketSelected('a')
    deselectTickets(['a'])
    selectTicketRange('todo', 'd')
    expect(selectedIds()).toEqual(['d'])
  })

  it('keeps the anchor when other tickets are deselected', () => {
    const { toggleTicketSelected, deselectTickets, selectTicketRange, selectedIds } = selectionOnBoard()
    toggleTicketSelected('d')
    toggleTicketSelected('b')
    deselectTickets(['d'])
    selectTicketRange('todo', 'c')
    expect(selectedIds()).toEqual(['b', 'c'])
  })

  it('forgets the anchor when the selection is cleared', () => {
    const { toggleTicketSelected, clearSelection, selectTicketRange, selectedIds } = selectionOnBoard()
    toggleTicketSelected('a')
    clearSelection()
    selectTicketRange('todo', 'c')
    expect(selectedIds()).toEqual(['c'])
  })
})
