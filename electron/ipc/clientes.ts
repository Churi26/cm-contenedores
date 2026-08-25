import { ipcMain } from 'electron'
import {
  buscarClientes,
  crearOActualizarCliente,
  listarClientes,
  obtenerClientePorId,
} from '../database/clientes'
import { clienteChannels } from './clienteChannels'

export function registerClienteIpcHandlers() {
  ipcMain.handle(clienteChannels.listar, () => listarClientes())

  ipcMain.handle(clienteChannels.buscar, (_event, texto: unknown) => buscarClientes(texto))

  ipcMain.handle(clienteChannels.guardar, (_event, data: unknown) =>
    crearOActualizarCliente(data),
  )

  ipcMain.handle(clienteChannels.obtenerPorId, (_event, id: unknown) =>
    obtenerClientePorId(id),
  )
}
