import { access, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sources = path.join(root, '.local/third-party/sources')
await mkdir(sources, { recursive: true })

// The custom build uses only the fixed upstream FFmpeg source revision.
const repos = [
  { dir: 'ffmpeg', url: 'https://github.com/FFmpeg/FFmpeg.git', revision: 'f808c539ae0d367d5f5a484d06741108ae4ab51f' },
]
for (const repo of repos) {
  const target = path.join(sources, repo.dir)
  let exists = false
  try {
    await access(path.join(target, '.git'))
    exists = true
    const head = spawnSync('git', ['-C', target, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
    if (head.status === 0 && head.stdout.trim().startsWith(repo.revision)) continue
  } catch { exists = false }
  if (!exists) {
    const clone = spawnSync('git', ['clone', '--filter=blob:none', '--no-checkout', repo.url, target], { stdio: 'inherit' })
    if (clone.status !== 0) throw new Error(`Falha ao obter ${repo.url}`)
  }
  if (repo.revision.length === 40) {
    const fetch = spawnSync('git', ['-C', target, 'fetch', '--depth=1', 'origin', repo.revision], { stdio: 'inherit' })
    if (fetch.status !== 0) throw new Error(`Falha ao buscar revisão ${repo.revision}`)
  }
  let checkout = spawnSync('git', ['-C', target, 'checkout', '--detach', repo.revision], { stdio: 'inherit' })
  if (checkout.status !== 0 && repo.revision.length < 40) {
    const history = spawnSync('git', ['-C', target, 'fetch', '--unshallow', 'origin'], { stdio: 'inherit' })
    if (history.status === 0) checkout = spawnSync('git', ['-C', target, 'checkout', '--detach', repo.revision], { stdio: 'inherit' })
  }
  if (checkout.status !== 0) throw new Error(`Revisão indisponível: ${repo.revision}`)
  const resolved = spawnSync('git', ['-C', target, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
  if (resolved.status !== 0 || !resolved.stdout.trim().startsWith(repo.revision)) throw new Error(`Revisão divergente: ${repo.revision}`)
  console.log(`Preparado ${repo.dir}: ${resolved.stdout.trim()}`)
}
console.log('Fonte FFmpeg fixada preparada. A configuração de build está registrada em .local/third-party/build-configs.');
