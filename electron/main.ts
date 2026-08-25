import { app, BrowserWindow } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { closeDatabase, initDatabase, seedDatabase } from './database/database'
import { registerAlertaIpcHandlers } from './ipc/alertas'
import { registerAlquilerIpcHandlers } from './ipc/alquileres'
import { registerClienteIpcHandlers } from './ipc/clientes'
import { registerContainerIpcHandlers } from './ipc/containers'
import { registerHistorialIpcHandlers } from './ipc/historial'
import { registerReporteIpcHandlers } from './ipc/reportes'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

function getDatabaseDirectory() {
  return app.isPackaged
    ? app.getPath('userData')
    : path.join(process.env.APP_ROOT, 'electron', 'database')
}

function getAppIconPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'build', 'icon.png')
    : path.join(process.env.APP_ROOT, 'build', 'icon.png')
}

function createWindow() {
  win = new BrowserWindow({
    icon: getAppIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.on('before-quit', closeDatabase)

app.whenReady().then(() => {
  initDatabase(getDatabaseDirectory())

  if (!app.isPackaged) {
    seedDatabase()
  }

  registerAlertaIpcHandlers()
  registerAlquilerIpcHandlers()
  registerClienteIpcHandlers()
  registerContainerIpcHandlers()
  registerHistorialIpcHandlers()
  registerReporteIpcHandlers()
  createWindow()
})
