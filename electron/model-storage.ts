import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { access, lstat, mkdir, stat, statfs, unlink } from 'node:fs/promises'
import { statSync } from 'node:fs'
import { constants } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import path from 'node:path'
import { app } from 'electron'
import type { ModelStorageInfo, ModelStorageProgress } from '../shared/transcription'
import { catalog } from './cpp-models'
import { modelsBasePath } from './cpp-paths'
import { isModelDownloadActive, isCppModelVerificationActive } from './cpp-models'
import { isTranslationModelDownloadActive, isTranslationModelVerificationActive } from './translation-models'
import { isTranscriptionActive } from './transcription'
import { getPreferences, setPreferences } from './storage'

let transfer = false
export const isModelStorageBusy = () => transfer || isTranscriptionActive() || isModelDownloadActive() || isCppModelVerificationActive() || isTranslationModelDownloadActive() || isTranslationModelVerificationActive()
const cppPath = (base:string,id:string) => path.join(base,'whisper-cpp',`ggml-${id}.bin`)
const trPath = (base:string) => path.join(base,'translation','m2m100-418m-int8')
const cp = async (src:string,dst:string,total:number,done:{n:number},notify:(p:ModelStorageProgress)=>void,signal:AbortSignal) => {
  const hash=createHash('sha256'); await mkdir(path.dirname(dst),{recursive:true})
  const counter=new Transform({transform(chunk:Buffer,_e,cb){if(signal.aborted)return cb(Error('Transferência cancelada.'));hash.update(chunk);done.n+=chunk.length;notify({copiedBytes:done.n,totalBytes:total,phase:'copying'});cb(null,chunk)}})
  await pipeline(createReadStream(src),counter,createWriteStream(dst,{flags:'wx'}),{signal})
  return hash.digest('hex')
}
const digest=async(file:string)=>{const h=createHash('sha256');for await(const c of createReadStream(file))h.update(c);return h.digest('hex')}
const translationFiles=[['config.json','72901fbd8abd89fb5cf4a388f26fc681f5c4c58a1e1a88b30b879f107270e7ee'],['model.bin','590e9c7e229e84de8affe7b15487660a286d3d76e44a4ca10e33099b198d9a76'],['sentencepiece.bpe.model','d8f7c76ed2a5e0822be39f0a4f95a55eb19c78f4593ce609e2edbc2aea4d380a'],['shared_vocabulary.json','18916ac68f9ac8fbd5250ca603dcb3861aac8672924d93a8dadc82eb3147f941'],['LICENSE','52412d7bc7ce4157ea628bbaacb8829e0a9cb3c58f57f99176126bc8cf2bfc85']]
async function files(base:string){const out:{source:string;target:string;hash:string}[]=[];for(const m of catalog){const file=cppPath(base,m.id);try{if((await lstat(file)).isFile())out.push({source:file,target:cppPath(base,m.id),hash:m.sha256})}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}}
 const folder=trPath(base);for(const [name,hash] of translationFiles){const file=path.join(folder,name);try{if((await lstat(file)).isFile())out.push({source:file,target:path.join(folder,name),hash})}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}}return out}
export async function inspectStorage():Promise<ModelStorageInfo>{const base=await modelsBasePath();const custom=path.resolve(base)!==path.resolve(app.getPath('userData'),'models');if(!custom)await mkdir(base,{recursive:true});try{await access(base,constants.W_OK)}catch(e){if(custom)throw Error(`A pasta personalizada de modelos não está disponível: ${base}. ${String(e)}`);throw e}const current=await files(base);let usedBytes=0;for(const f of current)usedBytes+=(await stat(f.source)).size;const s=await statfs(base);return {directory:base,availableBytes:s.bavail*s.bsize,usedBytes,installedCount:new Set(current.map(f=>f.source.includes('whisper-cpp')?path.basename(f.source):'translation')).size,models:current.map(f=>path.relative(base,f.source)),destinationModels:[]}}
export async function validateStorageDestination(directory:string){if(!path.isAbsolute(directory))throw Error('Pasta inválida.');await mkdir(directory,{recursive:true});const real=await access(directory,constants.W_OK).then(()=>true,()=>false);if(!real)throw Error('Sem permissão de escrita na pasta selecionada.');const probe=path.join(directory,`.jontranscribe-write-${Date.now()}`);try{await import('node:fs/promises').then(fs=>fs.writeFile(probe,'ok',{flag:'wx'}))}finally{await unlink(probe).catch(()=>undefined)}const disk=await statfs(directory);const oldBase=await modelsBasePath(),old=await files(oldBase),target=await files(directory);return {directory,availableBytes:disk.bavail*disk.bsize,usedBytes:old.reduce((n,f)=>n+statSync(f.source).size,0),installedCount:new Set(old.map(f=>f.source.includes('whisper-cpp')?path.basename(f.source):'translation')).size,models:old.map(f=>path.relative(oldBase,f.source)),destinationModels:target.map(f=>path.relative(directory,f.source))}}
export async function changeStorage(directory:string,mode:'move'|'use',signal:AbortSignal,notify:(p:ModelStorageProgress)=>void){
 if(isModelStorageBusy())throw Error('Aguarde as tarefas com modelos terminarem.');
 transfer=true;const old=await modelsBasePath();
 try{if(path.resolve(old)===path.resolve(directory))throw Error('A pasta selecionada já está configurada.');const info=await validateStorageDestination(directory);const sources=await files(old);if(mode==='move'&&info.destinationModels.length)throw Error('O destino contém arquivos de modelos já catalogados.');const total=sources.reduce((n,f)=>n+statSync(f.source).size,0);if(mode==='move'&&total>info.availableBytes)throw Error('Espaço insuficiente no destino.');const written:string[]=[];
 if(mode==='move'){for(const file of sources){if(signal.aborted)throw Error('Transferência cancelada.');const dst=path.join(directory,path.relative(old,file.source));const h=await cp(file.source,dst,total,{n:0},notify,signal);written.push(dst);if(h!==file.hash)throw Error('Falha na verificação do arquivo copiado.')}notify({copiedBytes:total,totalBytes:total,phase:'verifying'});for(const file of sources){if(await digest(path.join(directory,path.relative(old,file.source)))!==file.hash)throw Error('Integridade divergente no destino.')}if(signal.aborted)throw Error('Transferência cancelada.');}
 try{await setPreferences({...await getPreferences(),modelsDirectory:directory})}catch(e){for(const file of written)await unlink(file).catch(()=>undefined);throw e}
 if(mode==='move')for(const file of sources)await unlink(file.source)
 }finally{transfer=false}
}
