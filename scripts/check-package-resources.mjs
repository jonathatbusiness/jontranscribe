import { access, readdir } from 'node:fs/promises'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const required = [
  'build/icon.ico',
  '.local/whisper-cpp/bin/cpu/whisper-cli.exe',
  '.local/whisper-cpp/bin/cpu/whisper.dll',
  '.local/whisper-cpp/bin/cpu/ggml.dll',
  '.local/whisper-cpp/bin/cpu/ggml-base.dll',
  '.local/whisper-cpp/bin/cpu/LICENSE-whisper-ggml.txt',
  '.local/whisper-cpp/bin/vulkan/whisper-cli.exe',
  '.local/whisper-cpp/bin/vulkan/whisper.dll',
  '.local/whisper-cpp/bin/vulkan/ggml.dll',
  '.local/whisper-cpp/bin/vulkan/ggml-base.dll',
  '.local/whisper-cpp/bin/vulkan/ggml-vulkan.dll',
  '.local/whisper-cpp/bin/vulkan/LICENSE-whisper-ggml.txt',
  '.local/whisper-cpp/tools/vulkaninfo/vulkaninfoSDK.exe',
  '.local/whisper-cpp/tools/vulkaninfo/LICENSE-Vulkan-Tools.txt',
  '.local/whisper-cpp/tools/vulkaninfo/LICENSE-SDK.txt',
  '.local/whisper-cpp/tools/vulkaninfo/LICENSE-Vulkan-Headers-Apache-2.0.txt',
  '.local/whisper-cpp/tools/vulkaninfo/LICENSE-Vulkan-Headers-MIT.txt',
  '.local/ffmpeg/bin/ffmpeg.exe',
  '.local/ffmpeg/bin/ffprobe.exe',
  '.local/ffmpeg/bin/avcodec-63.dll',
  '.local/ffmpeg/bin/avfilter-12.dll',
  '.local/ffmpeg/bin/avformat-63.dll',
  '.local/ffmpeg/bin/avutil-61.dll',
  '.local/ffmpeg/bin/swresample-7.dll',
  '.local/ffmpeg/bin/swscale-10.dll',
  '.local/ffmpeg/bin/libwinpthread-1.dll',
  '.local/ffmpeg/LICENSE.txt',
  '.local/ffmpeg/LICENSE-winpthreads.txt',
  '.local/translation/bin/jontranslate.exe',
  '.local/translation/bin/LICENSE-CTranslate2.txt',
  '.local/translation/bin/LICENSE-SentencePiece.txt',
  '.local/translation/bin/LICENSE-ruy.txt',
  '.local/translation/bin/LICENSE-cpu_features.txt',
  '.local/translation/bin/LICENSE-M2M100.txt',
  'THIRD_PARTY_NOTICES.md',
]
const cpuVariants = ['x64', 'sse42', 'sandybridge', 'haswell', 'alderlake', 'skylakex', 'cannonlake', 'cascadelake', 'icelake']
for (const target of ['cpu', 'vulkan']) {
  for (const name of ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll', ...cpuVariants.map(v => `ggml-cpu-${v}.dll`)]) {
    required.push(`.local/whisper-cpp/bin/${target}/${name}`)
  }
}
let failed = false
const technicalOnly = process.argv.includes('--technical-only')
const publicMaterials = new Set(['requiredSources', 'requiredBuildMaterials'])
for (const relative of required) {
  try { await access(path.join(root, relative)) } catch { failed = true; console.error(`Recurso obrigatório ausente: ${relative}`) }
}
for (const target of ['cpu', 'vulkan']) {
  try {
    const entries = await readdir(path.join(root, '.local/whisper-cpp/bin', target))
    if (target === 'cpu' && entries.includes('ggml-vulkan.dll')) { failed = true; console.error('DLL Vulkan indevida no pacote CPU: .local/whisper-cpp/bin/cpu/ggml-vulkan.dll') }
    if (target === 'vulkan' && !entries.includes('ggml-vulkan.dll')) { failed = true; console.error('DLL Vulkan ausente: .local/whisper-cpp/bin/vulkan/ggml-vulkan.dll') }
  } catch { /* Os caminhos ausentes já foram relatados acima. */ }
}
try {
  const [manifest, app, lock] = await Promise.all([
    readFile(path.join(root, 'third-party-manifest.json'), 'utf8').then(JSON.parse),
    readFile(path.join(root, 'package.json'), 'utf8').then(JSON.parse),
    readFile(path.join(root, 'package-lock.json'), 'utf8').then(JSON.parse),
  ])
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.components)) throw new Error('schemaVersion/components inválidos')
  for (const component of manifest.components) {
    const materialGroups = ['requiredLicenses', 'requiredNotices', ...(technicalOnly ? [] : publicMaterials)]
    for (const relative of materialGroups.flatMap(key => component[key] ?? [])) {
      try { await access(path.join(root, relative)) } catch {
        failed = true
        console.error(`Componente ${component.id}: material obrigatório ausente: ${relative}. Correção: preparar ou restaurar o material indicado no manifesto.`)
      }
    }
    if (component.id === 'electron-runtime') {
      const lockedVersion = lock.packages?.['node_modules/electron']?.version
      if (component.version !== lockedVersion) {
        failed = true
        console.error(`Componente ${component.id}: versão do manifesto (${component.version}) difere do package-lock.json (${lockedVersion}). Correção: atualizar o manifesto após conferir os avisos do runtime.`)
      }
    }
    for (const pending of technicalOnly ? [] : component.pending ?? []) {
      failed = true
      console.error(`Componente ${component.id}: pendência de redistribuição: ${pending}. Correção: resolver e registrar os materiais/obrigações antes da release.`)
    }
    if (!technicalOnly && component.id === 'ffmpeg') {
      const sourceRel = '.local/third-party/sources/ffmpeg'
      const expected = 'f808c539ae0d367d5f5a484d06741108ae4ab51f'
      let revision = ''
      try {
        const gitHead = (await readFile(path.join(root, sourceRel, '.git/HEAD'), 'utf8')).trim()
        revision = gitHead.startsWith('ref: ')
          ? (await readFile(path.join(root, sourceRel, '.git', gitHead.slice(5)), 'utf8')).trim()
          : gitHead
      } catch { /* report below */ }
      if (revision !== expected) {
        failed = true
        console.error(`Componente ${component.id}: revisão fonte ausente ou divergente (${sourceRel}). Correção: executar npm run prepare:third-party.`)
      }
    }
  }
  for (const [relative, expected] of Object.entries(manifest.integrity ?? {})) {
    const hash = createHash('sha256')
    try {
      for await (const chunk of createReadStream(path.join(root, relative))) hash.update(chunk)
      if (hash.digest('hex') !== expected) {
        failed = true
        console.error(`Integridade divergente: ${relative}. Correção: verificar origem do arquivo e atualizar o manifesto somente após validação.`)
      }
    } catch {
      failed = true
      console.error(`Arquivo de integridade ausente: ${relative}. Correção: restaurar o recurso e confirmar seu hash.`)
    }
  }
  if (manifest.application?.versionSource !== 'package.json' || !app.version) throw new Error('fonte de versão do aplicativo inválida')
  if (lock.version !== app.version || lock.packages?.['']?.version !== app.version) {
    failed = true
    console.error(`Versão divergente entre package.json (${app.version}) e package-lock.json (${lock.version}/${lock.packages?.['']?.version}). Correção: sincronizar os dois arquivos antes da release.`)
  }
} catch (error) {
  failed = true
  console.error(`Manifesto de terceiros inválido ou ausente: ${error.message}`)
}
if (failed) process.exitCode = 1
