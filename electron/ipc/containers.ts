import { ipcMain } from 'electron'
import {
  buscarContainers,
  cambiarAptoContainer,
  crearContainer,
  eliminarContainer,
  eliminarContainerForzado,
  listarContainers,
} from '../database/containers'
import { containerChannels } from './containerChannels'

export function registerContainerIpcHandlers() {
  ipcMain.handle(containerChannels.listar, () => listarContainers())

  ipcMain.handle(containerChannels.crear, (_event, codigo: unknown, aptoParaAlquiler: unknown) =>
    crearContainer(codigo, aptoParaAlquiler),
  )

  ipcMain.handle(containerChannels.eliminar, (_event, id: unknown) => eliminarContainer(id))

  ipcMain.handle(containerChannels.eliminarForzado, (_event, id: unknown) => eliminarContainerForzado(id))

  ipcMain.handle(containerChannels.cambiarApto, (_event, id: unknown, aptoParaAlquiler: unknown) =>
    cambiarAptoContainer(id, aptoParaAlquiler),
  )

  ipcMain.handle(containerChannels.buscar, (_event, texto: unknown) => buscarContainers(texto))
}
