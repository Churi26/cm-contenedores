import './style.css'
import type {
  Alerta,
  Alquiler,
  AppView,
  Cliente,
  Container,
  ContainerFilter,
  ContainerTableRow,
  Historial,
  HistorialFilter,
  HistorialTipo,
  FormaPago,
  ReporteMovimientoTipo,
  ReporteSemanal,
  RowStatus,
  TipoMaterial,
} from './types'

type StatKey = 'disponibles' | 'alquilados' | 'noAptos' | 'vencidos'
type ModalView =
  | 'none'
  | 'new-container'
  | 'manage-containers'
  | 'manage-container-confirm'
  | 'rent-container'
  | 'rental-detail'
  | 'edit-rental'
  | 'renew-rental'
  | 'finish-rental'

type ManageContainerAction =
  | {
      type: 'delete'
      containerId: number
      force: boolean
    }
  | {
      type: 'change-apto'
      containerId: number
      nextApto: 'si' | 'no'
    }

type RentalFormPayload = {
  container_id: number
  cliente: string
  ubicacion_cliente: string
  telefono: string
  email: string | null
  fecha_inicio: string
  fecha_vencimiento: string
  precio_semanal: number
  lleva_materiales: 'si' | 'no'
  tipo_material: TipoMaterial | null
  forma_pago: FormaPago
  conductor: string
  chapa_camion: string
  observaciones: string | null
}

const appElement = document.querySelector<HTMLDivElement>('#app')

if (!appElement) {
  throw new Error('No se encontro el contenedor principal.')
}

const app = appElement

const LINKED_CONTAINER_DELETE_ERROR = 'Este contenedor tiene alquileres o historial vinculado.'
const FORCE_DELETE_CONTAINER_WARNING =
  'Este contenedor tiene alquileres o historial vinculado. Si lo elimina, tambi\u00e9n se eliminar\u00e1 todo el historial y los alquileres asociados a este contenedor. Esta acci\u00f3n no se puede deshacer.'

const state = {
  view: 'dashboard' as AppView,
  filter: 'todos' as ContainerFilter,
  search: '',
  manageSearch: '',
  manageAction: null as ManageContainerAction | null,
  managingContainersAction: false,
  manageMessage: '',
  historialFilter: 'todos' as HistorialFilter,
  historialSearch: '',
  historialDesde: '',
  historialHasta: '',
  reporteFechaReferencia: getDefaultStartDate(),
  reporte: null as ReporteSemanal | null,
  loadingReporte: false,
  exportingReporte: false,
  reporteError: '',
  reporteMessage: '',
  containers: [] as Container[],
  alquileres: [] as Alquiler[],
  alertas: [] as Alerta[],
  historial: [] as Historial[],
  loading: true,
  savingContainer: false,
  savingRental: false,
  savingRentalAction: false,
  modal: 'none' as ModalView,
  selectedContainerId: null as number | null,
  selectedAlquilerId: null as number | null,
  highlightedContainerId: null as number | null,
  rentalDueDateEdited: false,
  error: '',
  formError: '',
}

let feedbackTimer: number | null = null

const filters: Array<{ id: ContainerFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'disponibles', label: 'Disponibles' },
  { id: 'alquilados', label: 'Alquilados' },
  { id: 'no-aptos', label: 'No aptos' },
  { id: 'vencidos', label: 'Vencidos' },
]

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', enabled: true },
  { id: 'containers', label: 'Contenedores y Alquileres', icon: 'containers', enabled: true },
  { id: 'alertas', label: 'Alertas', icon: 'alertas', enabled: true },
  { id: 'historial', label: 'Historial', icon: 'historial', enabled: true },
  { id: 'reporte', label: 'Reporte Semanal', icon: 'reporte', enabled: true },
] as const

const historialFilters: Array<{ id: HistorialFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'alquileres', label: 'Alquileres' },
  { id: 'renovaciones', label: 'Renovaciones' },
  { id: 'finalizaciones', label: 'Finalizaciones' },
]

const historialTiposEsenciales = new Set<HistorialTipo>([
  'alquiler_creado',
  'alquiler_editado',
  'alquiler_renovado',
  'alquiler_finalizado',
])

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function formatVisibleContainerText(value: unknown) {
  return String(value ?? '')
    .replace(/\bContainers\b/g, 'Contenedores')
    .replace(/\bContainer\b/g, 'Contenedor')
    .replace(/\bcontainers\b/g, 'contenedores')
    .replace(/\bcontainer\b/g, 'contenedor')
}

function normalizeSearchText(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function getUserErrorMessage(error: unknown, fallback: string) {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '')
  let message = rawMessage.trim() || fallback

  message = message.replace(/^Error invoking remote method '[^']+':\s*/i, '')
  message = message.replace(/^Error invoking remote method "[^"]+":\s*/i, '')
  message = message.replace(/^Error:\s*/i, '')
  message = message.replace(/^SqliteError:\s*/i, '')

  if (/foreign key constraint failed/i.test(message)) {
    return 'No se pudo completar la operacion porque existen datos vinculados.'
  }

  return formatVisibleContainerText(message).trim() || formatVisibleContainerText(fallback)
}

function isLinkedContainerDeleteError(message: string) {
  return normalizeSearchText(message).includes(normalizeSearchText(LINKED_CONTAINER_DELETE_ERROR))
}

function clearFeedbackTimer() {
  if (feedbackTimer !== null) {
    window.clearTimeout(feedbackTimer)
    feedbackTimer = null
  }
}

function clearTemporaryMessages(options: { renderAfterClear?: boolean } = {}) {
  clearFeedbackTimer()

  const hadMessages = Boolean(
    state.error ||
      state.reporteError ||
      state.reporteMessage ||
      state.manageMessage,
  )

  state.error = ''
  state.reporteError = ''
  state.reporteMessage = ''
  state.manageMessage = ''

  if (options.renderAfterClear && hadMessages) {
    render()
  }
}

function scheduleTemporaryMessageHide(type: 'success' | 'error') {
  clearFeedbackTimer()

  const timeout = type === 'success' ? 4000 : 6000

  feedbackTimer = window.setTimeout(() => {
    feedbackTimer = null
    clearTemporaryMessages({ renderAfterClear: true })
  }, timeout)
}

function icon(name: string) {
  const paths: Record<string, string> = {
    dashboard: '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect>',
    containers: '<path d="M3 8h18"></path><path d="M5 8v10h14V8"></path><path d="M8 8v10"></path><path d="M12 8v10"></path><path d="M16 8v10"></path><path d="M6 5h12l3 3H3z"></path>',
    alertas: '<path d="M12 4a6 6 0 0 0-6 6v3l-2 3h16l-2-3v-3a6 6 0 0 0-6-6z"></path><path d="M10 19h4"></path>',
    historial: '<path d="M4 12a8 8 0 1 0 2.3-5.7"></path><path d="M4 5v5h5"></path><path d="M12 8v5l3 2"></path>',
    reporte: '<path d="M4 19V5"></path><path d="M4 19h16"></path><path d="M8 16v-5"></path><path d="M12 16V8"></path><path d="M16 16v-3"></path>',
    plus: '<path d="M12 5v14"></path><path d="M5 12h14"></path>',
    manage: '<path d="M12 3v4"></path><path d="M12 17v4"></path><path d="M4.9 4.9l2.8 2.8"></path><path d="M16.3 16.3l2.8 2.8"></path><path d="M3 12h4"></path><path d="M17 12h4"></path><circle cx="12" cy="12" r="3"></circle>',
    search: '<circle cx="11" cy="11" r="7"></circle><path d="M16.5 16.5 21 21"></path>',
  }

  return `
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      ${paths[name] ?? paths.dashboard}
    </svg>
  `
}

function getDatePart(dateText: string | null | undefined) {
  const value = String(dateText ?? '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)

  return match ? `${match[1]}-${match[2]}-${match[3]}` : ''
}

function parseLocalDate(dateText: string | null | undefined) {
  const datePart = getDatePart(dateText)

  if (!datePart) {
    return null
  }

  const [year, month, day] = datePart.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }

  date.setHours(0, 0, 0, 0)
  return date
}

function getTodayLocalDate() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  return today
}

function isPast(dateText: string) {
  const today = getTodayLocalDate()
  const date = parseLocalDate(dateText)

  if (!date) {
    return false
  }

  return date < today
}

function formatDate(dateText: string | null | undefined) {
  const datePart = getDatePart(dateText)

  if (!datePart) {
    return '-'
  }

  const [year, month, day] = datePart.split('-')
  return `${day}/${month}/${year}`
}

function formatDateTime(dateText: string | null | undefined) {
  if (!dateText) {
    return '-'
  }

  if (!String(dateText).includes('T')) {
    return formatDate(dateText)
  }

  const date = new Date(dateText)

  if (Number.isNaN(date.getTime())) {
    return formatDate(dateText)
  }

  return new Intl.DateTimeFormat('es-PY', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('es-PY', {
    maximumFractionDigits: 0,
    useGrouping: true,
  }).format(value)
}

function formatIntegerInputValue(value: string) {
  const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '')

  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function formatIntegerInput(input: HTMLInputElement) {
  const currentValue = input.value
  const currentCursor = input.selectionStart ?? currentValue.length
  const digitsBeforeCursor = currentValue.slice(0, currentCursor).replace(/\D/g, '').length
  const formattedValue = formatIntegerInputValue(currentValue)

  input.value = formattedValue

  if (digitsBeforeCursor === 0) {
    input.setSelectionRange(0, 0)
    return
  }

  let visibleDigits = 0
  let nextCursor = formattedValue.length

  for (let index = 0; index < formattedValue.length; index += 1) {
    if (/\d/.test(formattedValue[index])) {
      visibleDigits += 1
    }

    if (visibleDigits === digitsBeforeCursor) {
      nextCursor = index + 1
      break
    }
  }

  input.setSelectionRange(nextCursor, nextCursor)
}

function formatTipoMaterial(value: TipoMaterial | null) {
  const labels: Record<TipoMaterial, string> = {
    arena_rio: 'Arena río',
    arena_gorda: 'Arena gorda',
    materiales_general: 'Materiales en general',
  }

  return value ? labels[value] : 'Sin especificar'
}

function formatFormaPago(value: FormaPago) {
  return value === 'credito' ? 'Crédito' : 'Contado'
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function addDaysToDateInput(dateText: string, days: number) {
  const date = parseLocalDate(dateText) ?? getTodayLocalDate()
  date.setDate(date.getDate() + days)

  return toDateInputValue(date)
}

function addDaysToDateText(dateText: string, days: number) {
  const date = parseLocalDate(dateText)

  if (!date) {
    return ''
  }

  date.setDate(date.getDate() + days)

  return toDateInputValue(date)
}

function getDefaultStartDate() {
  return toDateInputValue(new Date())
}

function getDefaultDueDate(startDate = getDefaultStartDate()) {
  return addDaysToDateInput(startDate, 7)
}

function getAlertByAlquilerId(alquilerId: number) {
  return state.alertas.find((alerta) => alerta.alquiler_id === alquilerId) ?? null
}

function getAlertasByTipo(tipo: Alerta['tipo']) {
  return state.alertas.filter((alerta) => alerta.tipo === tipo)
}

function getAlertasVencidas(alertas: Alerta[]) {
  return alertas.filter((alerta) => alerta.tipo === 'vencido')
}

function getAlertDifferenceText(alerta: Alerta) {
  const dias = alerta.dias_diferencia

  if (alerta.tipo === 'vencido') {
    const diasVencido = Math.abs(dias)
    return diasVencido === 1 ? 'Vencido hace 1 dia' : `Vencido hace ${diasVencido} dias`
  }

  if (dias === 0) {
    return 'Vence hoy'
  }

  return dias === 1 ? 'Vence en 1 dia' : `Vence en ${dias} dias`
}

function getRows(): ContainerTableRow[] {
  const alquileresByContainer = new Map(
    state.alquileres.map((alquiler) => [alquiler.container_id, alquiler]),
  )

  return state.containers.map((container) => {
    const alquiler = alquileresByContainer.get(container.id) ?? null
    let status: RowStatus = 'disponible'
    const alerta = alquiler ? getAlertByAlquilerId(alquiler.id) : null

    if (alerta?.tipo === 'vencido') {
      status = 'vencido'
    } else if (container.apto_para_alquiler === 'no') {
      status = 'no-apto'
    } else if (alquiler?.estado === 'vencido' || (alquiler && isPast(alquiler.fecha_vencimiento))) {
      status = 'vencido'
    } else if (alquiler || container.estado_alquiler === 'alquilado') {
      status = 'alquilado'
    }

    return { container, alquiler, status }
  })
}

function getFilteredRows() {
  const normalizedSearch = state.search.trim().toLowerCase()

  return getRows().filter((row) => {
    const matchesSearch =
      !normalizedSearch ||
      row.container.codigo.toLowerCase().includes(normalizedSearch) ||
      String(row.alquiler?.cliente ?? '').toLowerCase().includes(normalizedSearch)

    if (!matchesSearch) {
      return false
    }

    if (state.filter === 'todos') {
      return true
    }

    return row.status === filterToStatus(state.filter)
  })
}

function getManagedContainers() {
  const normalizedSearch = state.manageSearch.trim().toLowerCase()

  return state.containers.filter((container) =>
    container.codigo.toLowerCase().includes(normalizedSearch),
  )
}

function getContainerTableRow(containerId: number) {
  return getRows().find((row) => row.container.id === containerId) ?? null
}

function filterToStatus(filter: ContainerFilter): RowStatus | 'todos' {
  const map: Record<ContainerFilter, RowStatus | 'todos'> = {
    todos: 'todos',
    disponibles: 'disponible',
    alquilados: 'alquilado',
    'no-aptos': 'no-apto',
    vencidos: 'vencido',
  }

  return map[filter]
}

function getStats() {
  const rows = getRows()
  const alertasVencidas = getAlertasByTipo('vencido')

  return {
    disponibles: rows.filter((row) => row.status === 'disponible').length,
    alquilados: rows.filter((row) => row.status === 'alquilado' || row.status === 'vencido').length,
    noAptos: rows.filter((row) => row.status === 'no-apto').length,
    vencidos: alertasVencidas.length,
  }
}

function getStatusLabel(status: RowStatus) {
  const labels: Record<RowStatus, string> = {
    disponible: 'Disponible',
    alquilado: 'Alquilado',
    'no-apto': 'No apto',
    vencido: 'Vencido',
  }

  return labels[status]
}

function getHistorialActionLabel(tipo: HistorialTipo) {
  const labels: Record<HistorialTipo, string> = {
    container_creado: 'Contenedor creado',
    container_eliminado: 'Contenedor eliminado',
    alquiler_creado: 'Alquiler creado',
    alquiler_editado: 'Alquiler editado',
    alquiler_renovado: 'Alquiler renovado',
    alquiler_finalizado: 'Alquiler finalizado',
    container_no_apto: 'Contenedor no apto',
    container_apto: 'Contenedor apto',
  }

  return labels[tipo]
}

function getReporteMovimientoLabel(tipo: ReporteMovimientoTipo) {
  const labels: Record<ReporteMovimientoTipo, string> = {
    alquiler: 'Alquilado',
    renovacion: 'Renovacion',
    devolucion: 'Finalizado',
  }

  return labels[tipo]
}

function matchesHistorialFilter(item: Historial) {
  if (state.historialFilter === 'todos') {
    return true
  }

  if (state.historialFilter === 'alquileres') {
    return item.tipo === 'alquiler_creado' || item.tipo === 'alquiler_editado'
  }

  if (state.historialFilter === 'renovaciones') {
    return item.tipo === 'alquiler_renovado'
  }

  if (state.historialFilter === 'finalizaciones') {
    return item.tipo === 'alquiler_finalizado'
  }

  return false
}

function getHistorialLocalDate(fecha: string) {
  if (fecha.includes('T')) {
    const date = new Date(fecha)

    if (!Number.isNaN(date.getTime())) {
      return toDateInputValue(date)
    }
  }

  return getDatePart(fecha)
}

function getFilteredHistorial() {
  const normalizedSearch = normalizeSearchText(state.historialSearch.trim())

  return state.historial
    .filter((item) => historialTiposEsenciales.has(item.tipo))
    .filter((item) => {
      if (!matchesHistorialFilter(item)) {
        return false
      }

      const fecha = getHistorialLocalDate(item.fecha)

      if (state.historialDesde && fecha < state.historialDesde) {
        return false
      }

      if (state.historialHasta && fecha > state.historialHasta) {
        return false
      }

      if (!normalizedSearch) {
        return true
      }

      return [
        item.codigo_container,
        item.cliente,
        formatVisibleContainerText(item.descripcion),
      ].some((value) => normalizeSearchText(value).includes(normalizedSearch))
    })
    .sort((left, right) => {
      const leftTimestamp = new Date(left.fecha).getTime()
      const rightTimestamp = new Date(right.fecha).getTime()
      const dateDifference =
        (Number.isNaN(rightTimestamp) ? 0 : rightTimestamp) -
        (Number.isNaN(leftTimestamp) ? 0 : leftTimestamp)

      return dateDifference || right.id - left.id
    })
}

function getSelectedContainer() {
  if (state.selectedContainerId === null) {
    return null
  }

  return state.containers.find((container) => container.id === state.selectedContainerId) ?? null
}

function getSelectedAlquiler() {
  if (state.selectedAlquilerId === null) {
    return null
  }

  return state.alquileres.find((alquiler) => alquiler.id === state.selectedAlquilerId) ?? null
}

function setView(view: AppView) {
  clearTemporaryMessages()
  state.view = view
  render()
}

function setFilter(filter: ContainerFilter) {
  state.filter = filter
  state.view = 'containers'
  state.highlightedContainerId = null
  render()
}

function focusContainerFromAlert(containerId: number) {
  const container = state.containers.find((item) => item.id === containerId)

  clearTemporaryMessages()
  state.view = 'containers'
  state.filter = 'todos'
  state.search = container?.codigo ?? ''
  state.highlightedContainerId = containerId
  render()
}

async function loadData() {
  state.loading = true
  state.error = ''
  clearFeedbackTimer()
  render()

  try {
    if (
      !window.containersApi ||
      !window.clientesApi ||
      !window.alquileresApi ||
      !window.alertasApi ||
      !window.historialApi ||
      !window.reportesApi
    ) {
      throw new Error('APIs de Electron no disponibles.')
    }

    await window.alquileresApi.actualizarEstadosVencidos()

    const [containers, alquileres, alertas, historial, reporte] = await Promise.all([
      window.containersApi.listarContainers(),
      window.alquileresApi.listarAlquileresActivos(),
      window.alertasApi.listarAlertas(),
      window.historialApi.listarHistorial(),
      window.reportesApi.obtenerReporteSemanal(state.reporteFechaReferencia),
    ])

    state.containers = containers
    state.alquileres = alquileres
    state.alertas = getAlertasVencidas(alertas)
    state.historial = historial
    state.reporte = reporte
  } catch (error) {
    state.error = getUserErrorMessage(error, 'No se pudieron cargar los datos.')
    scheduleTemporaryMessageHide('error')
  } finally {
    state.loading = false
    render()
  }
}

async function refreshData() {
  try {
    await window.alquileresApi.actualizarEstadosVencidos()

    const [containers, alquileres, alertas, historial, reporte] = await Promise.all([
      window.containersApi.listarContainers(),
      window.alquileresApi.listarAlquileresActivos(),
      window.alertasApi.listarAlertas(),
      window.historialApi.listarHistorial(),
      window.reportesApi.obtenerReporteSemanal(state.reporteFechaReferencia),
    ])

    state.containers = containers
    state.alquileres = alquileres
    state.alertas = getAlertasVencidas(alertas)
    state.historial = historial
    state.reporte = reporte
    state.error = ''
  } catch (error) {
    state.error = getUserErrorMessage(error, 'No se pudieron actualizar los datos.')
    scheduleTemporaryMessageHide('error')
  }

  render()
}

async function loadReporte(fechaReferencia = state.reporteFechaReferencia) {
  state.loadingReporte = true
  state.reporteError = ''
  state.reporteMessage = ''
  clearFeedbackTimer()
  render()

  try {
    state.reporte = await window.reportesApi.obtenerReporteSemanal(fechaReferencia)
    state.reporteFechaReferencia = fechaReferencia
  } catch (error) {
    state.reporteError = getUserErrorMessage(error, 'No se pudo cargar el reporte.')
    scheduleTemporaryMessageHide('error')
  } finally {
    state.loadingReporte = false
    render()
  }
}

async function exportReporteSemanal() {
  state.exportingReporte = true
  state.reporteError = ''
  state.reporteMessage = ''
  clearFeedbackTimer()
  render()

  try {
    const result = await window.reportesApi.exportarReporteSemanal(state.reporteFechaReferencia)

    if (result.ok) {
      state.reporteMessage = `Excel guardado en ${result.filePath}`
      scheduleTemporaryMessageHide('success')
    } else if (!result.canceled) {
      state.reporteError = formatVisibleContainerText(result.error)
      scheduleTemporaryMessageHide('error')
    }
  } catch (error) {
    state.reporteError = getUserErrorMessage(error, 'No se pudo exportar el reporte.')
    scheduleTemporaryMessageHide('error')
  } finally {
    state.exportingReporte = false
    render()
  }
}

async function confirmManageContainerAction() {
  const action = state.manageAction

  if (!action) {
    return
  }

  const container = state.containers.find((item) => item.id === action.containerId)

  if (!container) {
    state.formError = 'El contenedor seleccionado ya no existe.'
    state.manageAction = null
    state.modal = 'manage-containers'
    render()
    return
  }

  state.formError = ''
  state.manageMessage = ''
  state.managingContainersAction = true
  render()

  try {
    if (action.type === 'delete') {
      if (action.force) {
        await window.containersApi.eliminarContainerForzado(action.containerId)
      } else {
        await window.containersApi.eliminarContainer(action.containerId)
      }

      state.manageMessage = `Contenedor ${container.codigo} eliminado.`
    } else {
      await window.containersApi.cambiarAptoContainer(action.containerId, action.nextApto)
      state.manageMessage = `Contenedor ${container.codigo} marcado como ${action.nextApto === 'si' ? 'apto' : 'no apto'}.`
    }

    state.manageAction = null
    state.managingContainersAction = false
    state.modal = 'manage-containers'
    await refreshData()
    scheduleTemporaryMessageHide('success')
  } catch (error) {
    const message = getUserErrorMessage(error, 'No se pudo completar la accion.')

    if (action.type === 'delete' && !action.force && isLinkedContainerDeleteError(message)) {
      state.manageAction = {
        ...action,
        force: true,
      }
      state.formError = ''
      state.managingContainersAction = false
      state.modal = 'manage-container-confirm'
      render()
      return
    }

    state.formError = message
    state.managingContainersAction = false
    render()
  }
}

function validateRentalPayload(formData: FormData, containerId: number): RentalFormPayload {
  const cliente = String(formData.get('cliente') ?? '').trim()
  const ubicacion = String(formData.get('ubicacion_cliente') ?? '').trim()
  const telefono = String(formData.get('telefono') ?? '').trim()
  const fechaInicio = String(formData.get('fecha_inicio') ?? '').trim()
  const fechaVencimiento = String(formData.get('fecha_vencimiento') ?? '').trim()
  const precioText = String(formData.get('precio_semanal') ?? '').trim()
  const precioDigits = precioText.replace(/\./g, '')
  const llevaMateriales = formData.get('lleva_materiales') === 'si' ? 'si' : 'no'
  const tipoMaterial = String(formData.get('tipo_material') ?? '').trim()
  const formaPago = String(formData.get('forma_pago') ?? '').trim()
  const conductor = String(formData.get('conductor') ?? '').trim()
  const chapaCamion = String(formData.get('chapa_camion') ?? '').trim()

  if (!cliente || !ubicacion || !fechaInicio || !fechaVencimiento || !precioText || !conductor || !chapaCamion) {
    throw new Error('Completá todos los campos obligatorios.')
  }

  if (!telefono) {
    throw new Error('Debe ingresar un número de teléfono.')
  }

  if (
    llevaMateriales === 'si' &&
    tipoMaterial !== 'arena_rio' &&
    tipoMaterial !== 'arena_gorda' &&
    tipoMaterial !== 'materiales_general'
  ) {
    throw new Error('Debe seleccionar un tipo de material.')
  }

  if (formaPago !== 'contado' && formaPago !== 'credito') {
    throw new Error('Debe seleccionar una forma de pago.')
  }

  const precioSemanal = Number(precioDigits)

  if (!/^\d+$/.test(precioDigits) || !Number.isInteger(precioSemanal) || precioSemanal <= 0) {
    throw new Error('El precio semanal debe ser un número entero mayor a cero.')
  }

  return {
    container_id: containerId,
    cliente,
    ubicacion_cliente: ubicacion,
    telefono,
    email: String(formData.get('email') ?? '').trim() || null,
    fecha_inicio: fechaInicio,
    fecha_vencimiento: fechaVencimiento,
    precio_semanal: precioSemanal,
    lleva_materiales: llevaMateriales,
    tipo_material: llevaMateriales === 'si' ? (tipoMaterial as TipoMaterial) : null,
    forma_pago: formaPago as FormaPago,
    conductor,
    chapa_camion: chapaCamion,
    observaciones: String(formData.get('observaciones') ?? '').trim() || null,
  }
}

function hideClienteSuggestions(container: HTMLElement, input: HTMLInputElement) {
  container.hidden = true
  container.innerHTML = ''
  input.setAttribute('aria-expanded', 'false')
}

function renderClienteSuggestions(
  container: HTMLElement,
  input: HTMLInputElement,
  clientes: Cliente[],
  onSelect: (cliente: Cliente) => void,
) {
  const visibleClientes = clientes.slice(0, 8)

  if (visibleClientes.length === 0) {
    hideClienteSuggestions(container, input)
    return
  }

  container.innerHTML = visibleClientes.map((cliente) => `
    <button
      class="cliente-suggestion"
      data-cliente-suggestion="${cliente.id}"
      type="button"
      role="option"
    >
      <strong>${escapeHtml(cliente.nombre)}</strong>
      <span>${escapeHtml(cliente.telefono)}</span>
      <small>${escapeHtml(cliente.ubicacion)}</small>
    </button>
  `).join('')
  container.hidden = false
  input.setAttribute('aria-expanded', 'true')

  container.querySelectorAll<HTMLButtonElement>('[data-cliente-suggestion]').forEach((button) => {
    button.addEventListener('click', () => {
      const clienteId = Number(button.dataset.clienteSuggestion)
      const cliente = visibleClientes.find((item) => item.id === clienteId)

      if (cliente) {
        onSelect(cliente)
      }
    })
  })
}

function bindClienteAutocomplete() {
  const clienteInput = document.querySelector<HTMLInputElement>('#clienteInput')
  const clienteIdInput = document.querySelector<HTMLInputElement>('#clienteIdInput')
  const ubicacionInput = document.querySelector<HTMLInputElement>('#ubicacionClienteInput')
  const telefonoInput = document.querySelector<HTMLInputElement>('#telefonoClienteInput')
  const emailInput = document.querySelector<HTMLInputElement>('#emailClienteInput')
  const suggestions = document.querySelector<HTMLElement>('#clienteSuggestions')

  if (
    !clienteInput ||
    !clienteIdInput ||
    !ubicacionInput ||
    !telefonoInput ||
    !emailInput ||
    !suggestions
  ) {
    return
  }

  let searchTimer: number | undefined
  let searchVersion = 0

  const selectCliente = (cliente: Cliente) => {
    clienteIdInput.value = String(cliente.id)
    clienteInput.value = cliente.nombre
    clienteInput.dataset.selectedName = cliente.nombre
    ubicacionInput.value = cliente.ubicacion
    telefonoInput.value = cliente.telefono
    emailInput.value = cliente.email ?? ''
    hideClienteSuggestions(suggestions, clienteInput)
  }

  const searchClientes = async () => {
    const searchText = clienteInput.value.trim()
    const currentVersion = ++searchVersion

    if (!searchText) {
      hideClienteSuggestions(suggestions, clienteInput)
      return
    }

    try {
      const clientes = await window.clientesApi.buscarClientes(searchText)

      if (currentVersion !== searchVersion || !suggestions.isConnected) {
        return
      }

      renderClienteSuggestions(suggestions, clienteInput, clientes, selectCliente)
    } catch {
      hideClienteSuggestions(suggestions, clienteInput)
    }
  }

  clienteInput.addEventListener('input', () => {
    if (clienteInput.value.trim() !== clienteInput.dataset.selectedName) {
      clienteIdInput.value = ''
      delete clienteInput.dataset.selectedName
    }

    window.clearTimeout(searchTimer)
    searchTimer = window.setTimeout(() => void searchClientes(), 180)
  })

  clienteInput.addEventListener('focus', () => {
    if (clienteInput.value.trim()) {
      void searchClientes()
    }
  })

  clienteInput.addEventListener('blur', () => {
    window.setTimeout(() => hideClienteSuggestions(suggestions, clienteInput), 150)
  })

  const initialName = clienteInput.value.trim()
  const initialPhone = telefonoInput.value.trim()

  if (initialName && initialPhone) {
    void window.clientesApi.buscarClientes(initialName).then((clientes) => {
      if (
        clienteInput.value.trim() !== initialName ||
        telefonoInput.value.trim() !== initialPhone
      ) {
        return
      }

      const matchingCliente = clientes.find((cliente) =>
        cliente.nombre.localeCompare(initialName, 'es', { sensitivity: 'base' }) === 0 &&
        cliente.telefono === initialPhone,
      )

      if (matchingCliente) {
        clienteIdInput.value = String(matchingCliente.id)
        clienteInput.dataset.selectedName = matchingCliente.nombre
      }
    }).catch(() => undefined)
  }
}

async function saveClienteFromRental(formData: FormData, payload: RentalFormPayload) {
  const clienteIdText = String(formData.get('cliente_id') ?? '').trim()
  const clienteId = Number(clienteIdText)

  await window.clientesApi.crearOActualizarCliente({
    id: Number.isInteger(clienteId) && clienteId > 0 ? clienteId : undefined,
    nombre: payload.cliente,
    ubicacion: payload.ubicacion_cliente,
    telefono: payload.telefono,
    email: payload.email,
  })
}

async function handleCreateContainer(event: SubmitEvent) {
  event.preventDefault()

  const form = event.currentTarget as HTMLFormElement
  const formData = new FormData(form)
  const codigo = String(formData.get('codigo') ?? '')
  const apto = formData.get('apto_para_alquiler')

  state.formError = ''
  state.savingContainer = true
  render()

  try {
    await window.containersApi.crearContainer(codigo, apto === 'no' ? 'no' : 'si')
    closeModal({ renderAfterClose: false })
    await refreshData()
  } catch (error) {
    state.formError = getUserErrorMessage(error, 'No se pudo crear el contenedor.')
    state.savingContainer = false
    render()
  }
}

async function handleCreateRental(event: SubmitEvent) {
  event.preventDefault()

  const container = getSelectedContainer()

  if (!container) {
    state.formError = 'Seleccioná un contenedor válido.'
    render()
    return
  }

  const form = event.currentTarget as HTMLFormElement
  const formData = new FormData(form)

  state.formError = ''
  state.savingRental = true
  render()

  try {
    const payload = validateRentalPayload(formData, container.id)
    await saveClienteFromRental(formData, payload)
    await window.alquileresApi.crearAlquiler(payload)
    closeModal({ renderAfterClose: false })
    await refreshData()
  } catch (error) {
    state.formError = getUserErrorMessage(error, 'No se pudo crear el alquiler.')
    state.savingRental = false
    render()
  }
}

async function handleEditRental(event: SubmitEvent) {
  event.preventDefault()

  const alquiler = getSelectedAlquiler()

  if (!alquiler) {
    state.formError = 'Seleccioná un alquiler válido.'
    render()
    return
  }

  const form = event.currentTarget as HTMLFormElement
  const formData = new FormData(form)

  state.formError = ''
  state.savingRental = true
  render()

  try {
    const payload = validateRentalPayload(formData, alquiler.container_id)
    await saveClienteFromRental(formData, payload)
    await window.alquileresApi.editarAlquiler(alquiler.id, payload)
    closeModal({ renderAfterClose: false })
    await refreshData()
  } catch (error) {
    state.formError = getUserErrorMessage(error, 'No se pudo editar el alquiler.')
    state.savingRental = false
    render()
  }
}

async function confirmRenewRental() {
  const alquiler = getSelectedAlquiler()

  if (!alquiler) {
    state.formError = 'Seleccioná un alquiler válido.'
    render()
    return
  }

  state.formError = ''
  state.savingRentalAction = true
  render()

  try {
    await window.alquileresApi.renovarAlquiler(alquiler.id)
    closeModal({ renderAfterClose: false })
    await refreshData()
  } catch (error) {
    state.formError = getUserErrorMessage(error, 'No se pudo renovar el alquiler.')
    state.savingRentalAction = false
    render()
  }
}

async function confirmFinishRental() {
  const alquiler = getSelectedAlquiler()

  if (!alquiler) {
    state.formError = 'Seleccioná un alquiler válido.'
    render()
    return
  }

  state.formError = ''
  state.savingRentalAction = true
  render()

  try {
    await window.alquileresApi.finalizarAlquiler(alquiler.id)
    closeModal({ renderAfterClose: false })
    await refreshData()
  } catch (error) {
    state.formError = getUserErrorMessage(error, 'No se pudo finalizar el alquiler.')
    state.savingRentalAction = false
    render()
  }
}

function openNewContainerModal() {
  state.modal = 'new-container'
  state.selectedContainerId = null
  state.selectedAlquilerId = null
  state.manageSearch = ''
  state.formError = ''
  state.savingContainer = false
  render()
}

function openManageContainersModal() {
  state.modal = 'manage-containers'
  state.selectedContainerId = null
  state.selectedAlquilerId = null
  state.formError = ''
  state.manageMessage = ''
  state.manageAction = null
  state.managingContainersAction = false
  render()
}

function requestDeleteContainer(containerId: number) {
  state.formError = ''
  state.manageMessage = ''
  state.manageAction = {
    type: 'delete',
    containerId,
    force: false,
  }
  state.modal = 'manage-container-confirm'
  render()
}

function requestToggleContainerApto(containerId: number) {
  const container = state.containers.find((item) => item.id === containerId)

  if (!container) {
    state.formError = 'El contenedor seleccionado ya no existe.'
    render()
    return
  }

  state.formError = ''
  state.manageMessage = ''
  state.manageAction = {
    type: 'change-apto',
    containerId,
    nextApto: container.apto_para_alquiler === 'si' ? 'no' : 'si',
  }
  state.modal = 'manage-container-confirm'
  render()
}

function cancelManageContainerAction() {
  state.manageAction = null
  state.managingContainersAction = false
  state.formError = ''
  state.modal = 'manage-containers'
  render()
}

function openRentModal(containerId: number) {
  state.modal = 'rent-container'
  state.selectedContainerId = containerId
  state.selectedAlquilerId = null
  state.formError = ''
  state.savingRental = false
  state.rentalDueDateEdited = false
  render()
}

function openRentalDetailModal(alquilerId: number) {
  state.modal = 'rental-detail'
  state.selectedContainerId = null
  state.selectedAlquilerId = alquilerId
  state.formError = ''
  render()
}

function openEditRentalModal(alquilerId: number) {
  state.modal = 'edit-rental'
  state.selectedContainerId = null
  state.selectedAlquilerId = alquilerId
  state.formError = ''
  state.savingRental = false
  render()
}

function openRenewRentalModal(alquilerId: number) {
  state.modal = 'renew-rental'
  state.selectedContainerId = null
  state.selectedAlquilerId = alquilerId
  state.formError = ''
  state.savingRentalAction = false
  render()
}

function openFinishRentalModal(alquilerId: number) {
  state.modal = 'finish-rental'
  state.selectedContainerId = null
  state.selectedAlquilerId = alquilerId
  state.formError = ''
  state.savingRentalAction = false
  render()
}

function closeModal(options: { renderAfterClose?: boolean } = {}) {
  state.modal = 'none'
  state.selectedContainerId = null
  state.selectedAlquilerId = null
  state.formError = ''
  state.savingContainer = false
  state.savingRental = false
  state.savingRentalAction = false
  state.rentalDueDateEdited = false
  state.manageAction = null
  state.managingContainersAction = false
  state.manageMessage = ''

  if (options.renderAfterClose !== false) {
    render()
  }
}

function renderSidebar() {
  return `
    <aside class="sidebar">
      <div class="brand">
        <img class="brand-logo" src="./images/logo-corralon-mito-isotipo.png" alt="Corralón Mito S.R.L." />
      </div>
      <nav class="nav">
        ${navItems.map((item) => `
          <button
            class="nav-item ${state.view === item.id ? 'active' : ''}"
            data-view="${item.id}"
            ${item.enabled ? '' : 'disabled'}
            type="button"
          >
            ${icon(item.icon)}
            <span>${item.label}</span>
          </button>
        `).join('')}
      </nav>
    </aside>
  `
}

function getAlertBadgeClass(alerta: Alerta) {
  return alerta.tipo === 'vencido' ? 'vencido' : 'por-vencer'
}

function getAlertTitle(alerta: Alerta) {
  return alerta.tipo === 'vencido' ? 'Alquiler vencido' : 'Alquiler por vencer'
}

function renderAlertItem(alerta: Alerta, compact = false) {
  const badgeClass = getAlertBadgeClass(alerta)

  return `
    <button
      class="alert-item ${compact ? 'compact' : ''} alert-item-${badgeClass}"
      data-alert-container="${alerta.container_id}"
      type="button"
    >
      <div class="alert-item-main">
        <span class="badge badge-${badgeClass}">${getAlertTitle(alerta)}</span>
        <strong>${escapeHtml(alerta.codigo_container)}</strong>
        <span>${escapeHtml(alerta.cliente)}</span>
      </div>
      <div class="alert-item-meta">
        <span>Vencimiento: ${formatDate(alerta.fecha_vencimiento)}</span>
        <strong>${getAlertDifferenceText(alerta)}</strong>
      </div>
    </button>
  `
}

function renderRecentAlerts() {
  const recentAlerts = state.alertas.slice(0, 5)

  return `
    <section class="dashboard-section">
      <div class="section-heading">
        <h2>Alertas recientes</h2>
        <span>${state.alertas.length}</span>
      </div>
      ${
        recentAlerts.length
          ? `<div class="alerts-list compact-list">${recentAlerts.map((alerta) => renderAlertItem(alerta, true)).join('')}</div>`
          : '<div class="empty-state small">No hay alquileres vencidos</div>'
      }
    </section>
  `
}

function renderDashboard() {
  const stats = getStats()
  const statCards: Array<{ key: StatKey; label: string; value: number; filter: ContainerFilter }> = [
    { key: 'disponibles', label: 'Disponibles', value: stats.disponibles, filter: 'disponibles' },
    { key: 'alquilados', label: 'Alquilados', value: stats.alquilados, filter: 'alquilados' },
    { key: 'noAptos', label: 'No aptos', value: stats.noAptos, filter: 'no-aptos' },
    { key: 'vencidos', label: 'Vencidos', value: stats.vencidos, filter: 'vencidos' },
  ]

  return `
    <section class="view-panel">
      <div class="page-heading">
        <div>
          <h1>Dashboard</h1>
        </div>
      </div>
      <div class="stats-grid">
        ${statCards.map((card) => `
          <button class="stat-card stat-${card.key}" data-filter="${card.filter}" type="button">
            <span>${card.label}</span>
            <strong>${card.value}</strong>
          </button>
        `).join('')}
      </div>
      ${renderRecentAlerts()}
    </section>
  `
}

function renderAlertasView() {
  const vencidos = getAlertasByTipo('vencido')

  return `
    <section class="view-panel">
      <div class="page-heading">
        <div>
          <h1>Alertas</h1>
        </div>
        <div class="alert-count alert-count-total">
          <span>Total</span>
          <strong>${state.alertas.length}</strong>
        </div>
      </div>
      <div class="alerts-overview">
        <div class="alert-count alert-count-vencido">
          <span>Vencidos</span>
          <strong>${vencidos.length}</strong>
        </div>
      </div>
      <div class="alerts-columns">
        <div class="alerts-list">
          ${vencidos.length ? vencidos.map((alerta) => renderAlertItem(alerta)).join('') : '<div class="empty-state small">Sin alertas vencidas</div>'}
        </div>
      </div>
    </section>
  `
}

function renderActions(row: ContainerTableRow) {
  if (row.status === 'no-apto') {
    return '<span class="action-label">No disponible</span>'
  }

  if (!row.alquiler && row.container.estado_alquiler === 'disponible' && row.container.apto_para_alquiler === 'si') {
    return `<button class="table-action primary" data-rent-container="${row.container.id}" type="button">Alquilar</button>`
  }

  if (!row.alquiler) {
    return '<span class="action-label">Sin alquiler</span>'
  }

  return `
    <div class="action-group">
      <button class="table-action" data-view-rental="${row.alquiler.id}" type="button">Ver</button>
      ${row.alquiler.estado === 'activo' || row.alquiler.estado === 'vencido' ? `<button class="table-action" data-edit-rental="${row.alquiler.id}" type="button">Editar</button>` : ''}
      <button class="table-action" data-renew-rental="${row.alquiler.id}" type="button">Renovar</button>
      <button class="table-action danger" data-finish-rental="${row.alquiler.id}" type="button">Finalizar</button>
    </div>
  `
}

function renderTable() {
  const rows = getFilteredRows()

  if (rows.length === 0) {
    return `
      <div class="empty-state">
        <strong>Sin resultados</strong>
      </div>
    `
  }

  return `
    <div class="table-shell">
      <table>
        <thead>
          <tr>
            <th>Contenedor</th>
            <th>Estado</th>
            <th>Cliente</th>
            <th>Vencimiento</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row) => `
            <tr class="${state.highlightedContainerId === row.container.id ? 'row-highlight' : ''}">
              <td><strong>${escapeHtml(row.container.codigo)}</strong></td>
              <td><span class="badge badge-${row.status}">${getStatusLabel(row.status)}</span></td>
              <td>${escapeHtml(row.alquiler?.cliente ?? '-')}</td>
              <td>${formatDate(row.alquiler?.fecha_vencimiento)}</td>
              <td>${renderActions(row)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `
}

function renderContainersView() {
  return `
    <section class="view-panel">
      <div class="page-heading toolbar-heading">
        <div>
          <h1>Contenedores y Alquileres</h1>
        </div>
        <div class="toolbar-actions">
          <button class="button secondary" id="manageContainersButton" type="button">
            ${icon('manage')}
            <span>Gestionar Contenedores</span>
          </button>
          <button class="button primary" id="newContainerButton" type="button">
            ${icon('plus')}
            <span>Nuevo Contenedor</span>
          </button>
        </div>
      </div>

      <div class="controls-row">
        <label class="search-field">
          ${icon('search')}
          <input id="searchInput" type="search" value="${escapeHtml(state.search)}" placeholder="Buscar por contenedor o cliente..." />
        </label>
        <div class="filter-tabs">
          ${filters.map((filter) => `
            <button
              class="filter-tab ${state.filter === filter.id ? 'active' : ''}"
              data-filter="${filter.id}"
              type="button"
            >
              ${filter.label}
            </button>
          `).join('')}
        </div>
      </div>

      ${renderTable()}
    </section>
  `
}

function renderManageContainersTable() {
  const containers = getManagedContainers()

  if (containers.length === 0) {
    return `
      <div class="empty-state small">
        <strong>Sin contenedores</strong>
      </div>
    `
  }

  return `
    <div class="table-shell manage-containers-table">
      <table>
        <thead>
          <tr>
            <th>Contenedor</th>
            <th>Estado alquiler</th>
            <th>Apto para alquiler</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          ${containers.map((container) => {
            const row = getContainerTableRow(container.id)
            const status = row?.status ?? (container.estado_alquiler === 'alquilado' ? 'alquilado' : 'disponible')
            const hasCurrentRental = Boolean(row?.alquiler)
            const canDelete = container.estado_alquiler === 'disponible' && !hasCurrentRental
            const canChangeApto = container.estado_alquiler === 'disponible' && !hasCurrentRental
            const nextAptoLabel = container.apto_para_alquiler === 'si' ? 'Marcar no apto' : 'Marcar apto'
            const blockedAptoMessage = 'No se puede cambiar mientras esta alquilado'
            const blockedDeleteMessage = 'No se puede eliminar mientras tiene un alquiler activo'

            return `
              <tr>
                <td><strong>${escapeHtml(container.codigo)}</strong></td>
                <td><span class="badge badge-${status}">${getStatusLabel(status)}</span></td>
                <td>
                  <span class="badge ${container.apto_para_alquiler === 'si' ? 'badge-disponible' : 'badge-no-apto'}">
                    ${container.apto_para_alquiler === 'si' ? 'Apto' : 'No apto'}
                  </span>
                </td>
                <td>
                  <div class="action-group">
                    <button
                      class="table-action"
                      data-change-container-apto="${container.id}"
                      type="button"
                      title="${canChangeApto ? nextAptoLabel : blockedAptoMessage}"
                      ${canChangeApto ? '' : 'disabled'}
                    >
                      ${nextAptoLabel}
                    </button>
                    <button
                      class="table-action danger"
                      data-delete-container="${container.id}"
                      type="button"
                      title="${canDelete ? 'Eliminar contenedor' : blockedDeleteMessage}"
                      ${canDelete ? '' : 'disabled'}
                    >
                      Eliminar
                    </button>
                    ${canChangeApto ? '' : `<span class="action-help">${blockedAptoMessage}</span>`}
                  </div>
                </td>
              </tr>
            `
          }).join('')}
        </tbody>
      </table>
    </div>
  `
}

function renderManageContainersModal() {
  return `
    <div class="modal modal-manage" role="dialog" aria-modal="true" aria-labelledby="manageContainersTitle">
      <div class="modal-header">
        <div>
          <h2 id="manageContainersTitle">Gestionar Contenedores</h2>
          <p class="modal-subtitle">Administrar aptitud y eliminacion de contenedores disponibles.</p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">x</span>
        </button>
      </div>
      <div class="manage-modal-body">
        <label class="search-field">
          ${icon('search')}
          <input
            id="manageContainersSearchInput"
            type="search"
            value="${escapeHtml(state.manageSearch)}"
            placeholder="Buscar por contenedor"
          />
        </label>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
        ${state.manageMessage ? `<div class="form-success">${escapeHtml(state.manageMessage)}</div>` : ''}
        ${renderManageContainersTable()}
      </div>
      <div class="modal-actions detail-actions">
        <button class="button primary" id="cancelModalButton" type="button">Cerrar</button>
      </div>
    </div>
  `
}

function renderManageContainerConfirmModal() {
  const action = state.manageAction

  if (!action) {
    return ''
  }

  const container = state.containers.find((item) => item.id === action.containerId)

  if (!container) {
    return ''
  }

  const isDelete = action.type === 'delete'
  const isForcedDelete = action.type === 'delete' && action.force
  const title = isDelete ? 'Eliminar contenedor' : 'Cambiar aptitud'
  const forcedDeleteNote = 'Solo se permite si el contenedor esta disponible.'
  const confirmLabel = isForcedDelete
    ? 'Eliminar de todos modos'
    : isDelete
    ? 'Eliminar contenedor'
    : 'Confirmar cambio'
  const processingLabel = isDelete ? 'Eliminando' : 'Procesando'
  const question = isDelete
    ? `¿Seguro que desea eliminar el contenedor ${container.codigo}?`
    : `¿Seguro que desea marcar el contenedor ${container.codigo} como ${action.nextApto === 'si' ? 'apto' : 'no apto'}?`
  const note = isDelete ? 'Esta acción no se puede deshacer.' : 'El cambio se aplicará al estado de aptitud del contenedor.'

  return `
    <div class="modal modal-confirm" role="dialog" aria-modal="true" aria-labelledby="manageContainerConfirmTitle">
      <div class="modal-header">
        <div>
          <h2 id="manageContainerConfirmTitle">${title}</h2>
          <p class="modal-subtitle">Contenedor: <strong>${escapeHtml(container.codigo)}</strong></p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">x</span>
        </button>
      </div>
      <div class="confirm-body">
        <div class="confirm-question">${escapeHtml(isForcedDelete ? FORCE_DELETE_CONTAINER_WARNING : question)}</div>
        <div class="confirm-note ${isDelete ? 'danger-note' : ''}">
          ${escapeHtml(isForcedDelete ? forcedDeleteNote : note)}
        </div>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
      </div>
      <div class="modal-actions confirm-actions">
        <button class="button secondary" id="cancelManageActionButton" type="button" ${state.managingContainersAction ? 'disabled' : ''}>
          Cancelar
        </button>
        <button
          class="button ${isDelete ? 'danger' : 'primary'}"
          id="confirmManageActionButton"
          type="button"
          ${state.managingContainersAction ? 'disabled' : ''}
        >
          ${state.managingContainersAction ? processingLabel : confirmLabel}
        </button>
      </div>
    </div>
  `
}

function getHistorialBadgeClass(tipo: HistorialTipo) {
  if (tipo.startsWith('container_')) {
    return 'container'
  }

  if (tipo === 'alquiler_renovado') {
    return 'renovacion'
  }

  if (tipo === 'alquiler_finalizado') {
    return 'finalizacion'
  }

  return 'alquiler'
}

function renderHistorialTable() {
  const rows = getFilteredHistorial()

  if (rows.length === 0) {
    return `
      <div class="empty-state">
        <strong>Sin movimientos de alquiler</strong>
      </div>
    `
  }

  return `
    <div class="table-shell historial-table">
      <table>
        <thead>
          <tr>
            <th>Fecha y hora</th>
            <th>Contenedor</th>
            <th>Cliente</th>
            <th>ACCION</th>
            <th>DESCRIPCION</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((item) => `
            <tr>
              <td>${formatDateTime(item.fecha)}</td>
              <td><strong>${escapeHtml(item.codigo_container ?? '-')}</strong></td>
              <td>${escapeHtml(item.cliente ?? '-')}</td>
              <td>
                <span class="history-badge history-badge-${getHistorialBadgeClass(item.tipo)}">
                  ${getHistorialActionLabel(item.tipo)}
                </span>
              </td>
              <td>${escapeHtml(formatVisibleContainerText(item.descripcion))}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `
}

function renderHistorialView() {
  return `
    <section class="view-panel">
      <div class="page-heading">
        <div>
          <h1>Historial</h1>
        </div>
      </div>

      <div class="historial-controls">
        <div class="controls-row">
          <label class="search-field">
            ${icon('search')}
            <input
              id="historialSearchInput"
              type="search"
              value="${escapeHtml(state.historialSearch)}"
              placeholder="Buscar por contenedor, cliente o descripción"
            />
          </label>
          <div class="historial-date-filters">
            <label class="date-field">
              <span>Desde</span>
              <input
                id="historialDesdeInput"
                type="date"
                value="${escapeHtml(state.historialDesde)}"
                ${state.historialHasta ? `max="${escapeHtml(state.historialHasta)}"` : ''}
              />
            </label>
            <label class="date-field">
              <span>Hasta</span>
              <input
                id="historialHastaInput"
                type="date"
                value="${escapeHtml(state.historialHasta)}"
                ${state.historialDesde ? `min="${escapeHtml(state.historialDesde)}"` : ''}
              />
            </label>
          </div>
        </div>
        <div class="filter-tabs historial-filter-tabs">
          ${historialFilters.map((filter) => `
            <button
              class="filter-tab ${state.historialFilter === filter.id ? 'active' : ''}"
              data-historial-filter="${filter.id}"
              type="button"
            >
              ${filter.label}
            </button>
          `).join('')}
        </div>
      </div>

      ${renderHistorialTable()}
    </section>
  `
}

function renderReporteTable(reporte: ReporteSemanal) {
  const movimientos = reporte.movimientos.filter((movimiento) =>
    movimiento.tipo === 'alquiler' || movimiento.tipo === 'devolucion',
  )

  if (movimientos.length === 0) {
    return `
      <div class="empty-state">
        <strong>Sin alquileres ni finalizaciones en esta semana</strong>
      </div>
    `
  }

  return `
    <div class="table-shell reporte-table">
      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Tipo</th>
            <th>Contenedor</th>
            <th>Cliente</th>
            <th>Descripcion</th>
            <th>Monto</th>
          </tr>
        </thead>
        <tbody>
          ${movimientos.map((movimiento) => `
            <tr>
              <td>${formatDateTime(movimiento.fecha)}</td>
              <td>
                <span class="history-badge history-badge-${movimiento.tipo}">
                  ${getReporteMovimientoLabel(movimiento.tipo)}
                </span>
              </td>
              <td><strong>${escapeHtml(movimiento.codigo_container ?? '-')}</strong></td>
              <td>${escapeHtml(movimiento.cliente ?? '-')}</td>
              <td>${escapeHtml(formatVisibleContainerText(movimiento.descripcion))}</td>
              <td>${movimiento.monto ? formatMoney(movimiento.monto) : '-'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `
}

function renderReporteView() {
  const reporte = state.reporte

  return `
    <section class="view-panel">
      <div class="page-heading toolbar-heading">
        <div>
          <h1>Reporte Semanal</h1>
        </div>
        <div class="toolbar-actions">
          <label class="date-field">
            <span>Fecha de referencia</span>
            <input id="reporteFechaInput" type="date" value="${escapeHtml(state.reporteFechaReferencia)}" />
          </label>
          <button class="button primary" id="exportReporteButton" type="button" ${state.exportingReporte || !reporte ? 'disabled' : ''}>
            <span>${state.exportingReporte ? 'Exportando' : 'Descargar Excel'}</span>
          </button>
        </div>
      </div>

      ${state.reporteError ? `<div class="app-error report-feedback">${escapeHtml(state.reporteError)}</div>` : ''}
      ${state.reporteMessage ? `<div class="app-success report-feedback">${escapeHtml(state.reporteMessage)}</div>` : ''}

      ${
        state.loadingReporte || !reporte
          ? '<div class="loading-state">Cargando reporte</div>'
          : `
            <div class="report-week">
              Semana: ${formatDate(reporte.semana_inicio)} al ${formatDate(reporte.semana_fin)}
            </div>
            <div class="report-stats-grid report-stats-grid-two">
              <div class="stat-card stat-alquilados">
                <span>Alquilados</span>
                <strong>${reporte.alquileres_creados}</strong>
              </div>
              <div class="stat-card stat-vencidos">
                <span>Finalizados</span>
                <strong>${reporte.devoluciones}</strong>
              </div>
            </div>
            ${renderReporteTable(reporte)}
          `
      }
    </section>
  `
}

function renderNewContainerModal() {
  return `
    <div class="modal modal-compact" role="dialog" aria-modal="true" aria-labelledby="newContainerTitle">
      <div class="modal-header">
        <h2 id="newContainerTitle">Nuevo Contenedor</h2>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <form id="newContainerForm" class="modal-form">
        <label>
          <span>Contenedor</span>
          <input name="codigo" type="text" autocomplete="off" required />
        </label>
        <label>
          <span>Apto para alquiler</span>
          <select name="apto_para_alquiler">
            <option value="si">Sí</option>
            <option value="no">No</option>
          </select>
        </label>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
        <div class="modal-actions">
          <button class="button secondary" id="cancelModalButton" type="button">Cancelar</button>
          <button class="button primary" type="submit" ${state.savingContainer ? 'disabled' : ''}>
            ${state.savingContainer ? 'Guardando' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  `
}

function renderRentModal() {
  const container = getSelectedContainer()

  if (!container) {
    return ''
  }

  const defaultStartDate = getDefaultStartDate()
  const defaultDueDate = getDefaultDueDate(defaultStartDate)

  return `
    <div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="rentContainerTitle">
      <div class="modal-header">
        <div>
          <h2 id="rentContainerTitle">Alquilar contenedor ${escapeHtml(container.codigo)}</h2>
          <p class="modal-subtitle">Contenedor seleccionado: <strong>${escapeHtml(container.codigo)}</strong></p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <form id="rentContainerForm" class="modal-form">
        <div class="form-grid">
          <div class="form-field cliente-field">
            <label for="clienteInput">Cliente *</label>
            <input
              id="clienteInput"
              name="cliente"
              type="text"
              autocomplete="off"
              aria-autocomplete="list"
              aria-controls="clienteSuggestions"
              aria-expanded="false"
              required
            />
            <input id="clienteIdInput" name="cliente_id" type="hidden" />
            <div
              id="clienteSuggestions"
              class="cliente-suggestions"
              role="listbox"
              hidden
            ></div>
          </div>
          <label>
            <span>Ubicación *</span>
            <input id="ubicacionClienteInput" name="ubicacion_cliente" type="text" autocomplete="off" required />
          </label>
          <label>
            <span>Teléfono *</span>
            <input id="telefonoClienteInput" name="telefono" type="tel" autocomplete="off" required />
          </label>
          <label>
            <span>Email</span>
            <input id="emailClienteInput" name="email" type="email" autocomplete="off" />
          </label>
          <label>
            <span>Fecha de inicio *</span>
            <input id="fechaInicioInput" name="fecha_inicio" type="date" value="${defaultStartDate}" required />
          </label>
          <label>
            <span>Fecha de vencimiento *</span>
            <input id="fechaVencimientoInput" name="fecha_vencimiento" type="date" value="${defaultDueDate}" required />
          </label>
          <label>
            <span>Precio semanal *</span>
            <input
              id="precioSemanalInput"
              name="precio_semanal"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              required
            />
          </label>
          <label>
            <span>Lleva materiales *</span>
            <select id="llevaMaterialesInput" name="lleva_materiales" required>
              <option value="no">No</option>
              <option value="si">Sí</option>
            </select>
          </label>
          <label id="tipoMaterialField" class="field-hidden">
            <span>Tipo de material *</span>
            <select id="tipoMaterialInput" name="tipo_material" disabled>
              <option value="">Seleccionar</option>
              <option value="arena_rio">Arena río</option>
              <option value="arena_gorda">Arena gorda</option>
              <option value="materiales_general">Materiales en general</option>
            </select>
          </label>
          <label>
            <span>Forma de pago *</span>
            <select name="forma_pago" required>
              <option value="contado">Contado</option>
              <option value="credito">Crédito</option>
            </select>
          </label>
          <label>
            <span>Conductor *</span>
            <input name="conductor" type="text" autocomplete="off" required />
          </label>
          <label>
            <span>Chapa del camión *</span>
            <input name="chapa_camion" type="text" autocomplete="off" required />
          </label>
          <label class="field-full">
            <span>Observaciones</span>
            <textarea name="observaciones" rows="3"></textarea>
          </label>
        </div>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
        <div class="modal-actions">
          <button class="button secondary" id="cancelModalButton" type="button">Cancelar</button>
          <button class="button primary" type="submit" ${state.savingRental ? 'disabled' : ''}>
            ${state.savingRental ? 'Guardando' : 'Confirmar alquiler'}
          </button>
        </div>
      </form>
    </div>
  `
}

function renderEditRentalModal() {
  const alquiler = getSelectedAlquiler()

  if (!alquiler || (alquiler.estado !== 'activo' && alquiler.estado !== 'vencido')) {
    return ''
  }

  const llevaMateriales = alquiler.lleva_materiales === 'si'

  return `
    <div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="editRentalTitle">
      <div class="modal-header">
        <div>
          <h2 id="editRentalTitle">Editar alquiler</h2>
          <p class="modal-subtitle">
            Contenedor: <strong>${escapeHtml(alquiler.codigo_container)}</strong>
            · Renovaciones: <strong>${alquiler.renovaciones}</strong>
          </p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <form id="editRentalForm" class="modal-form">
        <div class="form-grid">
          <div class="form-field cliente-field">
            <label for="clienteInput">Cliente *</label>
            <input
              id="clienteInput"
              name="cliente"
              type="text"
              value="${escapeHtml(alquiler.cliente)}"
              autocomplete="off"
              aria-autocomplete="list"
              aria-controls="clienteSuggestions"
              aria-expanded="false"
              required
            />
            <input id="clienteIdInput" name="cliente_id" type="hidden" />
            <div
              id="clienteSuggestions"
              class="cliente-suggestions"
              role="listbox"
              hidden
            ></div>
          </div>
          <label>
            <span>Ubicación *</span>
            <input id="ubicacionClienteInput" name="ubicacion_cliente" type="text" value="${escapeHtml(alquiler.ubicacion_cliente)}" autocomplete="off" required />
          </label>
          <label>
            <span>Teléfono *</span>
            <input id="telefonoClienteInput" name="telefono" type="tel" value="${escapeHtml(alquiler.telefono ?? '')}" autocomplete="off" required />
          </label>
          <label>
            <span>Email</span>
            <input id="emailClienteInput" name="email" type="email" value="${escapeHtml(alquiler.email ?? '')}" autocomplete="off" />
          </label>
          <label>
            <span>Fecha de inicio *</span>
            <input id="fechaInicioInput" name="fecha_inicio" type="date" value="${escapeHtml(getDatePart(alquiler.fecha_inicio))}" required />
          </label>
          <label>
            <span>Fecha de vencimiento *</span>
            <input id="fechaVencimientoInput" name="fecha_vencimiento" type="date" value="${escapeHtml(getDatePart(alquiler.fecha_vencimiento))}" required />
          </label>
          <label>
            <span>Precio semanal *</span>
            <input
              id="precioSemanalInput"
              name="precio_semanal"
              type="text"
              inputmode="numeric"
              value="${formatIntegerInputValue(String(alquiler.precio_semanal))}"
              autocomplete="off"
              required
            />
          </label>
          <label>
            <span>Lleva materiales *</span>
            <select id="llevaMaterialesInput" name="lleva_materiales" required>
              <option value="no" ${llevaMateriales ? '' : 'selected'}>No</option>
              <option value="si" ${llevaMateriales ? 'selected' : ''}>Sí</option>
            </select>
          </label>
          <label id="tipoMaterialField" class="${llevaMateriales ? '' : 'field-hidden'}">
            <span>Tipo de material *</span>
            <select id="tipoMaterialInput" name="tipo_material" ${llevaMateriales ? 'required' : 'disabled'}>
              <option value="">Seleccionar</option>
              <option value="arena_rio" ${alquiler.tipo_material === 'arena_rio' ? 'selected' : ''}>Arena río</option>
              <option value="arena_gorda" ${alquiler.tipo_material === 'arena_gorda' ? 'selected' : ''}>Arena gorda</option>
              <option value="materiales_general" ${alquiler.tipo_material === 'materiales_general' ? 'selected' : ''}>Materiales en general</option>
            </select>
          </label>
          <label>
            <span>Forma de pago *</span>
            <select name="forma_pago" required>
              <option value="contado" ${alquiler.forma_pago === 'contado' ? 'selected' : ''}>Contado</option>
              <option value="credito" ${alquiler.forma_pago === 'credito' ? 'selected' : ''}>Crédito</option>
            </select>
          </label>
          <label>
            <span>Conductor *</span>
            <input name="conductor" type="text" value="${escapeHtml(alquiler.conductor)}" autocomplete="off" required />
          </label>
          <label>
            <span>Chapa del camión *</span>
            <input name="chapa_camion" type="text" value="${escapeHtml(alquiler.chapa_camion)}" autocomplete="off" required />
          </label>
          <label class="field-full">
            <span>Observaciones</span>
            <textarea name="observaciones" rows="3">${escapeHtml(alquiler.observaciones ?? '')}</textarea>
          </label>
        </div>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
        <div class="modal-actions">
          <button class="button secondary" id="cancelModalButton" type="button">Cancelar</button>
          <button class="button primary" type="submit" ${state.savingRental ? 'disabled' : ''}>
            ${state.savingRental ? 'Guardando' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  `
}

function renderDetailItem(label: string, value: unknown) {
  return `
    <div class="detail-item">
      <span>${label}</span>
      <strong>${escapeHtml(value ?? '-')}</strong>
    </div>
  `
}

function renderRentalDetailModal() {
  const alquiler = getSelectedAlquiler()

  if (!alquiler) {
    return ''
  }

  return `
    <div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="rentalDetailTitle">
      <div class="modal-header">
        <div>
          <h2 id="rentalDetailTitle">Detalle de alquiler</h2>
          <p class="modal-subtitle">Contenedor: <strong>${escapeHtml(alquiler.codigo_container)}</strong></p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div class="detail-grid">
        ${renderDetailItem('Cliente', alquiler.cliente)}
        ${renderDetailItem('Ubicación', alquiler.ubicacion_cliente)}
        ${renderDetailItem('Teléfono', alquiler.telefono)}
        ${renderDetailItem('Email', alquiler.email)}
        ${renderDetailItem('Fecha inicio', formatDate(alquiler.fecha_inicio))}
        ${renderDetailItem('Fecha vencimiento', formatDate(alquiler.fecha_vencimiento))}
        ${renderDetailItem('Precio semanal', formatMoney(alquiler.precio_semanal))}
        ${renderDetailItem('Total acumulado', formatMoney(alquiler.total_acumulado))}
        ${renderDetailItem('Renovaciones', alquiler.renovaciones)}
        ${renderDetailItem('Lleva materiales', alquiler.lleva_materiales === 'si' ? 'Sí' : 'No')}
        ${alquiler.lleva_materiales === 'si' ? renderDetailItem('Tipo de material', formatTipoMaterial(alquiler.tipo_material)) : ''}
        ${renderDetailItem('Forma de pago', formatFormaPago(alquiler.forma_pago))}
        ${renderDetailItem('Conductor', alquiler.conductor)}
        ${renderDetailItem('Chapa camión', alquiler.chapa_camion)}
        <div class="detail-item detail-full">
          <span>Observaciones</span>
          <strong>${escapeHtml(alquiler.observaciones ?? '-')}</strong>
        </div>
      </div>
      <div class="modal-actions detail-actions">
        <button class="button primary" id="cancelModalButton" type="button">Cerrar</button>
      </div>
    </div>
  `
}

function renderRenewRentalModal() {
  const alquiler = getSelectedAlquiler()

  if (!alquiler) {
    return ''
  }

  const nuevoVencimiento = formatDate(addDaysToDateText(alquiler.fecha_vencimiento, 7))
  const nuevoTotal = alquiler.total_acumulado + alquiler.precio_semanal

  return `
    <div class="modal modal-confirm" role="dialog" aria-modal="true" aria-labelledby="renewRentalTitle">
      <div class="modal-header">
        <div>
          <h2 id="renewRentalTitle">Renovar alquiler</h2>
          <p class="modal-subtitle">Contenedor: <strong>${escapeHtml(alquiler.codigo_container)}</strong></p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div class="confirm-body">
        <div class="confirm-summary">
          ${renderDetailItem('Contenedor', alquiler.codigo_container)}
          ${renderDetailItem('Cliente', alquiler.cliente)}
          ${renderDetailItem('Vencimiento actual', formatDate(alquiler.fecha_vencimiento))}
          ${renderDetailItem('Nuevo vencimiento', nuevoVencimiento)}
          ${renderDetailItem('Total actual', formatMoney(alquiler.total_acumulado))}
          ${renderDetailItem('Nuevo total', formatMoney(nuevoTotal))}
        </div>
        <div class="confirm-note">
          Se sumarán 7 días al vencimiento y se agregará otra semana al total.
        </div>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
      </div>
      <div class="modal-actions confirm-actions">
        <button class="button secondary" id="cancelModalButton" type="button">Cancelar</button>
        <button class="button primary" id="confirmRenewalButton" type="button" ${state.savingRentalAction ? 'disabled' : ''}>
          ${state.savingRentalAction ? 'Renovando' : 'Confirmar renovación'}
        </button>
      </div>
    </div>
  `
}

function renderFinishRentalModal() {
  const alquiler = getSelectedAlquiler()

  if (!alquiler) {
    return ''
  }

  return `
    <div class="modal modal-confirm" role="dialog" aria-modal="true" aria-labelledby="finishRentalTitle">
      <div class="modal-header">
        <div>
          <h2 id="finishRentalTitle">Finalizar alquiler</h2>
          <p class="modal-subtitle">Contenedor: <strong>${escapeHtml(alquiler.codigo_container)}</strong></p>
        </div>
        <button class="icon-button" id="closeModalButton" type="button" aria-label="Cerrar">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div class="confirm-body">
        <div class="confirm-question">
          ¿Seguro que desea finalizar el alquiler del contenedor ${escapeHtml(alquiler.codigo_container)}?
        </div>
        <div class="confirm-summary">
          ${renderDetailItem('Cliente', alquiler.cliente)}
          ${renderDetailItem('Contenedor', alquiler.codigo_container)}
          ${renderDetailItem('Vencimiento', formatDate(alquiler.fecha_vencimiento))}
        </div>
        <div class="confirm-note danger-note">
          El contenedor volverá a estar disponible.
        </div>
        ${state.formError ? `<div class="form-error">${escapeHtml(state.formError)}</div>` : ''}
      </div>
      <div class="modal-actions confirm-actions">
        <button class="button secondary" id="cancelModalButton" type="button">Cancelar</button>
        <button class="button danger" id="confirmFinishButton" type="button" ${state.savingRentalAction ? 'disabled' : ''}>
          ${state.savingRentalAction ? 'Finalizando' : 'Finalizar alquiler'}
        </button>
      </div>
    </div>
  `
}

function renderModal() {
  if (state.modal === 'none') {
    return ''
  }

  const modalContent = {
    'new-container': renderNewContainerModal,
    'manage-containers': renderManageContainersModal,
    'manage-container-confirm': renderManageContainerConfirmModal,
    'rent-container': renderRentModal,
    'rental-detail': renderRentalDetailModal,
    'edit-rental': renderEditRentalModal,
    'renew-rental': renderRenewRentalModal,
    'finish-rental': renderFinishRentalModal,
    none: () => '',
  }[state.modal]()

  return `
    <div class="modal-backdrop" role="presentation">
      ${modalContent}
    </div>
  `
}

function renderContent() {
  if (state.loading) {
    return '<section class="view-panel"><div class="loading-state">Cargando</div></section>'
  }

  if (state.view === 'dashboard') {
    return renderDashboard()
  }

  if (state.view === 'alertas') {
    return renderAlertasView()
  }

  if (state.view === 'historial') {
    return renderHistorialView()
  }

  if (state.view === 'reporte') {
    return renderReporteView()
  }

  return renderContainersView()
}

function render() {
  app.innerHTML = `
    <div class="app-shell">
      ${renderSidebar()}
      <main class="main-content">
        ${state.error ? `<div class="app-error">${escapeHtml(state.error)}</div>` : ''}
        ${renderContent()}
      </main>
      ${renderModal()}
    </div>
  `

  bindEvents()
}

function bindEvents() {
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      const view = button.dataset.view

      if (view === 'dashboard' || view === 'containers' || view === 'alertas' || view === 'historial' || view === 'reporte') {
        setView(view)
      }
    })
  })

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter as ContainerFilter | undefined

      if (filter) {
        setFilter(filter)
      }
    })
  })

  document.querySelector<HTMLInputElement>('#searchInput')?.addEventListener('input', (event) => {
    const nextValue = (event.currentTarget as HTMLInputElement).value
    state.search = nextValue
    state.highlightedContainerId = null
    render()

    const searchInput = document.querySelector<HTMLInputElement>('#searchInput')
    searchInput?.focus()
    searchInput?.setSelectionRange(nextValue.length, nextValue.length)
  })

  document.querySelectorAll<HTMLButtonElement>('[data-historial-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.historialFilter as HistorialFilter | undefined

      if (filter) {
        state.historialFilter = filter
        render()
      }
    })
  })

  document.querySelector<HTMLInputElement>('#historialSearchInput')?.addEventListener('input', (event) => {
    const nextValue = (event.currentTarget as HTMLInputElement).value
    state.historialSearch = nextValue
    render()

    const searchInput = document.querySelector<HTMLInputElement>('#historialSearchInput')
    searchInput?.focus()
    searchInput?.setSelectionRange(nextValue.length, nextValue.length)
  })

  document.querySelector<HTMLInputElement>('#historialDesdeInput')?.addEventListener('change', (event) => {
    state.historialDesde = (event.currentTarget as HTMLInputElement).value
    render()
  })

  document.querySelector<HTMLInputElement>('#historialHastaInput')?.addEventListener('change', (event) => {
    state.historialHasta = (event.currentTarget as HTMLInputElement).value
    render()
  })

  document.querySelector<HTMLInputElement>('#reporteFechaInput')?.addEventListener('change', (event) => {
    const nextValue = (event.currentTarget as HTMLInputElement).value || getDefaultStartDate()
    state.reporteFechaReferencia = nextValue
    void loadReporte(nextValue)
  })

  document.querySelector<HTMLButtonElement>('#exportReporteButton')?.addEventListener('click', () => {
    void exportReporteSemanal()
  })

  document.querySelector<HTMLButtonElement>('#newContainerButton')?.addEventListener('click', openNewContainerModal)
  document.querySelector<HTMLButtonElement>('#manageContainersButton')?.addEventListener('click', openManageContainersModal)
  document.querySelector<HTMLInputElement>('#manageContainersSearchInput')?.addEventListener('input', (event) => {
    const nextValue = (event.currentTarget as HTMLInputElement).value
    state.manageSearch = nextValue
    render()

    const searchInput = document.querySelector<HTMLInputElement>('#manageContainersSearchInput')
    searchInput?.focus()
    searchInput?.setSelectionRange(nextValue.length, nextValue.length)
  })
  document.querySelectorAll<HTMLButtonElement>('[data-change-container-apto]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.changeContainerApto)

      if (Number.isInteger(id)) {
        requestToggleContainerApto(id)
      }
    })
  })
  document.querySelectorAll<HTMLButtonElement>('[data-delete-container]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.deleteContainer)

      if (Number.isInteger(id)) {
        requestDeleteContainer(id)
      }
    })
  })
  document.querySelector<HTMLButtonElement>('#cancelManageActionButton')?.addEventListener('click', cancelManageContainerAction)
  document.querySelector<HTMLButtonElement>('#confirmManageActionButton')?.addEventListener('click', () => {
    void confirmManageContainerAction()
  })
  document.querySelectorAll<HTMLButtonElement>('[data-alert-container]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.alertContainer)

      if (Number.isInteger(id)) {
        focusContainerFromAlert(id)
      }
    })
  })
  document.querySelector<HTMLButtonElement>('#closeModalButton')?.addEventListener('click', () => closeModal())
  document.querySelector<HTMLButtonElement>('#cancelModalButton')?.addEventListener('click', () => closeModal())
  document.querySelector<HTMLButtonElement>('#confirmRenewalButton')?.addEventListener('click', () => {
    void confirmRenewRental()
  })
  document.querySelector<HTMLButtonElement>('#confirmFinishButton')?.addEventListener('click', () => {
    void confirmFinishRental()
  })
  document.querySelector<HTMLFormElement>('#newContainerForm')?.addEventListener('submit', handleCreateContainer)
  document.querySelector<HTMLFormElement>('#rentContainerForm')?.addEventListener('submit', handleCreateRental)
  document.querySelector<HTMLFormElement>('#editRentalForm')?.addEventListener('submit', handleEditRental)
  bindClienteAutocomplete()

  const fechaInicioInput = document.querySelector<HTMLInputElement>('#fechaInicioInput')
  const fechaVencimientoInput = document.querySelector<HTMLInputElement>('#fechaVencimientoInput')
  const precioSemanalInput = document.querySelector<HTMLInputElement>('#precioSemanalInput')
  const llevaMaterialesInput = document.querySelector<HTMLSelectElement>('#llevaMaterialesInput')
  const tipoMaterialField = document.querySelector<HTMLElement>('#tipoMaterialField')
  const tipoMaterialInput = document.querySelector<HTMLSelectElement>('#tipoMaterialInput')

  const syncTipoMaterialField = () => {
    const muestraTipoMaterial = llevaMaterialesInput?.value === 'si'

    tipoMaterialField?.classList.toggle('field-hidden', !muestraTipoMaterial)

    if (tipoMaterialInput) {
      tipoMaterialInput.disabled = !muestraTipoMaterial
      tipoMaterialInput.required = muestraTipoMaterial

      if (!muestraTipoMaterial) {
        tipoMaterialInput.value = ''
      }
    }
  }

  syncTipoMaterialField()
  llevaMaterialesInput?.addEventListener('change', syncTipoMaterialField)

  precioSemanalInput?.addEventListener('keydown', (event) => {
    const allowsShortcut = event.ctrlKey || event.metaKey || event.altKey

    if (!allowsShortcut && event.key.length === 1 && !/^\d$/.test(event.key)) {
      event.preventDefault()
    }
  })

  precioSemanalInput?.addEventListener('paste', (event) => {
    const pastedText = event.clipboardData?.getData('text').trim() ?? ''

    if (!/^\d+$/.test(pastedText)) {
      event.preventDefault()
    }
  })

  precioSemanalInput?.addEventListener('input', () => {
    formatIntegerInput(precioSemanalInput)
  })

  fechaVencimientoInput?.addEventListener('input', () => {
    state.rentalDueDateEdited = true
  })

  fechaInicioInput?.addEventListener('input', () => {
    if (state.modal !== 'rent-container' || !fechaVencimientoInput || state.rentalDueDateEdited) {
      return
    }

    fechaVencimientoInput.value = getDefaultDueDate(fechaInicioInput.value)
  })

  document.querySelectorAll<HTMLButtonElement>('[data-rent-container]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.rentContainer)

      if (Number.isInteger(id)) {
        openRentModal(id)
      }
    })
  })

  document.querySelectorAll<HTMLButtonElement>('[data-renew-rental]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.renewRental)

      if (Number.isInteger(id)) {
        openRenewRentalModal(id)
      }
    })
  })

  document.querySelectorAll<HTMLButtonElement>('[data-edit-rental]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.editRental)

      if (Number.isInteger(id)) {
        openEditRentalModal(id)
      }
    })
  })

  document.querySelectorAll<HTMLButtonElement>('[data-finish-rental]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.finishRental)

      if (Number.isInteger(id)) {
        openFinishRentalModal(id)
      }
    })
  })

  document.querySelectorAll<HTMLButtonElement>('[data-view-rental]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.viewRental)

      if (Number.isInteger(id)) {
        openRentalDetailModal(id)
      }
    })
  })
}

render()
void loadData()
