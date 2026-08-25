import { ipcRenderer, contextBridge } from 'electron'
import { alertaChannels } from './ipc/alertaChannels'
import { alquilerChannels } from './ipc/alquilerChannels'
import { clienteChannels } from './ipc/clienteChannels'
import { containerChannels } from './ipc/containerChannels'
import { historialChannels } from './ipc/historialChannels'
import { reporteChannels } from './ipc/reporteChannels'

contextBridge.exposeInMainWorld('alertasApi', {
  listarAlertas() {
    return ipcRenderer.invoke(alertaChannels.listar)
  },
})

contextBridge.exposeInMainWorld('alquileresApi', {
  listarAlquileresActivos() {
    return ipcRenderer.invoke(alquilerChannels.listarActivos)
  },
  crearAlquiler(data: unknown) {
    return ipcRenderer.invoke(alquilerChannels.crear, data)
  },
  editarAlquiler(alquilerId: number, data: unknown) {
    return ipcRenderer.invoke(alquilerChannels.editar, alquilerId, data)
  },
  renovarAlquiler(alquilerId: number) {
    return ipcRenderer.invoke(alquilerChannels.renovar, alquilerId)
  },
  finalizarAlquiler(alquilerId: number) {
    return ipcRenderer.invoke(alquilerChannels.finalizar, alquilerId)
  },
  obtenerAlquilerPorContainer(containerId: number) {
    return ipcRenderer.invoke(alquilerChannels.obtenerPorContainer, containerId)
  },
  actualizarEstadosVencidos() {
    return ipcRenderer.invoke(alquilerChannels.actualizarVencidos)
  },
})

contextBridge.exposeInMainWorld('clientesApi', {
  listarClientes() {
    return ipcRenderer.invoke(clienteChannels.listar)
  },
  buscarClientes(texto: string) {
    return ipcRenderer.invoke(clienteChannels.buscar, texto)
  },
  crearOActualizarCliente(data: unknown) {
    return ipcRenderer.invoke(clienteChannels.guardar, data)
  },
  obtenerClientePorId(id: number) {
    return ipcRenderer.invoke(clienteChannels.obtenerPorId, id)
  },
})

contextBridge.exposeInMainWorld('containersApi', {
  listarContainers() {
    return ipcRenderer.invoke(containerChannels.listar)
  },
  crearContainer(codigo: string, aptoParaAlquiler: 'si' | 'no') {
    return ipcRenderer.invoke(containerChannels.crear, codigo, aptoParaAlquiler)
  },
  eliminarContainer(id: number) {
    return ipcRenderer.invoke(containerChannels.eliminar, id)
  },
  eliminarContainerForzado(id: number) {
    return ipcRenderer.invoke(containerChannels.eliminarForzado, id)
  },
  cambiarAptoContainer(id: number, aptoParaAlquiler: 'si' | 'no') {
    return ipcRenderer.invoke(containerChannels.cambiarApto, id, aptoParaAlquiler)
  },
  buscarContainers(texto: string) {
    return ipcRenderer.invoke(containerChannels.buscar, texto)
  },
})

contextBridge.exposeInMainWorld('historialApi', {
  listarHistorial() {
    return ipcRenderer.invoke(historialChannels.listar)
  },
})

contextBridge.exposeInMainWorld('reportesApi', {
  obtenerReporteSemanal(fechaReferencia: string) {
    return ipcRenderer.invoke(reporteChannels.obtenerSemanal, fechaReferencia)
  },
  exportarReporteSemanal(fechaReferencia: string) {
    return ipcRenderer.invoke(reporteChannels.exportarSemanal, fechaReferencia)
  },
})

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args
    return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args
    return ipcRenderer.off(channel, ...omit)
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },

  // You can expose other APTs you need here.
  // ...
})
