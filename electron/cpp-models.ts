import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, stat, statfs, unlink } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { Readable, Transform } from 'node:stream'
import path from 'node:path'
import type { CatalogModel, ModelInfo } from '../shared/transcription'
import { cppLegacyModelPath, cppUserModelPath } from './cpp-paths'

const data = [
  ['tiny','Tiny','be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21','Prioriza velocidade',77691713],
  ['base','Base','60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe','Leve e r?pido',147951465],
  ['small','Small','1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b','Equil?brio entre qualidade e desempenho',487601967],
  ['medium','Medium','6c14d5adee5f86394037b4e4e8b59f1673b6cee10e3cf0b11bbdbee79c156208','Maior qualidade, mais recursos',1533763059],
  ['large-v3','Large v3','64d182b440b98d5203c4f9bd541544d84c605196c4f7b845dfa11fb23594d1e2','Alta qualidade, maior consumo',3095033483],
  ['large-v3-turbo','Turbo','1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69','Bom desempenho com alta qualidade',1624555275],
] as const
export const catalog = data.map(([id,name,sha256,description,expectedBytes]) => ({ id,name,sha256,description,fileName:`ggml-${id}.bin`,url:`https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${id}.bin`,supportsTranslate:id!=='large-v3-turbo',expectedBytes }))
const verified = new Map<string, ModelInfo>()
const active = new Map<string,{controller:AbortController;ownerId:number}>()
let progress: {id:string;downloadBytes:number;downloadTotal?:number}|null = null
export const isModelDownloadActive = () => active.size > 0
let verifications = 0
export const isCppModelVerificationActive = () => verifications > 0
export function modelById(id:string) { const model=catalog.find(m=>m.id===id); if(!model)throw Error('Modelo inv?lido.'); return model }
async function existing(id:string):Promise<{file:string;location:'user'|'legacy';size:number;mtime:number}|null> {
  for(const [file,location] of [[await cppUserModelPath(id),'user'],[cppLegacyModelPath(id),'legacy']] as const) {
    try { const s=await stat(file); if(s.isFile())return {file,location,size:s.size,mtime:s.mtimeMs} } catch(e) { if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e }
  }
  return null
}
async function digest(file:string) { const hash=createHash('sha256'); for await(const chunk of createReadStream(file))hash.update(chunk); return hash.digest('hex') }
export async function resolveCppModelPath(id:string) { modelById(id); return (await existing(id))?.file || await cppUserModelPath(id) }
export async function inspectCppModel(id:string,verify=false):Promise<CatalogModel> {
  if(verify)verifications++
  try {
  const model=modelById(id), found=await existing(id)
  const base:CatalogModel={...model,status:'not-downloaded'}
  if(progress?.id===id)return {...base,status:'unverified',message:'Baixando',downloadBytes:progress.downloadBytes,downloadTotal:progress.downloadTotal}
  if(!found)return base
  const fingerprint=`${found.file}|${found.size}|${found.mtime}`
  const old=verified.get(fingerprint)
  if(old)return {...base,...old,location:found.location}
  if(model.expectedBytes && found.size!==model.expectedBytes)return {...base,status:'error',sizeBytes:found.size,location:found.location,message:'Tamanho inv?lido.'}
  if(!verify)return {...base,status:'unverified',sizeBytes:found.size,location:found.location,message:'Integridade ainda não verificada.'}
  const result:ModelInfo=(await digest(found.file))===model.sha256?{id,status:'available',sizeBytes:found.size}:{id,status:'error',sizeBytes:found.size,message:'SHA-256 divergente.'}
  verified.set(fingerprint,result)
  return {...base,...result,location:found.location}
  } finally { if(verify)verifications-- }
}
export async function detectCppModels(verify=false):Promise<CatalogModel[]> { return Promise.all(catalog.map(m=>inspectCppModel(m.id,verify))) }
export async function downloadCppModel(id:string,ownerId:number,notify:(m:CatalogModel)=>void) {
  const model=modelById(id)
  if(active.size)throw Error('J? existe um download em andamento.')
  const already=await inspectCppModel(id,true)
  if(already.status==='available')return already
  if(already.status==='unverified')throw Error('O modelo j? est? instalado. Verifique sua integridade antes de baixar.')
  const target=await cppUserModelPath(id), part=`${target}.${randomUUID()}.part`, controller=new AbortController()
  active.set(id,{controller,ownerId}); progress={id,downloadBytes:0}
  try {
  if((await existing(id)))throw Error('Modelo j? existe. Verifique ou repare antes de baixar.')
  await mkdir(path.dirname(target),{recursive:true})
  if(model.expectedBytes) { try { const disk=await statfs(path.dirname(target)); if(disk.bavail*disk.bsize<model.expectedBytes)throw Error('Espa?o insuficiente.') } catch(e) { if((e as Error).message==='Espa?o insuficiente.')throw e } }
    const response=await fetch(model.url,{signal:controller.signal})
    if(!response.ok||!response.body)throw Error(`Falha HTTP ${response.status}.`)
    const length=Number(response.headers.get('content-length'))
    const total=Number.isSafeInteger(length)&&length>0?length:undefined
    let bytes=0
    const counter=new Transform({transform(chunk:Buffer,_encoding,callback){bytes+=chunk.length;progress={id,downloadBytes:bytes,downloadTotal:total};notify({...model,status:'unverified',downloadBytes:bytes,downloadTotal:total,message:'Baixando'});callback(null,chunk)}})
    await pipeline(Readable.fromWeb(response.body as never),counter,createWriteStream(part,{flags:'wx'}),{signal:controller.signal})
    if(total!==undefined&&bytes!==total)throw Error('Arquivo incompleto.')
    if(model.expectedBytes!==undefined&&bytes!==model.expectedBytes)throw Error('Tamanho do modelo divergente.')
    notify({...model,status:'unverified',downloadBytes:bytes,downloadTotal:total,message:'Verificando integridade'})
    if(await digest(part)!==model.sha256)throw Error('SHA-256 divergente.')
    if(controller.signal.aborted)throw Error('Download cancelado.')
    await rename(part,target)
    const info=await inspectCppModel(id,true);notify(info);return info
  } finally { progress=null;active.delete(id);await unlink(part).catch(()=>undefined) }
}
export function cancelCppDownload(id:string,ownerId:number) { const item=active.get(id);if(!item||item.ownerId!==ownerId)return false;item.controller.abort();return true }
export async function deleteCppModel(id:string) { modelById(id);if(active.size)throw Error('Download em andamento.');const found=await existing(id);if(!found)return;if(found.location!=='user')throw Error('Modelo legado ou incorporado n?o pode ser exclu?do.');await unlink(found.file);verified.clear() }
