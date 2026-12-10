import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const release = path.resolve(process.env.JONTRANSCRIBE_RELEASE_DIR ?? path.join(root, 'release'))
const required = [`JonTranscribe-${version}-Windows-x64-Setup.exe`, `JonTranscribe-${version}-ThirdParty-Sources.zip`]
const entries = await readdir(release)
if (required.some(name => !entries.includes(name))) throw new Error(`Artefatos atuais ausentes: ${required.filter(name => !entries.includes(name)).join(', ')}`)
const lines = []
for (const name of required) {
  const file = path.join(release, name)
  if (!(await stat(file)).isFile()) throw new Error(`Artefato inválido: ${name}`)
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  lines.push(`${hash.digest('hex')}  ${name}`)
}
await mkdir(release, { recursive: true })
await writeFile(path.join(release, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`, 'utf8')
console.log(`Checksums gravados para ${version}.`)
