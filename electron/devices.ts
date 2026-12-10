import { spawn } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { cpus } from 'node:os'
import type { DeviceDiagnostic, ProcessingDevice } from '../shared/transcription'
import type { DependencyResult } from './dependency'
import { vulkanInfoPath } from './cpp-paths'

export interface VulkanDiagnostic extends DeviceDiagnostic { output: string; stderr: string; exitCode?: number; elapsedMs: number; error?: string }
export let latestVulkanDiagnostic: VulkanDiagnostic = { output: '', stderr: '', status: 'checking', summary: 'Verificando dispositivos disponíveis...', technicalDetails: '', elapsedMs: 0 }
const disabledLayers = 'VK_LAYER_OW_OBS_HOOK,VK_LAYER_OBS_HOOK,VK_LAYER_WEOBS_HOOK'

function vulkanDetails(): Promise<VulkanDiagnostic> {
  return new Promise(resolve => {
    const executable=vulkanInfoPath()
    const startedAt = performance.now()
    const child = spawn(executable, ['--text'], { shell: false, windowsHide: true, env: { ...process.env, VK_LOADER_LAYERS_DISABLE: disabledLayers } })
    let output = '', stderr=''
    let settled = false
    const finish = (error?: string, exitCode?: number) => { if (!settled) { settled = true; clearTimeout(timer); const elapsedMs = Math.round(performance.now() - startedAt); resolve({ output, stderr, error, exitCode, elapsedMs, status: error ? 'error' : 'unavailable', summary: error ? 'Não foi possível verificar a GPU.' : 'GPU indisponível. Processamento por CPU.', reason: error || 'Nenhuma GPU Vulkan compatível encontrada.', technicalDetails: `Executável: ${executable}\nFalha: ${error || 'nenhuma'}\nCódigo de saída: ${exitCode ?? 'indisponível'}\nTempo: ${elapsedMs} ms\n\nSTDOUT:\n${output}\n\nSTDERR:\n${stderr}` }) } }
    const timer = setTimeout(() => { child.kill(); finish(`Tempo limite de 10 s ao executar ${executable}. ${stderr.slice(-500)}`) }, 10000)
    child.stdout?.on('data', (data: Buffer) => { output += data.toString(); if (output.length > 5000000) { child.kill(); finish('Saída do diagnóstico Vulkan excedeu 5 MB.') } })
    child.stderr?.on('data',(data:Buffer)=>{stderr=(stderr+data.toString()).slice(-2000)})
    child.on('error', error => finish(`Falha ao executar ${executable}: ${error.message}`))
    child.on('close', code => finish(code===0?undefined:`Diagnóstico Vulkan encerrou com código ${code}. ${stderr.slice(-500)}`, code ?? undefined))
  })
}

export async function detectDevices(dependencies: DependencyResult[]): Promise<ProcessingDevice[]> {
  const installed = (id: DependencyResult['id']) => dependencies.some(item => item.id === id && item.status === 'installed')
  const cpuName = cpus()[0]?.model?.trim() || 'Processador não identificado'
  const devices: ProcessingDevice[] = [
    { id: 'cpp-cpu', name: cpuName, backendId: 'cpp-cpu', type: 'cpu', available: installed('cpp-cpu'), reason: installed('cpp-cpu') ? undefined : 'Whisper.cpp CPU indisponível.' },
    { id: 'python-cpu', name: 'Whisper Python (alternativo)', backendId: 'python-cpu', type: 'cpu', available: installed('python') && installed('whisper'), reason: installed('python') && installed('whisper') ? undefined : 'Whisper Python CPU indisponível.' },
  ]
  const details = await vulkanDetails()
  latestVulkanDiagnostic = details
  const gpuSections = details.output.split(/GPU\d+:\s*/).slice(1)
  const names = gpuSections.filter(section =>
    /deviceType\s*=\s*PHYSICAL_DEVICE_TYPE_(?:DISCRETE|INTEGRATED|VIRTUAL)_GPU/.test(section) &&
    /storageBuffer16BitAccess\s*=\s*true/.test(section),
  ).map(section => section.match(/deviceName\s*=\s*(.+)/)?.[1]?.trim()).filter((name): name is string => Boolean(name))
  const available = installed('cpp-vulkan') && names.length > 0
  latestVulkanDiagnostic = { ...details, status: available ? 'available' : details.error ? 'error' : 'unavailable', summary: available ? 'GPU disponível para aceleração Vulkan.' : details.error ? 'Não foi possível verificar a GPU.' : 'GPU indisponível. Processamento por CPU.', reason: !installed('cpp-vulkan') ? 'Backend Whisper.cpp Vulkan indisponível.' : details.error ? details.error.includes('Tempo limite') ? 'Tempo limite ao consultar o Vulkan.' : `Falha no diagnóstico Vulkan (código ${details.exitCode ?? 'indisponível'}).` : !names.length ? 'Nenhuma GPU Vulkan com o recurso de armazenamento de 16 bits exigido pelo backend foi encontrada.' : undefined, technicalDetails: `Executável: ${vulkanInfoPath()}\nFalha: ${details.error || 'nenhuma'}\nCódigo de saída: ${details.exitCode ?? 'indisponível'}\nTempo: ${details.elapsedMs} ms\nGPU identificada: ${names.join(', ') || 'nenhuma'}\nRecurso exigido (storageBuffer16BitAccess): ${names.length ? 'true' : 'não confirmado'}\n\nSTDOUT:\n${details.output}\n\nSTDERR:\n${details.stderr}` }
  devices.unshift({
    id: 'cpp-vulkan-default',
    name: names.length ? names.join(', ') : 'GPU compatível',
    backendId: 'cpp-vulkan',
    type: 'gpu',
    available,
    reason: !installed('cpp-vulkan') ? 'Backend Whisper.cpp Vulkan indisponível.' : details.error ? 'Não foi possível verificar a GPU.' : !names.length ? 'GPU Vulkan compatível indisponível. Processamento por CPU.' : 'GPU detectada; uso na inferência ainda não confirmado.',
  })
  return devices
}
