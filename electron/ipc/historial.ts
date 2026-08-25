import { ipcMain } from 'electron'
import { listarHistorial } from '../database/historial'
import { historialChannels } from './historialChannels'

export function registerHistorialIpcHandlers() {
  ipcMain.handle(historialChannels.listar, () => listarHistorial())
}
