import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFile, rename, mkdir, writeFile, copyFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import type { BackendId, HistoryEntry, UserPreferences } from '../shared/transcription'
import { isInterfaceLanguage } from '../shared/transcription'
import { translatableLanguages, transcribableLanguages } from '../shared/languages'
import { catalog } from './cpp-models'

const backends: BackendId[] = ['cpp-cpu', 'cpp-vulkan', 'python-cpu']
const formats = ['txt', 'srt', 'vtt', 'json', 'tsv']
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v))
const string = (v: unknown, fallback: string) => typeof v === 'string' && v.trim() ? v : fallback
const defaults = (): UserPreferences => ({ schemaVersion: 2, interfaceLanguage: 'en', language: 'auto', targetLanguage: 'en', task: 'transcribe', deviceId: 'auto', modelsByBackend: { 'cpp-cpu': 'small', 'cpp-vulkan': 'small', 'python-cpu': 'small' }, formatsByBackend: { 'cpp-cpu': ['txt'], 'cpp-vulkan': ['txt'], 'python-cpu': ['txt'] }, outputDirectory: app.getPath('downloads'), modelsDirectory: path.join(app.getPath('userData'),'models'), experimentalPython: false })
let queue = Promise.resolve()
const pendingBackup = new Set<string>()
function serialize<T>(action: () => Promise<T>): Promise<T> { const next = queue.then(action, action); queue = next.then(() => undefined, () => undefined); return next }
async function load(file: string): Promise<unknown> {
  try { return JSON.parse(await readFile(file, 'utf8')) }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    try { await copyFile(file, `${file}.corrupt-${Date.now()}`);pendingBackup.delete(file) } catch { pendingBackup.add(file) }
    return null
  }
}
async function save(file: string, data: unknown) {
  await mkdir(path.dirname(file), { recursive: true })
  if(pendingBackup.has(file)){await copyFile(file,`${file}.corrupt-${Date.now()}`);pendingBackup.delete(file)}
  const temp = `${file}.${randomUUID()}.tmp`
  try { await writeFile(temp, JSON.stringify(data, null, 2), { flag: 'wx' }); await rename(temp, file) }
  finally { await unlink(temp).catch(() => undefined) }
}
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')
const historyFile = () => path.join(app.getPath('userData'), 'history.json')
export async function getPreferences(): Promise<UserPreferences> {
  const raw = await load(settingsFile())
  const base = defaults()
  if (!plain(raw) || (raw.schemaVersion !== undefined && raw.schemaVersion !== 1 && raw.schemaVersion !== 2)) return base
  const models = plain(raw.modelsByBackend) ? raw.modelsByBackend : {}
  const savedFormats = plain(raw.formatsByBackend) ? raw.formatsByBackend : {}
  for (const id of backends) {
    const model = models[id]
    if (typeof model === 'string' && /^[a-z0-9.-]+$/i.test(model) && (id==='python-cpu'||catalog.some(m=>m.id===model))) base.modelsByBackend[id] = model
    const list = savedFormats[id]
    if (Array.isArray(list)) {
      const valid = list.filter((x): x is string => typeof x === 'string' && formats.includes(x) && (id === 'python-cpu' || x !== 'tsv'))
      if (valid.length) base.formatsByBackend[id] = [...new Set(valid)]
    }
  }
  const experimentalPython = raw.experimentalPython === true
  const savedDevice = string(raw.deviceId, 'auto')
  const savedLanguage = typeof raw.language === 'string' ? raw.language : ''
  const legacyLanguage = ({ Portuguese: 'pt', English: 'en', Spanish: 'es' } as Record<string, string>)[savedLanguage]
  const language = legacyLanguage || savedLanguage
  const savedTarget = string(raw.targetLanguage, 'en')
  base.modelsDirectory = typeof raw.modelsDirectory === 'string' && path.isAbsolute(raw.modelsDirectory) ? raw.modelsDirectory : base.modelsDirectory
  const migrated: UserPreferences = { ...base, interfaceLanguage: isInterfaceLanguage(raw.interfaceLanguage) ? raw.interfaceLanguage : 'en', language: language === 'auto' || transcribableLanguages.some(item => item.id === language) ? language : base.language, targetLanguage: translatableLanguages.some(item => item.id === savedTarget) ? savedTarget : base.targetLanguage, task: raw.task === 'translate' ? 'translate' : 'transcribe', deviceId: savedDevice === 'python-cpu' && !experimentalPython ? 'auto' : savedDevice, outputDirectory: typeof raw.outputDirectory === 'string' && path.isAbsolute(raw.outputDirectory) ? raw.outputDirectory : base.outputDirectory, experimentalPython }
  return migrated
}
export async function setPreferences(value: unknown): Promise<UserPreferences> {
  if (!plain(value) || (value.schemaVersion !== 1 && value.schemaVersion !== 2)) throw Error('Preferências inválidas.')
  const safe = await getPreferences()
  if (value.interfaceLanguage !== undefined) {
    if (!isInterfaceLanguage(value.interfaceLanguage)) throw Error('Idioma da interface inválido.')
    safe.interfaceLanguage = value.interfaceLanguage
  }
  const sourceValid = value.language === 'auto' || (typeof value.language === 'string' && transcribableLanguages.some(item => item.id === value.language))
  const targetLanguage = typeof value.targetLanguage === 'string' ? value.targetLanguage : 'en'
  if (!sourceValid || !translatableLanguages.some(item => item.id === targetLanguage) || !['transcribe','translate'].includes(value.task as string) || typeof value.deviceId !== 'string' || typeof value.outputDirectory !== 'string' || !path.isAbsolute(value.outputDirectory) || !plain(value.modelsByBackend) || !plain(value.formatsByBackend)) throw Error('Preferências inválidas.')
  safe.schemaVersion = 2; safe.language = value.language as string; safe.targetLanguage = targetLanguage; safe.task = value.task as UserPreferences['task']; safe.deviceId = value.deviceId; safe.outputDirectory = value.outputDirectory
  if (value.modelsDirectory !== undefined) { if (typeof value.modelsDirectory !== 'string' || !path.isAbsolute(value.modelsDirectory)) throw Error('Pasta de modelos inválida.'); safe.modelsDirectory = value.modelsDirectory }
  safe.experimentalPython = value.experimentalPython === true
  if (safe.deviceId === 'python-cpu' && !safe.experimentalPython) safe.deviceId = 'auto'
  for (const id of backends) {
    const model = value.modelsByBackend[id], list = value.formatsByBackend[id]
    if (model !== undefined) { if (typeof model !== 'string' || !/^[a-z0-9.-]+$/i.test(model) || (id!=='python-cpu'&&!catalog.some(m=>m.id===model))) throw Error('Modelo inválido.'); safe.modelsByBackend[id] = model }
    if (list !== undefined) { if (!Array.isArray(list) || !list.length || list.some(x => typeof x !== 'string' || !formats.includes(x) || (id !== 'python-cpu' && x === 'tsv'))) throw Error('Formatos inválidos.'); safe.formatsByBackend[id] = [...new Set(list)] }
  }
  return serialize(async () => { await save(settingsFile(), safe); return safe })
}
function validEntry(v: unknown): v is HistoryEntry { return plain(v) && typeof v.id === 'string' && typeof v.sourceName === 'string' && typeof v.completedAt === 'string' && backends.includes(v.backendId as BackendId) && typeof v.model === 'string' && typeof v.language === 'string' && (v.targetLanguage === undefined || typeof v.targetLanguage === 'string') && (v.translationModel === undefined || typeof v.translationModel === 'string') && (v.task === 'transcribe' || v.task === 'translate') && Array.isArray(v.files) && v.files.every(x => typeof x === 'string' && path.isAbsolute(x)) }
export async function getHistory(): Promise<HistoryEntry[]> { const raw = await load(historyFile()); return plain(raw) && raw.schemaVersion === 1 && Array.isArray(raw.entries) ? raw.entries.filter(validEntry).sort((a: HistoryEntry,b: HistoryEntry) => b.completedAt.localeCompare(a.completedAt)) : [] }
export async function addHistory(entry: HistoryEntry) { await serialize(async () => { const entries = await getHistory(); if (entries.some(x => x.id === entry.id)) return; entries.unshift(entry); await save(historyFile(), { schemaVersion: 1, entries }) }) }
export async function removeHistory(id: string) { return serialize(async () => { const entries = await getHistory(); await save(historyFile(), { schemaVersion: 1, entries: entries.filter(x => x.id !== id) }) }) }
export async function clearHistory() { return serialize(() => save(historyFile(), { schemaVersion: 1, entries: [] })) }
