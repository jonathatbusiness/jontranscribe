import { spawn, type ChildProcess } from 'node:child_process'
import type { ModelInfo } from '../shared/transcription'

function runJson(python: string, script: string, args: string[] = [], onChild?: (child: ChildProcess) => void): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ['-c', script, ...args], { shell: false, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } })
    onChild?.(child)
    let out = '', err = '', failure: Error | undefined
    child.stdout?.setEncoding('utf8').on('data', (d: string) => { out += d })
    child.stderr?.setEncoding('utf8').on('data', (d: string) => { err = (err + d).slice(-10000) })
    child.once('error', e => { failure = e })
    child.once('close', code => {
      if (failure || code !== 0) { reject(failure || new Error(err || 'Não foi possível consultar os modelos.')); return }
      try { resolve(JSON.parse(out)) } catch { reject(new Error('Resposta inválida do Whisper.')) }
    })
  })
}
const common = `import json, os, sys, re, hashlib
from urllib.parse import urlparse
import whisper
root=os.getenv('XDG_CACHE_HOME',os.path.join(os.path.expanduser('~'),'.cache'))
cache=os.path.join(root,'whisper')
def inspect(model_id, verify=False):
 url=whisper._MODELS.get(model_id)
 result={'id':model_id,'status':'error'}
 if model_id not in whisper.available_models() or not isinstance(url,str):
  result['message']='Modelo não suportado.'; return result
 parts=urlparse(url).path.split('/')
 filename=parts[-1]; expected=parts[-2]
 p=os.path.join(cache,filename)
 if not os.path.isfile(p):
  result['status']='not-downloaded'; return result
 st=os.stat(p)
 result['sizeBytes']=st.st_size
 result['fingerprint']=p+'|'+str(st.st_size)+'|'+str(st.st_mtime_ns)
 result['status']='unverified'
 if not verify: return result
 if not re.fullmatch(r'[a-fA-F0-9]{64}',expected):
  result['message']='Hash oficial indisponível.'; return result
 digest=hashlib.sha256()
 with open(p,'rb') as f:
  for block in iter(lambda:f.read(1024*1024),b''): digest.update(block)
 if digest.hexdigest()==expected.lower(): result['status']='available'
 else: result['status']='error'; result['message']='Modelo corrompido. Remova o arquivo do cache manualmente e tente novamente.'
 return result
`
type InspectedModel = ModelInfo & { fingerprint?: string }
const verified = new Map<string, ModelInfo>()
export async function detectModels(python: string): Promise<ModelInfo[]> {
  const result = await runJson(python, common + '\nprint(json.dumps([inspect(m) for m in whisper.available_models()]))') as InspectedModel[]
  return result.map(({ fingerprint, ...m }) => {
    const old = fingerprint ? verified.get(`${python}:${fingerprint}`) : undefined
    return old ? { ...m, status: old.status, message: old.message } : m
  })
}
export async function verifyModel(python: string, modelId: string, onChild?: (child: ChildProcess) => void): Promise<ModelInfo> {
  const { fingerprint, ...result } = await runJson(python, common + '\nprint(json.dumps(inspect(sys.argv[1],True)))', [modelId], onChild) as InspectedModel
  if (fingerprint) verified.set(`${python}:${fingerprint}`, result)
  return result
}

