import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const manifest = JSON.parse(await readFile(path.join(root, 'third-party-manifest.json'), 'utf8'))
const blocked = manifest.components.filter(c => c.pending?.length)
if (blocked.length) throw new Error(`Pacote de terceiros bloqueado por pendências: ${blocked.map(c => `${c.id}: ${c.pending.join('; ')}`).join(' | ')}`)

const materials = new Set(['third-party-manifest.json', 'THIRD_PARTY_NOTICES.md'])
for (const c of manifest.components) {
  for (const item of [...(c.requiredLicenses ?? []), ...(c.requiredNotices ?? []), ...(c.requiredSources ?? []), ...(c.requiredBuildMaterials ?? [])]) materials.add(item)
}
const files = []
async function walk(rel) {
  const full = path.join(root, rel)
  const info = await stat(full)
  if (info.isFile()) { files.push(rel.replaceAll('\\', '/')); return }
  for (const item of await readdir(full)) {
    if (item === '.git') continue
    await walk(path.join(rel, item))
  }
}
for (const rel of [...materials]) {
  try { await access(path.join(root, rel)); await walk(rel) } catch { throw new Error(`Material obrigatório ausente: ${rel}`) }
}
const digest = createHash('sha256')
for (const rel of files.sort()) {
  digest.update(rel); digest.update('\0')
  for await (const chunk of createReadStream(path.join(root, rel))) digest.update(chunk)
}
const signature = digest.digest('hex')
const cache = path.join(root, '.local/third-party/cache')
const cacheZip = path.join(cache, `${signature}.zip`)
const cacheMetadata = path.join(cache, `${signature}.json`)
async function hashFile(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}
await mkdir(cache, { recursive: true })
const release = path.join(root, 'release')
await mkdir(release, { recursive: true })
const output = path.join(release, `JonTranscribe-${app.version}-ThirdParty-Sources.zip`)
function zipFiles(listing) {
  return new Set(listing.split(/\r?\n/).filter(Boolean)
    .map(entry => entry.replace(/^\.\//, '').replaceAll('\\', '/'))
    .filter(entry => entry && !entry.endsWith('/')))
}
function assertZipContents(listing) {
  const actual = zipFiles(listing)
  const expected = new Set(files)
  const missing = [...expected].filter(file => !actual.has(file))
  const extra = [...actual].filter(file => !expected.has(file))
  if (missing.length || extra.length) throw new Error(`Estrutura ZIP divergente. Ausentes: ${missing.join(', ') || 'nenhum'}; inesperados: ${extra.join(', ') || 'nenhum'}`)
}
let cacheValid = false
try {
  const metadata = JSON.parse(await readFile(cacheMetadata, 'utf8'))
  cacheValid = metadata.signature === signature && metadata.zipSha256 === await hashFile(cacheZip)
} catch { /* cache ausente ou inválido será recriado */ }
if (!cacheValid) {
  const staging = path.join(root, `.local/third-party/temp/package-${process.pid}`)
  const temporaryZip = path.join(cache, `${signature}.${process.pid}.tmp.zip`)
  await rm(staging, { recursive: true, force: true })
  await mkdir(staging, { recursive: true })
  for (const rel of files) {
    const destination = path.join(staging, rel)
    await mkdir(path.dirname(destination), { recursive: true })
    await copyFile(path.join(root, rel), destination)
  }
  const zipped = spawnSync('tar', ['-a', '-c', '-f', temporaryZip, '-C', staging, '.'], { stdio: 'inherit' })
  await rm(staging, { recursive: true, force: true })
  if (zipped.status !== 0) throw new Error('Falha ao gerar ZIP; requer tar com suporte a ZIP no PATH.')
  const temporaryListing = spawnSync('tar', ['-t', '-f', temporaryZip], { encoding: 'utf8' })
  if (temporaryListing.status !== 0 || !temporaryListing.stdout.trim()) throw new Error('ZIP temporário inválido ou vazio.')
  assertZipContents(temporaryListing.stdout)
  await copyFile(temporaryZip, cacheZip)
  await rm(temporaryZip, { force: true })
  await writeFile(cacheMetadata, `${JSON.stringify({ signature, zipSha256: await hashFile(cacheZip) }, null, 2)}\n`, 'utf8')
}
await copyFile(cacheZip, output)
const listing = spawnSync('tar', ['-t', '-f', output], { encoding: 'utf8' })
if (listing.status !== 0 || !listing.stdout.trim()) throw new Error('ZIP inválido ou vazio.')
assertZipContents(listing.stdout)
const metadata = JSON.parse(await readFile(cacheMetadata, 'utf8'))
if (await hashFile(output) !== metadata.zipSha256) throw new Error('Integridade SHA-256 do ZIP diverge do cache validado.')
const forbiddenRoots = new Set(['src', 'electron', 'node_modules', '.git'])
for (const entry of listing.stdout.split(/\r?\n/).filter(Boolean)) {
  const normalized = entry.replace(/^\.\//, '').replaceAll('\\', '/')
  const top = normalized.split('/')[0]
  if (forbiddenRoots.has(top)) throw new Error(`O ZIP contém um caminho não permitido: ${entry}`)
}
console.log(`Pacote criado: ${path.relative(root, output)} (${(await stat(output)).size} bytes; cache ${signature})`)
