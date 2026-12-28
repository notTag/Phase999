import { ref } from 'vue'
import type { MenuPoint } from './useFloatingMenu'

export const useBoardContextMenus = () => {
  const ticketMenu = ref<{ ticketId: string; position: MenuPoint } | null>(null)
  const laneMenu = ref<{ laneId: string; position: MenuPoint } | null>(null)

  const closeMenus = () => {
    ticketMenu.value = null
    laneMenu.value = null
  }

  const showTicketMenu = (position: MenuPoint, ticketId: string) => {
    closeMenus()
    ticketMenu.value = { ticketId, position }
  }

  const showLaneMenu = (position: MenuPoint, laneId: string) => {
    closeMenus()
    laneMenu.value = { laneId, position }
  }

  return { ticketMenu, laneMenu, closeMenus, showTicketMenu, showLaneMenu }
}
