import { app } from 'electron'
import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { cppExecutablePath, ffmpegPath } from './cpp-paths'

export type DependencyId = 'python' | 'ffmpeg' | 'whisper' | 'cpp-cpu' | 'cpp-vulkan'
export type DependencyStatus = 'checking' | 'installed' | 'missing' | 'incompatible' | 'installing' | 'error'
export interface DependencyResult { id: DependencyId; status: DependencyStatus; version?: string; executablePath?: string; message?: string }
export interface InstallResult { success: boolean; code: number | null; output?: string; error?: string }
type CommandResult = { code: number | null; stdout: string; stderr: string }
type PythonCandidate = DependencyResult

function run(executable: string, args: string[], timeout = 15000): Promise<CommandResult> {
  return new Promise((resolve) => {
    const child = spawn(executable, args, {
      shell: false,
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    })
    let stdout = ''; let stderr = ''; let settled = false
    const finish = (result: CommandResult) => { if (!settled) { settled = true; resolve(result) } }
    const timer = setTimeout(() => { child.kill(); finish({ code: null, stdout, stderr: 'Tempo limite excedido.' }) }, timeout)
    child.stdout?.on('data', (data: Buffer) => { stdout += data.toString() })
    child.stderr?.on('data', (data: Buffer) => { stderr += data.toString() })
    child.on('error', (error: Error) => { clearTimeout(timer); finish({ code: null, stdout, stderr: error.message }) })
    child.on('close', (code) => { clearTimeout(timer); finish({ code, stdout, stderr }) })
  })
}

const firstLine = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? ''

async function discoverPython(): Promise<PythonCandidate[]> {
  const candidates = process.platform === 'win32'
    ? [{ executable: 'py', args: ['-3.11'] }, { executable: 'py', args: ['-3'] }, { executable: 'python', args: [] }]
    : [{ executable: 'python3', args: [] }, { executable: 'python', args: [] }]
  const discovered: PythonCandidate[] = []
  for (const candidate of candidates) {
    const result = await run(candidate.executable, [...candidate.args, '-c', 'import sys; print(sys.executable); print(sys.version.split()[0])'])
    if (result.code === 0) {
      const lines = result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      if (lines[0] && !discovered.some((item) => item.executablePath === lines[0])) discovered.push({ id: 'python', status: 'installed', executablePath: lines[0], version: lines[1], message: 'Interpretador disponível.' })
    }
  }
  return discovered
}

async function detectFfmpeg(): Promise<DependencyResult> {
  if (app.isPackaged) {
    const bundled = ffmpegPath()
    const bundledVersion = await run(bundled, ['-version'])
    if (bundledVersion.code === 0) return { id: 'ffmpeg', status: 'installed', executablePath: bundled, version: firstLine(bundledVersion.stdout || bundledVersion.stderr).replace(/^ffmpeg version\s+/, '').split(' ')[0], message: 'FFmpeg incluído no aplicativo.' }
    return { id: 'ffmpeg', status: 'missing', executablePath: bundled, message: `FFmpeg incluído não encontrado ou incompatível: ${bundled}` }
  }
  const local = ffmpegPath()
  const localVersion = await run(local, ['-version'])
  if (localVersion.code === 0) return { id: 'ffmpeg', status: 'installed', executablePath: local, version: firstLine(localVersion.stdout || localVersion.stderr).replace(/^ffmpeg version\s+/, '').split(' ')[0], message: 'FFmpeg local disponível.' }
  const lookup = process.platform === 'win32' ? await run('where.exe', ['ffmpeg']) : await run('which', ['ffmpeg'])
  const executablePath = firstLine(lookup.stdout)
  if (!executablePath) return { id: 'ffmpeg', status: 'missing', message: 'FFmpeg não foi encontrado no PATH.' }
  const version = await run(executablePath, ['-version'])
  if (version.code !== 0) return { id: 'ffmpeg', status: 'incompatible', executablePath, message: 'O executável encontrado não pôde ser executado.' }
  return { id: 'ffmpeg', status: 'installed', executablePath, version: firstLine(version.stdout || version.stderr).replace(/^ffmpeg version\s+/, '').split(' ')[0], message: 'Executável funcional.' }
}

async function detectWhisper(python: PythonCandidate): Promise<DependencyResult> {
  if (!python.executablePath) return { id: 'whisper', status: 'missing', message: 'Whisper não pode ser verificado sem um Python funcional.' }
  const pip = await run(python.executablePath, ['-m', 'pip', 'show', 'openai-whisper'])
  if (pip.code !== 0) return { id: 'whisper', status: 'missing', message: 'O pacote openai-whisper não está instalado neste Python.' }
  // A CLI importa torch antes de exibir a ajuda; a primeira execução pode
  // levar mais tempo que as verificações simples de versão.
  const help = await run(python.executablePath, ['-m', 'whisper', '--help'], 60000)
  if (help.code !== 0) {
    const diagnostic = firstLine(help.stderr || help.stdout)
    return { id: 'whisper', status: 'incompatible', message: diagnostic ? `A CLI não executou corretamente: ${diagnostic}` : 'O pacote foi encontrado, mas a CLI não executou corretamente.' }
  }
  return { id: 'whisper', status: 'installed', version: pip.stdout.match(/^Version:\s*(.+)$/mi)?.[1]?.trim(), message: 'CLI do OpenAI Whisper funcional.' }
}

async function detectCpp(id: 'cpp-cpu' | 'cpp-vulkan'): Promise<DependencyResult> {
  const executablePath = cppExecutablePath(id)
  const folder = path.dirname(executablePath)
  const required = ['whisper-cli.exe', 'whisper.dll', 'ggml.dll', 'ggml-base.dll', 'ggml-cpu-x64.dll', 'msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll', ...(id === 'cpp-vulkan' ? ['ggml-vulkan.dll'] : [])]
  try {
    for (const file of required) if (!(await stat(path.join(folder, file))).isFile()) throw Error(file)
    return { id, status: 'installed', executablePath, version: 'v1.9.6', message: 'Binário e DLLs encontrados.' }
  } catch { return { id, status: 'missing', message: 'Binário ou DLLs não encontrados.' } }
}
export async function detectDependencies(includePython = false): Promise<DependencyResult[]> {
  const [candidates, ffmpeg, cppCpu, cppVulkan] = await Promise.all([includePython ? discoverPython() : Promise.resolve([]), detectFfmpeg(), detectCpp('cpp-cpu'), detectCpp('cpp-vulkan')])
  if (!includePython) return [ffmpeg, cppCpu, cppVulkan]
  if (candidates.length === 0) return [{ id: 'python', status: 'missing', message: 'Nenhum interpretador Python funcional foi encontrado.' }, ffmpeg, { id: 'whisper', status: 'missing', message: 'Whisper não pode ser verificado sem um Python funcional.' }, cppCpu, cppVulkan]
  const whispers = await Promise.all(candidates.map(detectWhisper))
  const selectedIndex = whispers.findIndex((result) => result.status === 'installed')
  const python = candidates[selectedIndex >= 0 ? selectedIndex : 0]
  const whisper = whispers[selectedIndex >= 0 ? selectedIndex : 0]
  return [python, ffmpeg, whisper, cppCpu, cppVulkan]
}

export async function isWingetAvailable(): Promise<boolean> {
  return (await run('winget', ['--version'], 10000)).code === 0
}

export async function installDependency(id: 'python' | 'ffmpeg' | 'whisper', pythonExecutable?: string): Promise<InstallResult> {
  let executable = 'winget'
  let args: string[]
  if (id === 'python') args = ['install', '--id', 'Python.Python.3.11', '--exact', '--accept-package-agreements', '--accept-source-agreements']
  else if (id === 'ffmpeg') args = ['install', '--id', 'Gyan.FFmpeg', '--exact', '--accept-package-agreements', '--accept-source-agreements']
  else {
    if (!pythonExecutable) return { success: false, code: null, error: 'Nenhum interpretador Python funcional foi selecionado.' }
    executable = pythonExecutable
    args = ['-m', 'pip', 'install', '-U', 'openai-whisper']
  }
  const result = await run(executable, args, 15 * 60 * 1000)
  return { success: result.code === 0, code: result.code, output: result.stdout.slice(-4000), error: result.stderr.slice(-4000) }
}
