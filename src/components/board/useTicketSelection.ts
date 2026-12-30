import { ref } from 'vue'
import { ticketIdsInRange } from '@/shared/projectTypes'

export const useTicketSelection = (shownTicketIdsInLane: (laneId: string) => string[]) => {
  const selectedTicketIds = ref(new Set<string>())
  const selectionAnchorId = ref<string | null>(null)

  const clearSelection = () => {
    selectedTicketIds.value.clear()
    selectionAnchorId.value = null
  }

  const deselectTickets = (ticketIds: string[]) => {
    ticketIds.forEach((ticketId) => selectedTicketIds.value.delete(ticketId))
    const anchorWasDeselected = ticketIds.some((ticketId) => ticketId === selectionAnchorId.value)
    if (anchorWasDeselected) selectionAnchorId.value = null
  }

  const toggleTicketSelected = (ticketId: string) => {
    if (selectedTicketIds.value.has(ticketId)) selectedTicketIds.value.delete(ticketId)
    else selectedTicketIds.value.add(ticketId)
    selectionAnchorId.value = ticketId
  }

  const selectTicketRange = (laneId: string, clickedTicketId: string) => {
    const laneTicketIds = shownTicketIdsInLane(laneId)
    const anchorId = selectionAnchorId.value
    const anchorIsInLane = anchorId !== null && laneTicketIds.includes(anchorId)
    const rangeIds = ticketIdsInRange(laneTicketIds, anchorId, clickedTicketId)
    rangeIds.forEach((ticketId) => selectedTicketIds.value.add(ticketId))
    if (!anchorIsInLane) selectionAnchorId.value = clickedTicketId
  }

  return { selectedTicketIds, clearSelection, deselectTickets, toggleTicketSelected, selectTicketRange }
}
