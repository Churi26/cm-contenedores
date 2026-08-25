import { dialog, ipcMain } from 'electron'
import { exportarReporteExcel, obtenerReporteSemanal } from '../database/reportes'
import { reporteChannels } from './reporteChannels'

export function registerReporteIpcHandlers() {
  ipcMain.handle(reporteChannels.obtenerSemanal, (_event, fechaReferencia: unknown) =>
    obtenerReporteSemanal(fechaReferencia),
  )

  ipcMain.handle(reporteChannels.exportarSemanal, async (_event, fechaReferencia: unknown) => {
    try {
      const reporte = obtenerReporteSemanal(fechaReferencia)
      const suggestedFileName = `reporte-semanal-${reporte.semana_inicio}-a-${reporte.semana_fin}.xlsx`
      const result = await dialog.showSaveDialog({
        title: 'Guardar reporte semanal',
        buttonLabel: 'Guardar Excel',
        defaultPath: suggestedFileName,
        filters: [{ name: 'Excel', extensions: ['xlsx'] }],
      })

      if (result.canceled || !result.filePath) {
        return {
          ok: false,
          canceled: true,
          error: 'Exportacion cancelada.',
        }
      }

      const filePath = result.filePath.toLowerCase().endsWith('.xlsx')
        ? result.filePath
        : `${result.filePath}.xlsx`

      try {
        await exportarReporteExcel(reporte, filePath)
      } catch (error) {
        return {
          ok: false,
          canceled: false,
          error: `No se pudo guardar el Excel en ${filePath}. ${
            error instanceof Error ? error.message : 'Error desconocido.'
          }`,
        }
      }

      return {
        ok: true,
        filePath,
      }
    } catch (error) {
      return {
        ok: false,
        canceled: false,
        error: error instanceof Error ? error.message : 'No se pudo exportar el reporte.',
      }
    }
  })
}
