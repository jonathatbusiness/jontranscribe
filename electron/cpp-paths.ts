import { app } from 'electron'
import path from 'node:path'
import type { BackendId } from '../shared/transcription'
import { getPreferences } from './storage'

const localBase = () => path.join(process.env.APP_ROOT || app.getAppPath(), '.local')
const resourceBase = () => app.isPackaged ? process.resourcesPath : localBase()
const cppBase = () => path.join(resourceBase(), 'whisper-cpp')
export const modelsBasePath = async () => (await getPreferences()).modelsDirectory || path.join(app.getPath('userData'), 'models')
export const translationModelPath = async () => path.join(await modelsBasePath(), 'translation', 'm2m100-418m-int8')
export const translationExecutablePath = () => path.join(resourceBase(), 'translation', 'bin', 'jontranslate.exe')
export const ffmpegPath = () => path.join(resourceBase(), 'ffmpeg', 'bin', 'ffmpeg.exe')
export const cppLegacyModelPath = (id: string) => path.join(localBase(), 'whisper-cpp', 'models', `ggml-${id}.bin`)
export const cppUserModelPath = async (id: string) => path.join(await modelsBasePath(), 'whisper-cpp', `ggml-${id}.bin`)
export const vulkanInfoPath = () => path.join(cppBase(), 'tools', 'vulkaninfo', 'vulkaninfoSDK.exe')
export const cppExecutablePath = (backend: Extract<BackendId, 'cpp-cpu' | 'cpp-vulkan'>) =>
  path.join(cppBase(), 'bin', backend === 'cpp-cpu' ? 'cpu' : 'vulkan', 'whisper-cli.exe')
