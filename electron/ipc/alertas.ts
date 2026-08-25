import { ipcMain } from 'electron'
import { listarAlertas } from '../database/alertas'
import { alertaChannels } from './alertaChannels'

export function registerAlertaIpcHandlers() {
  ipcMain.handle(alertaChannels.listar, () => listarAlertas())
}
