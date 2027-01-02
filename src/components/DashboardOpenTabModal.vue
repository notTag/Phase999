<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import OpenTabCloseConfirm from '@/components/OpenTabCloseConfirm.vue'
import OpenTabDialog, { CHECKING, CHECK_FAILED, NONE_ACTIVE } from '@/components/OpenTabDialog.vue'
import OpenTabRows from '@/components/OpenTabRows.vue'
import { useOpenTabClose } from '@/components/openTabClose'
import { useOpenTabFocus, type RowErrors } from '@/components/openTabFocus'
import type { OpenSession } from '@/shared/openSessions'
import type { TabCheck } from '@/stores/agentRuns'
import { useMachinesStore } from '@/stores/machines'
import { checkOpenSessions, checkTabsOfProjects, laneTabSessionsOf } from '@/stores/openSessions'
import { useProjectsStore } from '@/stores/projects'

interface ShownProject {
  path: string
  name: string
}

interface ProjectSessions extends ShownProject {
  lead?: OpenSession
  lanes: OpenSession[]
  tickets: OpenSession[]
  isChecking: boolean
  hasFailedCheck: boolean
}

const props = defineProps<{ projects: ShownProject[] }>()
const emit = defineEmits<{ close: [] }>()

const store = useProjectsStore()
const machines = useMachinesStore()
const rowErrors: RowErrors = reactive(new Map())
const closedKeys = reactive(new Set<string>())
const tabFocus = useOpenTabFocus(rowErrors, () => emit('close'))

const projectsAtOpen = [...props.projects]
const projectSessions = ref<ProjectSessions[]>()
const hasFailedTerminal = ref(false)

const removeClosedSession = ({ key, owner }: OpenSession, leadStillRunning: OpenSession | undefined) => {
  const project = projectSessions.value?.find(({ path }) => path === owner.projectPath)
  if (project && leadStillRunning) project.lead = leadStillRunning
  else closedKeys.add(key)
}

const tabClose = useOpenTabClose(store, rowErrors, removeClosedSession)

defineExpose({ closeConfirmOnEscape: tabClose.cancel })

const rowsOf = ({ path, lead, lanes, tickets }: ProjectSessions): OpenSession[] => {
  const leadRows = lead ? [{ ...lead, name: 'Lead orchestrator' }] : []
  const laneRows = lanes.map((lane) => ({ ...lane, laneName: 'Lane orchestrator' }))
  const rows = [...leadRows, ...laneRows, ...tickets].map((row) => ({ ...row, key: `${path}:${row.key}` }))
  return rows.filter(({ key }) => !closedKeys.has(key))
}

const pendingProjectName = computed(() => {
  const pendingPath = tabClose.pending?.session.owner.projectPath
  return projectsAtOpen.find(({ path }) => path === pendingPath)?.name
})

const groups = computed(() =>
  (projectSessions.value ?? [])
    .map((project) => ({
      path: project.path,
      name: project.name,
      rows: rowsOf(project),
      isChecking: project.isChecking,
      showsFailure: project.hasFailedCheck && !hasFailedTerminal.value
    }))
    .filter(({ rows, isChecking, showsFailure }) => rows.length > 0 || isChecking || showsFailure)
)

const listMessage = computed(() => {
  if (!projectSessions.value) return CHECKING
  if (groups.value.length > 0 || hasFailedTerminal.value) return null
  return NONE_ACTIVE
})

const checkProject = async (project: ProjectSessions, tabCheck: Promise<TabCheck>) => {
  const check = checkOpenSessions(store, project.path, tabCheck)
  const showLead = check.lead.then((lead) => {
    project.lead = lead
  })
  const showLanes = check.lanes.then(({ sessions, isIncomplete }) => {
    project.lanes = sessions
    if (isIncomplete) throw new Error(CHECK_FAILED)
  })
  const showTickets = check.tickets.then(({ sessions }) => {
    project.tickets = sessions
  })
  const outcomes = await Promise.allSettled([showLead, showLanes, showTickets])
  project.hasFailedCheck = outcomes.some(({ status }) => status === 'rejected')
  project.isChecking = false
}

const checkSessions = async () => {
  const machinesLoaded = machines.loadOnce().catch(() => undefined)
  await Promise.all([store.refresh(), machinesLoaded])
  const paths = projectsAtOpen.map(({ path }) => path)
  const tabCheck = checkTabsOfProjects(store, paths)
  const { openTabs, hasFailedCheck } = await tabCheck
  hasFailedTerminal.value = hasFailedCheck
  projectSessions.value = projectsAtOpen.map((project) => ({
    ...project,
    lanes: laneTabSessionsOf(store, project.path, openTabs),
    tickets: [],
    isChecking: true,
    hasFailedCheck: false
  }))
  for (const project of projectSessions.value) void checkProject(project, tabCheck)
}

onMounted(checkSessions)
</script>

<template>
  <OpenTabDialog title="Active Sessions" @close="emit('close')">
    <template #notice>
      <p v-if="hasFailedTerminal" class="open-tab-failure" role="alert">{{ CHECK_FAILED }}</p>
    </template>
    <p v-if="listMessage" class="open-tab-empty" role="status">{{ listMessage }}</p>
    <section v-for="group in groups" :key="group.path" class="open-tab-list" :aria-label="group.name">
      <h3 class="open-tab-project">
        <span :title="group.name">{{ group.name }}</span>
        <span v-if="group.rows.length > 0">{{ group.rows.length }}</span>
      </h3>
      <p v-if="group.isChecking" class="open-tab-empty" role="status">{{ CHECKING }}</p>
      <p v-else-if="group.showsFailure" class="open-tab-empty field-error" role="alert">{{ CHECK_FAILED }}</p>
      <OpenTabRows v-if="group.rows.length > 0" :sessions="group.rows" :tab-focus="tabFocus" :tab-close="tabClose" :row-errors="rowErrors" />
    </section>
  </OpenTabDialog>
  <OpenTabCloseConfirm :tab-close="tabClose" :project-name="pendingProjectName" />
</template>
