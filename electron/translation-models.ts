import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { lstat, mkdir, rename, rm, stat, statfs } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { Readable, Transform } from 'node:stream'
import path from 'node:path'
import type { TranslationModelFile, TranslationModelInfo } from '../shared/transcription'
import { translationModelPath } from './cpp-paths'

export const TRANSLATION_MODEL_ID = 'm2m100-418m-int8' as const
export const TRANSLATION_MODEL_NAME = 'M2M100 418M ? INT8'
const revision = '71ff251591f41fa743595db5577a144460d77296'
const repo = 'mydubber-org/m2m100-418M-ct2-int8'
const modelFiles: TranslationModelFile[] = [
  { name: 'config.json', bytes: 233, sha256: '72901fbd8abd89fb5cf4a388f26fc681f5c4c58a1e1a88b30b879f107270e7ee', url: `https://huggingface.co/${repo}/resolve/${revision}/config.json`, required: true },
  { name: 'model.bin', bytes: 490667752, sha256: '590e9c7e229e84de8affe7b15487660a286d3d76e44a4ca10e33099b198d9a76', url: `https://huggingface.co/${repo}/resolve/${revision}/model.bin`, required: true },
  { name: 'sentencepiece.bpe.model', bytes: 2423393, sha256: 'd8f7c76ed2a5e0822be39f0a4f95a55eb19c78f4593ce609e2edbc2aea4d380a', url: `https://huggingface.co/${repo}/resolve/${revision}/sentencepiece.bpe.model`, required: true },
  { name: 'shared_vocabulary.json', bytes: 2924622, sha256: '18916ac68f9ac8fbd5250ca603dcb3861aac8672924d93a8dadc82eb3147f941', url: `https://huggingface.co/${repo}/resolve/${revision}/shared_vocabulary.json`, required: true },
  { name: 'LICENSE', bytes: 1086, sha256: '52412d7bc7ce4157ea628bbaacb8829e0a9cb3c58f57f99176126bc8cf2bfc85', url: `https://huggingface.co/${repo}/resolve/${revision}/LICENSE`, required: true },
]
export const translationModelSize = modelFiles.reduce((total, file) => total + file.bytes, 0)
const verified = new Set<string>()
const active = new Map<number, AbortController>()
let progress: { downloadBytes: number; lastEmitAt: number } | null = null

const status = (value: TranslationModelInfo['status'], message?: string, downloadedBytes?: number): TranslationModelInfo => ({ id: TRANSLATION_MODEL_ID, status: value, sizeBytes: translationModelSize, files: modelFiles, message, downloadedBytes })
const modelFolder = () => translationModelPath()
export const isTranslationModelDownloadActive = () => active.size > 0
let verifications = 0
export const isTranslationModelVerificationActive = () => verifications > 0

async function digest(file: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

export async function inspectTranslationModel(verify = false): Promise<TranslationModelInfo> {
  if(verify)verifications++
  try {
  const folder = await modelFolder()
  let directory
  try { directory = await lstat(folder) }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return status('not-downloaded'); throw error }
  if (!directory.isDirectory() || directory.isSymbolicLink()) return status('error', 'A pasta do modelo n?o ? v?lida.')

  const fingerprints: string[] = []
  for (const file of modelFiles) {
    try {
      const fullPath = path.join(folder, file.name)
      const details = await lstat(fullPath)
      if (!details.isFile() || details.isSymbolicLink() || details.size !== file.bytes) return status('error', 'Conjunto incompleto ou com tamanho inv?lido. Use Reparar.')
      fingerprints.push(`${file.name}:${details.size}:${details.mtimeMs}`)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return status('error', 'Conjunto incompleto. Use Reparar.')
      throw error
    }
  }
  const fingerprint = fingerprints.join('|')
  if (verified.has(fingerprint)) return status('available')
  if (!verify) return status('unverified', 'A integridade ainda não foi verificada.')
  for (const file of modelFiles) {
    if (await digest(path.join(folder, file.name)) !== file.sha256) return status('error', `SHA-256 divergente em ${file.name}. Use Reparar.`)
  }
  verified.add(fingerprint)
  return status('available')
  } finally { if(verify)verifications-- }
}

export async function downloadTranslationModel(ownerId: number, notify: (info: TranslationModelInfo) => void) {
  if (active.size) throw Error('J? existe um download de modelo em andamento.')
  const controller = new AbortController()
  active.set(ownerId, controller)
  const target = await modelFolder()
  const stage = `${target}.staging-${randomUUID()}`
  let downloaded = 0
  try {
    const existing = await inspectTranslationModel(true)
    if (existing.status === 'available') return existing
    if (existing.status === 'unverified') throw Error('O modelo j? est? instalado. Verifique sua integridade antes de baixar.')
    progress = { downloadBytes: 0, lastEmitAt: 0 }
    await mkdir(path.dirname(target), { recursive: true })
    const disk = await statfs(path.dirname(target))
    if (disk.bavail * disk.bsize < translationModelSize) throw Error('Espa?o insuficiente para baixar o modelo de tradu??o.')
    await mkdir(stage, { recursive: false })
    for (const file of modelFiles) {
      if (controller.signal.aborted) throw Error('Download cancelado.')
      const response = await fetch(file.url, { signal: controller.signal, redirect: 'follow' })
      if (!response.ok || !response.body) throw Error(`Falha HTTP ${response.status} ao baixar ${file.name}.`)
      let fileBytes = 0
      const hash = createHash('sha256')
      const checksum = new Transform({ transform(chunk: Buffer, _encoding, callback) {
        fileBytes += chunk.length; downloaded += chunk.length; hash.update(chunk)
        progress = { downloadBytes: downloaded, lastEmitAt: progress?.lastEmitAt || 0 }
        const now = Date.now()
        if (now - progress.lastEmitAt >= 250 || downloaded === translationModelSize) {
          progress.lastEmitAt = now
          notify(status('downloading', `Baixando ${file.name}.`, downloaded))
        }
        callback(null, chunk)
      } })
      const temporaryFile = path.join(stage, `${file.name}.part`)
      await pipeline(Readable.fromWeb(response.body as never), checksum, createWriteStream(temporaryFile, { flags: 'wx' }), { signal: controller.signal })
      if (fileBytes !== file.bytes) throw Error(`Tamanho divergente em ${file.name}.`)
      if (hash.digest('hex') !== file.sha256) throw Error(`SHA-256 divergente em ${file.name}.`)
      await rename(temporaryFile, path.join(stage, file.name))
    }
    if (controller.signal.aborted) throw Error('Download cancelado.')
    notify(status('unverified', 'Verificando o conjunto do modelo.', downloaded))
    let backup: string | undefined
    try {
      await stat(target)
      backup = `${target}.replaced-${randomUUID()}`
      await rename(target, backup)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    try { await rename(stage, target) }
    catch (error) { if (backup) await rename(backup, target); throw error }
    if (backup) await rm(backup, { recursive: true, force: true })
    verified.clear()
    progress = null
    const result = await inspectTranslationModel(true)
    notify(result)
    return result
  } finally {
    progress = null
    active.delete(ownerId)
    await rm(stage, { recursive: true, force: true }).catch(() => undefined)
  }
}

export function cancelTranslationModelDownload(ownerId: number) { return active.get(ownerId)?.abort(), active.has(ownerId) }

export async function deleteTranslationModel() {
  if (active.size) throw Error('N?o ? poss?vel excluir o modelo durante um download.')
  const folder = await modelFolder()
  await rm(folder, { recursive: true, force: true })
  verified.clear()
}
