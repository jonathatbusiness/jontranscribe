import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, screen, shell } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { detectDependencies, installDependency, isWingetAvailable } from './dependency'
import { validateMedia, validateOutputDirectory } from './filesystem'
import { cancelTranscription, findConflicts, startTranscription, validateTranscriptionConfig, isTranscriptionActive } from './transcription'
import { detectModels } from './models'
import { detectCppModels, inspectCppModel, downloadCppModel, cancelCppDownload, deleteCppModel, modelById, isModelDownloadActive } from './cpp-models'
import { inspectTranslationModel, downloadTranslationModel, cancelTranslationModelDownload, deleteTranslationModel, isTranslationModelDownloadActive } from './translation-models'
import { getPreferences, setPreferences, getHistory, removeHistory, clearHistory } from './storage'
import { stat } from 'node:fs/promises'
import { inspectStorage, validateStorageDestination, changeStorage, isModelStorageBusy } from './model-storage'
import { detectDevices, latestVulkanDiagnostic } from './devices'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// +---- dist
// ? ? +-- index.html
// ? ?
// ? +-- dist-electron
// ? ? +-- main.js
// ? ? +-- preload.mjs
// ?
process.env.APP_ROOT = path.join(__dirname, '..')

// ?? Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  win = new BrowserWindow({
    width: Math.min(1100, width),
    height: Math.min(800, height),
    minWidth: Math.min(1100, width),
    minHeight: Math.min(800, height),
    resizable: true,
    maximizable: true,
    center: true,
    backgroundColor: '#111114',
    title: 'JonTranscribe',
    icon: path.join(process.env.VITE_PUBLIC, 'app-icon.png'),
    titleBarStyle: process.platform === 'win32' ? 'hidden' : 'default',
    titleBarOverlay: process.platform === 'win32' ? { color: '#111114', symbolColor: '#f5f5f7', height: 52 } : false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.setMenuBarVisibility(false)
  win.maximize()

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

app.setName('JonTranscribe')
app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark'
  Menu.setApplicationMenu(null)
  createWindow()
})

let detected: Awaited<ReturnType<typeof detectDependencies>> = []
function requireExecutable(id: 'python' | 'ffmpeg', value: unknown): string {
  const expected = detected.find(d => d.id === id && d.status === 'installed')?.executablePath
  if (!expected || typeof value !== 'string' || value !== expected) throw new Error('Execut?vel n?o autorizado. Verifique as depend?ncias novamente.')
  return expected
}
ipcMain.handle('dependencies:check', async (_event, includePython: unknown) => { detected = await detectDependencies(includePython === true); return detected })
ipcMain.handle('devices:list', async (_event, includePython: unknown) => { detected = await detectDependencies(includePython === true); const devices = await detectDevices(detected); return { devices, diagnostic: latestVulkanDiagnostic } })
ipcMain.handle('dependencies:capabilities', async () => ({ winget: await isWingetAvailable() }))
ipcMain.handle('dependencies:install', async (_event, id: unknown, pythonExecutable: unknown) => {
  if (id !== 'python' && id !== 'ffmpeg' && id !== 'whisper') throw new Error('Depend?ncia inv?lida.')
  if (id === 'whisper' && (typeof pythonExecutable !== 'string' || !pythonExecutable)) throw new Error('Interpretador Python inv?lido.')
  return installDependency(id as 'python' | 'ffmpeg' | 'whisper', id === 'whisper' ? requireExecutable('python', pythonExecutable) : undefined)
})
ipcMain.handle('dependencies:open-manual', async (_event, id: unknown) => {
  const urls: Record<'python' | 'ffmpeg' | 'whisper', string> = { python: 'https://www.python.org/downloads/', ffmpeg: 'https://ffmpeg.org/download.html', whisper: 'https://github.com/openai/whisper' }
  if (id !== 'python' && id !== 'ffmpeg' && id !== 'whisper') throw new Error('Depend?ncia inv?lida.')
  await shell.openExternal(urls[id])
})
ipcMain.handle('files:choose-media', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: '?udio e v?deo', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'mp4', 'mkv', 'mov', 'avi', 'webm'] }] })
  return result.canceled ? null : result.filePaths[0]
})
ipcMain.handle('files:choose-folder', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
  return result.canceled ? null : result.filePaths[0]
})
ipcMain.handle('files:validate-media', async (_event, filePath: unknown, ffmpegPath: unknown) => {
  if (typeof filePath !== 'string' || typeof ffmpegPath !== 'string') throw new Error('Caminho de arquivo inv?lido.')
  return validateMedia(filePath, requireExecutable('ffmpeg', ffmpegPath))
})
ipcMain.handle('files:validate-output', async (_event, directory: unknown) => {
  if (typeof directory !== 'string') throw new Error('Pasta inv?lida.')
  return validateOutputDirectory(directory)
})
ipcMain.handle('transcription:conflicts', async (_event, config: unknown) => findConflicts(validateTranscriptionConfig(config)))
ipcMain.handle('transcription:start', async (event, jobId: unknown, config: unknown) => {
  if (typeof jobId !== 'string') throw new Error('Identificador de transcri??o inv?lido.')
  const validatedConfig = validateTranscriptionConfig(config)
  if (validatedConfig.task === 'translate') {
    const translationModel = await inspectTranslationModel(true)
    if (translationModel.status !== 'available') throw new Error('Para traduzir, instale e verifique o modelo de tradu??o multil?ngue.')
  }
  const preferences = await getPreferences()
  const requested = validatedConfig.selectionId || validatedConfig.backendId
  if ((validatedConfig.backendId === 'python-cpu' || requested === 'python-cpu') && (validatedConfig.task !== 'transcribe' || !preferences.experimentalPython || requested === 'auto')) throw new Error('Python exige sele??o expl?cita, recurso experimental habilitado e tarefa Transcrever.')
  const previous = detected
  detected = await detectDependencies(preferences.experimentalPython && requested === 'python-cpu')
  const devices = await detectDevices(detected)
  const selected = requested === 'auto'
    ? devices.find(d => d.id === 'cpp-vulkan-default' && d.available) || devices.find(d => d.id === 'cpp-cpu' && d.available)
    : devices.find(d => d.id === requested && d.available)
  if (!selected || (requested !== 'auto' && validatedConfig.backendId !== selected.backendId)) throw new Error('Dispositivo selecionado indispon?vel. Verifique os dispositivos novamente.')
  if (selected.backendId === 'python-cpu') {
    const before = previous.find(d => d.id === 'python')?.executablePath
    const current = detected.find(d => d.id === 'python')?.executablePath
    if (!before || before !== current) throw new Error('Interpretador Python alterado. Verifique as depend?ncias novamente.')
    requireExecutable('python', validatedConfig.pythonExecutable)
  }
  requireExecutable('ffmpeg', validatedConfig.ffmpegPath)
  const resolved = validateTranscriptionConfig({ ...validatedConfig, backendId: selected.backendId, deviceIndex: selected.deviceIndex, pythonExecutable: selected.backendId === 'python-cpu' ? validatedConfig.pythonExecutable : undefined })
  const sender = event.sender
  return startTranscription(jobId, sender.id, resolved, update => { if (!sender.isDestroyed()) sender.send('transcription:status', update) }, selected.name)
})
ipcMain.handle('transcription:cancel', (event, jobId: unknown) => typeof jobId === 'string' ? cancelTranscription(jobId, event.sender.id) : false)
ipcMain.handle('models:detect', async (_event, backendId: unknown, pythonExecutable: unknown) => {
  if (backendId !== 'cpp-cpu' && backendId !== 'cpp-vulkan' && backendId !== 'python-cpu') throw new Error('Backend inv?lido.')
  if (backendId === 'python-cpu') return detectModels(requireExecutable('python', pythonExecutable))
  if (detected.find(d => d.id === backendId)?.status !== 'installed') throw new Error('Backend Whisper.cpp indispon?vel.')
  return detectCppModels()
})
ipcMain.handle('settings:get', getPreferences)
ipcMain.handle('settings:save', (_event, value: unknown) => setPreferences(value))
ipcMain.handle('models:storage:inspect', inspectStorage)
ipcMain.handle('models:storage:choose', async () => { const result=await dialog.showOpenDialog({properties:['openDirectory','createDirectory']});return result.canceled?null:result.filePaths[0] })
ipcMain.handle('models:storage:validate', (_event,directory:unknown) => { if(typeof directory!=='string')throw Error('Pasta inválida.');return validateStorageDestination(directory) })
ipcMain.handle('models:storage:change', async (event,directory:unknown,mode:unknown) => { if(typeof directory!=='string'||(mode!=='move'&&mode!=='use'))throw Error('Opção de armazenamento inválida.');if(isModelStorageBusy())throw Error('Aguarde as tarefas com modelos terminarem.');const controller=new AbortController();storageTransfers.set(event.sender.id,controller);try{return await changeStorage(directory,mode,controller.signal,p=>{if(!event.sender.isDestroyed())event.sender.send('models:storage:progress',p)})}finally{storageTransfers.delete(event.sender.id)} })
ipcMain.handle('models:storage:cancel',event=>storageTransfers.get(event.sender.id)?.abort()||false)
ipcMain.handle('models:storage:open',async()=>{const error=await shell.openPath(await (await import('./cpp-paths')).modelsBasePath());if(error)throw Error(error)})
const storageTransfers=new Map<number,AbortController>()
ipcMain.handle('history:list', getHistory)
ipcMain.handle('history:remove', (_event, id: unknown) => { if(typeof id!=='string'||!id)throw Error('Registro inv?lido.');return removeHistory(id) })
ipcMain.handle('history:clear', clearHistory)
ipcMain.handle('models:list', () => detectCppModels())
ipcMain.handle('models:verify', (_event, id: unknown) => { if(typeof id!=='string')throw Error('Modelo inv?lido.');return inspectCppModel(id,true) })
ipcMain.handle('models:download', (event, id: unknown) => { if(typeof id!=='string')throw Error('Modelo inv?lido.');modelById(id);if(isTranscriptionActive()||isTranslationModelDownloadActive())throw Error('Outra tarefa est? em andamento.');return downloadCppModel(id,event.sender.id,update=>{if(!event.sender.isDestroyed())event.sender.send('models:progress',update)}) })
ipcMain.handle('models:cancel', (event, id: unknown) => typeof id==='string'&&cancelCppDownload(id,event.sender.id))
ipcMain.handle('models:delete', async (_event, id: unknown) => { if(typeof id!=='string')throw Error('Modelo inv?lido.');if(isTranscriptionActive())throw Error('Transcri??o em andamento.');return deleteCppModel(id) })
ipcMain.handle('models:translation:get', (_event, verify: unknown) => inspectTranslationModel(verify === true))
ipcMain.handle('models:translation:download', (event) => {
  if (isTranscriptionActive() || isModelDownloadActive()) throw Error('Aguarde a tarefa atual terminar antes de baixar o modelo.')
  return downloadTranslationModel(event.sender.id, update => { if (!event.sender.isDestroyed()) event.sender.send('models:translation:progress', update) })
})
ipcMain.handle('models:translation:cancel', (event) => cancelTranslationModelDownload(event.sender.id))
ipcMain.handle('models:translation:delete', async () => {
  if (isTranscriptionActive() || isTranslationModelDownloadActive()) throw Error('N?o ? poss?vel excluir o modelo durante uma tarefa ativa.')
  return deleteTranslationModel()
})
async function authorizedFile(value: unknown) {
  if(typeof value!=='string'||!path.isAbsolute(value))throw Error('Arquivo inv?lido.')
  const entries=await getHistory()
  if(!entries.some(entry=>entry.files.includes(value)))throw Error('Arquivo n?o registrado no hist?rico.')
  try { if(!(await stat(value)).isFile())throw Error('Arquivo indispon?vel.') } catch { throw Error('Arquivo movido ou exclu?do.') }
  return value
}
ipcMain.handle('files:open-export', async (_event, file: unknown) => { const target=await authorizedFile(file);const result=await shell.openPath(target);if(result)throw Error(result) })
ipcMain.handle('files:show-export', async (_event, file: unknown) => { const target=await authorizedFile(file);shell.showItemInFolder(target) })
ipcMain.handle('app:version', () => ({app:app.getVersion(),whisperCpp:'1.9.6'}))
ipcMain.handle('app:third-party-notices', async () => {
  const notices = app.isPackaged
    ? path.join(process.resourcesPath, 'licenses', 'THIRD_PARTY_NOTICES.md')
    : path.join(process.env.APP_ROOT || app.getAppPath(), 'THIRD_PARTY_NOTICES.md')
  const error = await shell.openPath(notices)
  if (error) throw new Error(error)
})
