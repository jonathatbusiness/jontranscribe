import { spawn } from 'node:child_process'
import path from 'node:path'
import { access, constants, stat } from 'node:fs/promises'

export interface FileValidation { valid: boolean; path: string; name?: string; extension?: string; size?: number; duration?: number; message?: string }
const allowed = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.mp4', '.mkv', '.mov', '.avi', '.webm'])

function probe(ffmpeg: string, filePath: string): Promise<{ code: number | null; output: string }> {
  const ffprobe = path.join(path.dirname(ffmpeg), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe')
  return new Promise((resolve) => { const child = spawn(ffprobe, ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', filePath], { shell: false, windowsHide: true }); let output = ''; child.stderr?.on('data', (data: Buffer) => { output += data.toString() }); child.stdout?.on('data', (data: Buffer) => { output += data.toString() }); child.on('error', () => resolve({ code: null, output })); child.on('close', (code) => resolve({ code, output })) })
}

export async function validateMedia(filePath: string, ffmpegPath: string): Promise<FileValidation> {
  const extension = filePath.slice(filePath.lastIndexOf('.')).toLowerCase()
  if (!allowed.has(extension)) return { valid: false, path: filePath, message: 'Formato de arquivo não suportado.' }
  try {
    const metadata = await stat(filePath)
    if (!metadata.isFile()) return { valid: false, path: filePath, message: 'O caminho selecionado não é um arquivo.' }
    const result = await probe(ffmpegPath, filePath)
    if (result.code !== 0) return { valid: false, path: filePath, message: 'O arquivo não possui uma faixa de áudio válida.' }
    const probeResult = JSON.parse(result.output) as { streams?: { codec_type?: string }[]; format?: { duration?: string } }
    if (!probeResult.streams?.some(stream => stream.codec_type === 'audio')) return { valid: false, path: filePath, message: 'O arquivo não possui uma faixa de áudio válida.' }
    const duration = Number(probeResult.format?.duration)
    if (!Number.isFinite(duration) || duration <= 0) return { valid: false, path: filePath, message: 'Não foi possível obter a duração da mídia.' }
    return { valid: true, path: filePath, name: filePath.split(/[\\/]/).pop(), extension, size: metadata.size, duration }
  } catch { return { valid: false, path: filePath, message: 'Não foi possível acessar o arquivo.' } }
}

export async function validateOutputDirectory(directory: string): Promise<{ valid: boolean; message?: string }> {
  try { if (!(await stat(directory)).isDirectory()) throw Error('Pasta inválida.'); await access(directory, constants.W_OK); return { valid: true } } catch { return { valid: false, message: 'A pasta não existe ou não permite gravação.' } }
}
