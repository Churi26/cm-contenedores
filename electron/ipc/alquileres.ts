import { ipcMain } from 'electron'
import {
  actualizarEstadosVencidos,
  crearAlquiler,
  editarAlquiler,
  finalizarAlquiler,
  listarAlquileresActivos,
  obtenerAlquilerPorContainer,
  renovarAlquiler,
} from '../database/alquileres'
import { alquilerChannels } from './alquilerChannels'

export function registerAlquilerIpcHandlers() {
  ipcMain.handle(alquilerChannels.listarActivos, () => listarAlquileresActivos())

  ipcMain.handle(alquilerChannels.crear, (_event, data: unknown) => crearAlquiler(data))

  ipcMain.handle(alquilerChannels.editar, (_event, alquilerId: unknown, data: unknown) =>
    editarAlquiler(alquilerId, data),
  )

  ipcMain.handle(alquilerChannels.renovar, (_event, alquilerId: unknown) =>
    renovarAlquiler(alquilerId),
  )

  ipcMain.handle(alquilerChannels.finalizar, (_event, alquilerId: unknown) =>
    finalizarAlquiler(alquilerId),
  )

  ipcMain.handle(alquilerChannels.obtenerPorContainer, (_event, containerId: unknown) =>
    obtenerAlquilerPorContainer(containerId),
  )

  ipcMain.handle(alquilerChannels.actualizarVencidos, () => actualizarEstadosVencidos())
}
