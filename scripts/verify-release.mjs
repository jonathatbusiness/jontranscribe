import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
const release = path.resolve(process.env.JONTRANSCRIBE_RELEASE_DIR ?? path.join(root, 'release'))
const names = [`JonTranscribe-${version}-Windows-x64-Setup.exe`, `JonTranscribe-${version}-ThirdParty-Sources.zip`]
const sums = await readFile(path.join(release, 'SHA256SUMS.txt'), 'utf8')
for (const name of names) {
  const file = path.join(release, name)
  if (!(await stat(file)).isFile()) throw new Error(`Artefato final ausente: ${name}`)
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  if (!sums.split(/\r?\n/).includes(`${hash.digest('hex')}  ${name}`)) throw new Error(`Checksum ausente ou divergente: ${name}`)
}
console.log(`Release ${version}: instalador, fontes de terceiros e checksums verificados.`)
