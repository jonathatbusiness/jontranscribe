import { copyFile, lstat, mkdtemp, rm, stat, realpath, readFile, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import { verifyModel } from './models'
import { cppExecutablePath, translationExecutablePath, translationModelPath } from './cpp-paths'
import { inspectCppModel, isModelDownloadActive, resolveCppModelPath } from './cpp-models'
import { languageById, languageByWhisperCode, transcribableLanguages } from '../shared/languages'
import { TRANSLATION_MODEL_NAME } from './translation-models'
import { timestampMilliseconds } from '../shared/transcript-timestamps'
import { alignTranslatedUnits, buildTranslationUnits, type TranslationUnit, type AlignedSubtitle } from '../shared/translation-segmentation'
import { addHistory } from './storage'
import type { TranscriptionConfig, TranscriptionEvent, TranscriptionStartResult, JobStatus } from '../shared/transcription'
type Update = Omit<TranscriptionEvent,'jobId'|'elapsedSeconds'|'model'|'device'|'backendId'>
type Send = (e: TranscriptionEvent) => void
interface Job { id:string; ownerId:number; config:TranscriptionConfig; deviceName:string; gpuConfirmed:boolean; status:JobStatus; startedAt:number; child?:ChildProcess; cancelRequested:boolean; send:Send; killer?:Promise<void> }
const jobs = new Map<string,Job>()
export const isTranscriptionActive = () => jobs.size > 0
const formats = new Set(['txt','srt','vtt','json','tsv'])
const key = (p:string) => process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p)
const targetFor = (c:TranscriptionConfig,f:string) => path.join(c.outputDir,`${c.baseName}${c.task==='translate'&&c.targetLanguage?'.'+c.targetLanguage:''}.${f}`)
function codeOf(e:unknown) { return (e as NodeJS.ErrnoException)?.code }
async function exists(p:string) { try { await lstat(p); return true } catch(e) { if(codeOf(e)==='ENOENT') return false; throw e } }
export async function findConflicts(c:TranscriptionConfig) {
  const result:string[]=[]
  for(const f of c.formats) { const p=targetFor(c,f); if(await exists(p)) result.push(p) }
  return result
}
export function validateTranscriptionConfig(v:unknown):TranscriptionConfig {
  if(!v||typeof v!=='object') throw Error('Configura??o inv?lida.')
  const c=v as Record<string,unknown>
  if(c.backendId!=='python-cpu'&&c.backendId!=='cpp-cpu'&&c.backendId!=='cpp-vulkan') throw Error('Backend inv?lido.')
  for(const k of ['sourcePath','model','language','outputDir','baseName','ffmpegPath',...(c.backendId==='python-cpu'?['pythonExecutable']:[])]) if(typeof c[k]!=='string'||!(c[k] as string).trim()) throw Error('Configura??o incompleta.')
  if(c.task!=='transcribe'&&c.task!=='translate') throw Error('Tarefa inv?lida.')
  if(!Array.isArray(c.formats)||!c.formats.length||c.formats.some(f=>typeof f!=='string'||!formats.has(f))) throw Error('Formato inv?lido.')
  for(const k of ['sourcePath','outputDir','ffmpegPath',...(c.backendId==='python-cpu'?['pythonExecutable']:[])]) if(!path.isAbsolute(c[k] as string)) throw Error('Caminhos devem ser absolutos.')
  const name=c.baseName as string
  // eslint-disable-next-line no-control-regex
  if(/[<>:"/\\|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw Error('Nome de sa?da inv?lido.')
  if(!/^[a-z0-9.-]+$/i.test(c.model as string)||!(c.language==='auto'||(typeof c.language==='string'&&transcribableLanguages.some(l=>l.id===c.language)))) throw Error('Modelo ou idioma inv?lido.')
  if(c.task==='translate'&&!(typeof c.targetLanguage==='string'&&languageById.get(c.targetLanguage)?.supportsTranslation)) throw Error('Idioma de destino inv?lido.')
  if(c.task==='translate'&&c.backendId==='python-cpu') throw Error('A tradu??o usa Whisper.cpp para reconhecer o ?udio e n?o aceita o backend Python.')
  if(c.task==='translate'&&(c.formats as string[]).includes('tsv')) throw Error('TSV n?o est? dispon?vel para tradu??o.')
  if(c.backendId!=='python-cpu'&&(c.formats as string[]).includes('tsv')) throw Error('TSV n?o est? dispon?vel para Whisper.cpp.')
  if(c.selectionId!==undefined&&typeof c.selectionId!=='string') throw Error('Sele??o de dispositivo inv?lida.')
  if(c.deviceIndex!==undefined&&(!Number.isSafeInteger(c.deviceIndex)||Number(c.deviceIndex)<0||c.backendId!=='cpp-vulkan')) throw Error('?ndice de dispositivo inv?lido.')
  if(c.durationSeconds!==undefined&&(typeof c.durationSeconds!=='number'||!Number.isFinite(c.durationSeconds)||c.durationSeconds<=0)) throw Error('Dura??o inv?lida.')
  if(c.allowModelDownload!==undefined&&typeof c.allowModelDownload!=='boolean') throw Error('Autoriza??o inv?lida.')
  if(c.authorizedConflicts!==undefined&&(!Array.isArray(c.authorizedConflicts)||c.authorizedConflicts.some(p=>typeof p!=='string'||!path.isAbsolute(p)))) throw Error('Conflitos inv?lidos.')
  return {...c, formats:[...new Set(c.formats)], authorizedConflicts:c.authorizedConflicts||[]} as unknown as TranscriptionConfig
}
function publish(j:Job,u:Update) {
  if(j.cancelRequested&&!['cancelling','cancelled','failed'].includes(u.status)) return
  j.status=u.status
  const device=j.status==='translating'?'CPU':j.deviceName
  try { j.send({...u,jobId:j.id,backendId:j.config.backendId,elapsedSeconds:Math.floor((Date.now()-j.startedAt)/1000),model:j.config.model,device,transcriptionDevice:j.deviceName}) } catch { /* janela encerrada */ }
}
export function startTranscription(id:string,ownerId:number,c:TranscriptionConfig,send:Send,deviceName='Processador'):TranscriptionStartResult {
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw Error('ID inv?lido.')
  if(jobs.size||isModelDownloadActive()) throw Error('J? existe uma tarefa em andamento.')
  const j:Job={id,ownerId,config:validateTranscriptionConfig(c),deviceName,gpuConfirmed:false,status:'preparing',startedAt:Date.now(),cancelRequested:false,send}
  jobs.set(id,j); setImmediate(()=>void run(j)); return {jobId:id,accepted:true}
}
function ensureActive(j:Job) { if(j.cancelRequested) throw Error('Cancelada.') }
function terminate(j:Job) {
  const child=j.child
  if(!child?.pid) return
  if(process.platform==='win32') {
    j.killer=new Promise<void>(resolve=>{
      const killer=spawn('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{shell:false,windowsHide:true,stdio:'ignore'})
      killer.once('error',()=>{child.kill();resolve()})
      killer.once('close',code=>{if(code!==0) child.kill();resolve()})
    })
  } else child.kill()
}
function runPython(j:Job,args:string[],onLine?:(line:string)=>void):Promise<void> {
  ensureActive(j)
  const pythonExecutable=j.config.pythonExecutable
  if(!pythonExecutable) throw Error('Python indispon?vel.')
  return new Promise((resolve,reject)=>{
    const child=spawn(pythonExecutable,args,{shell:false,windowsHide:true,env:{...process.env,PYTHONIOENCODING:'utf-8',PYTHONUTF8:'1',PYTHONUNBUFFERED:'1',PATH:[path.dirname(j.config.ffmpegPath),process.env.PATH||''].join(path.delimiter)}})
    j.child=child
    let buffer='', stderr='', failure:Error|undefined
    child.stdout?.setEncoding('utf8').on('data',(d:string)=>{
      if(!onLine) return
      buffer+=d; const lines=buffer.split(/\r?\n/); buffer=lines.pop()||''; for(const line of lines) onLine(line)
    })
    child.stderr?.setEncoding('utf8').on('data',(d:string)=>{stderr=(stderr+d).slice(-10000)})
    child.once('error',e=>{failure=e})
    child.once('close',code=>{j.child=undefined;if(buffer)onLine?.(buffer);if(failure||code!==0)reject(failure||Error(stderr||`Whisper encerrou com c?digo ${code}.`));else resolve()})
  })
}
function runExternal(j:Job, executable:string, args:string[], cwd?:string, onStderrLine?:(line:string)=>void):Promise<void> {
  ensureActive(j)
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,args,{cwd,shell:false,windowsHide:true})
    j.child=child
    let buffer='',stderr='',failure:Error|undefined
    child.stdout?.on('data',()=>{ /* consumir stdout */ })
    child.stderr?.setEncoding('utf8').on('data',(chunk:string)=>{
      stderr=(stderr+chunk).slice(-10000)
      buffer+=chunk
      const lines=buffer.split(/\r?\n/);buffer=lines.pop()||''
      for(const line of lines)onStderrLine?.(line)
    })
    child.once('error',error=>{failure=error})
    child.once('close',code=>{
      j.child=undefined
      if(buffer)onStderrLine?.(buffer)
      if(failure||code!==0)reject(failure||Error(stderr||`Processo encerrou com c?digo ${code}.`))
      else resolve()
    })
  })
}
const cppLanguage = (language:string) => ({Portuguese:'pt',English:'en',Spanish:'es'} as Record<string,string>)[language]||language
const progressPattern = /whisper_print_progress_callback:\s*progress\s*=\s*(\d{1,3})%/
type Segment = { id:number; startMs:number; endMs:number; text:string; translatedText?:string }
async function readTranscript(j:Job,temp:string,prefix:string):Promise<{segments:Segment[];sourceLanguage:string}> {
  type JsonSegment={start?:number|string;end?:number|string;text?:string;timestamps?:{from?:string;to?:string};offsets?:{from?:number;to?:number}}
  const value=JSON.parse(await readFile(path.join(temp,prefix+'.json'),'utf8')) as {segments?:JsonSegment[];transcription?:JsonSegment[];language?:string;result?:{language?:string}}
  let raw:JsonSegment[]=[];let detected=''
  if(Array.isArray(value.segments)){raw=value.segments;detected=String(value.language||'')}
  else if(Array.isArray(value.transcription)){raw=value.transcription;detected=String(value.result?.language||value.language||'')}
  if(!raw.length)throw Error('Whisper n?o produziu segmentos de transcri??o.')
  let previousStart=-1,previousEnd=-1
  const segments=raw.map((item,index)=>{
    const start=item.start!==undefined?timestampMilliseconds(item.start,'seconds'):item.timestamps?.from!==undefined?timestampMilliseconds(item.timestamps.from):item.offsets?.from
    const end=item.end!==undefined?timestampMilliseconds(item.end,'seconds'):item.timestamps?.to!==undefined?timestampMilliseconds(item.timestamps.to):item.offsets?.to
    if(typeof start!=='number'||typeof end!=='number'||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<start||start<previousStart||end<previousEnd)throw Error('Timestamps inv?lidos ou fora de ordem.')
    previousStart=start;previousEnd=end
    return{id:index,startMs:start,endMs:end,text:typeof item.text==='string'?item.text.trim():''}
  }).filter(item=>item.text)
  if(!segments.length)throw Error('Whisper n?o produziu segmentos v?lidos.')
  const sourceCode=j.config.language==='auto'?detected:j.config.language
  const lang=languageByWhisperCode.get(sourceCode)||languageById.get(sourceCode)
  if(!lang?.translationCode)throw Error(`O idioma detectado (${sourceCode||'desconhecido'}) n?o ? compat?vel com tradu??o.`)
  const target=languageById.get(j.config.targetLanguage||'')
  if(!target?.translationCode)throw Error('Idioma de destino inv?lido.')
  if(lang.translationCode===target.translationCode)throw Error(`O ?udio j? est? em ${lang.label}. Escolha outro destino ou use Transcrever.`)
  return{segments,sourceLanguage:lang.id}
}
async function runTranslator(j:Job,source:string,target:string,segments:TranslationUnit[]):Promise<TranslationUnit[]> {
  ensureActive(j)
  const model=await translationModelPath()
  return new Promise((resolve,reject)=>{
    const executable=translationExecutablePath()
    const child=spawn(executable,[model,path.join(model,'sentencepiece.bpe.model')],{shell:false,windowsHide:true,cwd:path.dirname(executable),stdio:['pipe','pipe','pipe']})
    j.child=child
    let out='',err='',failure:Error|undefined,done=false,result:TranslationUnit[]|undefined
    const finish=(e?:Error,value?:TranslationUnit[])=>{if(done)return;done=true;j.child=undefined;if(e)reject(e);else resolve(value!)}
    const parseLine=(line:string)=>{if(!line.trim())return;const message=JSON.parse(line);if(message.type==='progress'){const known=message.total===segments.length;publish(j,{status:'translating',message:'Traduzindo localmente na CPU.',percentage:known?Math.min(100,Math.floor(message.completed/message.total*100)):undefined,translatedUnits:known?message.completed:undefined,totalUnits:segments.length,indeterminate:!known})}else if(message.type==='result'){if(result)throw Error('O tradutor retornou mais de um resultado.');if(!Array.isArray(message.translations)||message.translations.length!==segments.length||message.translations.some((value:unknown)=>typeof value!=='string'||!value.trim()))throw Error('Resultado do tradutor inv?lido.');result=segments.map((segment,index)=>({...segment,translatedText:message.translations[index]}))}else if(message.type==='error')throw Error(typeof message.message==='string'?message.message:'Falha no tradutor.')}
    child.stdout?.setEncoding('utf8').on('data',(chunk:string)=>{out+=chunk;const lines=out.split(/\r?\n/);out=lines.pop()||'';for(const line of lines){try{parseLine(line)}catch(e){failure=e instanceof Error?e:Error(String(e))}}})
    child.stderr?.setEncoding('utf8').on('data',(chunk:string)=>{err=(err+chunk).slice(-10000)})
    child.once('error',e=>{failure=e})
    child.once('close',code=>{j.child=undefined;if(out.trim()&&!failure){try{parseLine(out)}catch(e){failure=e instanceof Error?e:Error(String(e))}}if(failure||code!==0)finish(failure||Error(err||`Tradutor encerrou com c?digo ${code}.`));else if(result)finish(undefined,result);else finish(Error('Tradutor n?o retornou resultado.'))})
    child.stdin?.on('error',e=>{if(!j.cancelRequested)failure=e})
    child.stdin?.end(JSON.stringify({source,target,threads:Math.max(1,Math.min(availableParallelism(),16)),segments:segments.map(s=>s.text)})+'\n','utf8')
  })
}
function formatTime(ms:number,vtt=false):string { const n=Math.max(0,Math.round(ms));const h=Math.floor(n/3600000),m=Math.floor(n%3600000/60000),s=Math.floor(n%60000/1000),f=n%1000;return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}${vtt?'.':','}${String(f).padStart(3,'0')}` }
async function writeTranslatedOutputs(temp:string,prefix:string,formats:string[],segments:Segment[],units:TranslationUnit[],subtitles:AlignedSubtitle[],sourceLanguage:string,targetLanguage:string) {
  const metadata={sourceLanguage,sourceLanguageName:languageById.get(sourceLanguage)?.label||sourceLanguage,targetLanguage,targetLanguageName:languageById.get(targetLanguage)?.label||targetLanguage,translationModel:TRANSLATION_MODEL_NAME}
  for(const format of formats){let content=''
    if(format==='txt')content=units.map(s=>s.translatedText).join('\n')+'\n'
    else if(format==='srt')content=subtitles.map(s=>`${s.id}\n${formatTime(s.startMs)} --> ${formatTime(s.endMs)}\n${s.text}\n`).join('\n')
    else if(format==='vtt')content='WEBVTT\n\n'+subtitles.map(s=>`${s.id}\n${formatTime(s.startMs,true)} --> ${formatTime(s.endMs,true)}\n${s.text}\n`).join('\n')
    else if(format==='json')content=JSON.stringify({...metadata,segments,translationUnits:units,subtitles},null,2)+'\n'
    else throw Error(`Formato indispon?vel para tradu??o: ${format}`)
    await writeFile(path.join(temp,prefix+'.'+format),content,'utf8')
  }
}
function progressReporter(j:Job,startedAt:number) {
  const speeds:number[]=[];let previousPosition=0,previousPercentage=-1
  return (seconds:number|undefined,percentageInput:number,nativePercentage=false) => {
    if(j.cancelRequested||!Number.isFinite(percentageInput)||(!nativePercentage&&(!j.config.durationSeconds||typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<previousPosition)))return
    const duration=j.config.durationSeconds
    const percentage=Math.min(99,Math.max(previousPercentage,Math.floor(percentageInput)))
    if(seconds===undefined||!duration){previousPercentage=percentage;publish(j,{status:'transcribing',message:'Transcrevendo com Whisper.cpp.',percentage,nativePercentage,indeterminate:false});return}
    const effectiveElapsedSeconds=Math.max((Date.now()-startedAt)/1000,0.001)
    const instantSpeed=seconds/effectiveElapsedSeconds
    if(Number.isFinite(instantSpeed)&&instantSpeed>0){speeds.push(instantSpeed);if(speeds.length>5)speeds.shift()}
    const speed=speeds.length?speeds.reduce((sum,value)=>sum+value,0)/speeds.length:undefined
    previousPosition=seconds;previousPercentage=percentage
    publish(j,{status:'transcribing',message:'Transcrevendo com Whisper.',percentage,nativePercentage,processedSeconds:seconds,effectiveElapsedSeconds,speed,estimatedRemainingSeconds:speeds.length>=2&&speed?Math.max(0,(duration-seconds)/speed):undefined,indeterminate:false})
  }
}
async function run(j:Job) {
  let temp=''; const files:string[]=[]; let terminal:Update={status:'failed',message:'A transcri??o falhou.',indeterminate:false}
  const c=j.config
  try {
    ensureActive(j); publish(j,{status:'preparing',message:'Verificando arquivo e modelo.',indeterminate:true})
    const sourceStat=await stat(c.sourcePath); if(!sourceStat.isFile()) throw Error('Arquivo de origem inv?lido.')
    if(!(await stat(c.outputDir)).isDirectory()) throw Error('Pasta de sa?da inv?lida.')
    const sourceReal=await realpath(c.sourcePath); const outputReal=await realpath(c.outputDir)
    for(const f of c.formats) if(key(path.join(outputReal,path.basename(targetFor(c,f))))===key(sourceReal)) throw Error('A sa?da n?o pode substituir o arquivo original.')
    ensureActive(j)
    temp=await mkdtemp(path.join(tmpdir(),'jontranscribe-'))
    ensureActive(j)
    let outputPrefix=path.basename(c.sourcePath,path.extname(c.sourcePath))
    if(c.backendId==='python-cpu') {
      if(!c.pythonExecutable) throw Error('Python indispon?vel.')
      let info=await verifyModel(c.pythonExecutable,c.model,child=>{j.child=child})
      j.child=undefined; ensureActive(j)
      if(info.status==='error') throw Error(info.message||'Modelo inv?lido.')
      if(info.status!=='available') {
        if(!c.allowModelDownload) throw Error('O modelo precisa de download ou verifica??o. Autorize a opera??o e tente novamente.')
        publish(j,{status:'downloading-model',message:'Preparando ou baixando o modelo Whisper.',indeterminate:true})
        await runPython(j,['-c','import whisper,sys; whisper.load_model(sys.argv[1],device="cpu")',c.model]); ensureActive(j)
        info=await verifyModel(c.pythonExecutable,c.model,child=>{j.child=child});j.child=undefined;ensureActive(j)
        if(info.status==='error'||info.status==='not-downloaded')throw Error(info.message||'Modelo n?o dispon?vel ap?s prepara??o.')
      }
      const args=['-m','whisper',c.sourcePath,'--model',c.model,'--task',c.task==='translate'?'transcribe':c.task,'--device','cpu','--fp16','False','--verbose','True','--output_dir',temp,'--output_format',c.task==='translate'?'json':'all']
      if(c.language!=='auto')args.push('--language',c.language)
      publish(j,{status:'transcribing',message:'Transcrevendo com Whisper Python.',indeterminate:true})
      const report=progressReporter(j,Date.now())
      await runPython(j,args,line=>{
        if(!c.durationSeconds)return
        const m=line.match(/^\s*\[(?:(\d+):)?(\d{2}):(\d{2}(?:\.\d+)?)\s*-->\s*(?:(\d+):)?(\d{2}):(\d{2}(?:\.\d+)?)\]/)
        if(m){const seconds=Number(m[4]||0)*3600+Number(m[5])*60+Number(m[6]);report(seconds,seconds/c.durationSeconds*100)}
      }); ensureActive(j)
    } else {
      const model=await inspectCppModel(c.model,true)
      ensureActive(j)
      if(model.status!=='available')throw Error(model.message||'Modelo GGML small indispon?vel.')
      const wav=path.join(temp,'audio.wav')
      publish(j,{status:'preparing',message:'Preparando ?udio',indeterminate:true})
      await runExternal(j,c.ffmpegPath,['-nostdin','-i',c.sourcePath,'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',wav])
      ensureActive(j)
      const wavStat=await stat(wav);if(!wavStat.isFile()||wavStat.size<=44)throw Error('FFmpeg n?o produziu um WAV v?lido.')
      outputPrefix='resultado'
      const executable=cppExecutablePath(c.backendId)
      const args=['-m',await resolveCppModelPath(c.model),'-f',wav,'-l',cppLanguage(c.language),'-t',String(Math.max(1,Math.min(availableParallelism(),16))),'-pp','-of',path.join(temp,outputPrefix)]
      if(c.backendId==='cpp-cpu')args.push('-ng')
      if(c.backendId==='cpp-vulkan'&&c.deviceIndex!==undefined)args.push('-dev',String(c.deviceIndex))
      if(c.task==='translate')args.push('-oj')
      else { const outputFlags:Record<string,string>={txt:'-otxt',srt:'-osrt',vtt:'-ovtt',json:'-oj'};for(const format of c.formats)args.push(outputFlags[format]) }
      publish(j,{status:'transcribing',message:'Transcrevendo com Whisper.cpp.',indeterminate:true})
      const report=progressReporter(j,Date.now())
      await runExternal(j,executable,args,path.dirname(executable),line=>{
        if(c.backendId==='cpp-vulkan'&&/^whisper_backend_init_gpu: using .+ backend$/.test(line)&&!/^whisper_backend_init_gpu: using CPU/.test(line))j.gpuConfirmed=true
        if(/whisper_backend_init_gpu: (failed to initialize|no GPU found)/.test(line))j.gpuConfirmed=false
        const match=line.match(progressPattern)
        if(match){const percentage=Number(match[1]);if(percentage>=0&&percentage<=100)report(c.durationSeconds?c.durationSeconds*percentage/100:undefined,percentage,true)}
      });ensureActive(j)
    }
    let sourceLanguage=c.language
    if(c.task==='translate'){
      ensureActive(j)
      const transcript=await readTranscript(j,temp,outputPrefix);sourceLanguage=transcript.sourceLanguage
      const target=languageById.get(c.targetLanguage!)!
      publish(j,{status:'translating',message:'Organizando o texto.',indeterminate:true})
      const units=buildTranslationUnits(transcript.segments,sourceLanguage);ensureActive(j)
      publish(j,{status:'translating',sourceLanguage,targetLanguage:target.id,translationModel:TRANSLATION_MODEL_NAME,message:'Traduzindo localmente na CPU.',indeterminate:true})
      const translated=await runTranslator(j,languageById.get(sourceLanguage)!.translationCode!,target.translationCode!,units);ensureActive(j)
      publish(j,{status:'translating',message:'Sincronizando legendas.',indeterminate:true})
      const subtitles=alignTranslatedUnits(translated,transcript.segments,target.id);ensureActive(j)
      await writeTranslatedOutputs(temp,outputPrefix,c.formats,transcript.segments,translated,subtitles,sourceLanguage,target.id);ensureActive(j)
    }
    publish(j,{status:'exporting',message:'Exportando arquivos.',indeterminate:true})
    const authorized=new Set((c.authorizedConflicts||[]).map(key))
    const outputs=c.formats.map(f=>({source:path.join(temp,outputPrefix+'.'+f),target:targetFor(c,f)}))
    for(const o of outputs){if(!(await stat(o.source)).isFile())throw Error('Formato n?o gerado pelo Whisper.');if(await exists(o.target)){if(!authorized.has(key(o.target)))throw Error(`Conflito n?o autorizado: ${o.target}`);const t=await lstat(o.target);if(!t.isFile()||t.isSymbolicLink()||key(await realpath(o.target))===key(sourceReal)||(t.ino!==0&&t.ino===sourceStat.ino&&t.dev===sourceStat.dev))throw Error('Destino n?o seguro.')}}
    for(const o of outputs){await copyFile(o.source,o.target,authorized.has(key(o.target))?0:constants.COPYFILE_EXCL);files.push(o.target)}
    await addHistory({id:j.id,sourceName:path.basename(c.sourcePath),completedAt:new Date().toISOString(),mediaDurationSeconds:c.durationSeconds,elapsedSeconds:Math.floor((Date.now()-j.startedAt)/1000),backendId:c.backendId,deviceName:j.deviceName,model:c.model,language:sourceLanguage,targetLanguage:c.task==='translate'?c.targetLanguage:undefined,translationModel:c.task==='translate'?TRANSLATION_MODEL_NAME:undefined,task:c.task,files:[...files]})
    terminal={status:'completed',percentage:100,estimatedRemainingSeconds:0,message:c.task==='translate'?'Tradu??o conclu?da.':'Transcri??o conclu?da.',sourceLanguage,targetLanguage:c.targetLanguage,translationModel:c.task==='translate'?TRANSLATION_MODEL_NAME:undefined,files,indeterminate:false}
  }catch(e){terminal=j.cancelRequested?{status:'cancelled',message:'Transcri??o cancelada.',files,indeterminate:false}:{status:'failed',message:'A transcri??o falhou.',detail:e instanceof Error?e.message:'Erro inesperado.',files,indeterminate:false}}
  finally{if(j.killer)await j.killer;j.child=undefined;if(temp){try{await rm(temp,{recursive:true,force:true})}catch(e){terminal={status:'failed',message:'N?o foi poss?vel limpar os arquivos tempor?rios.',detail:String(e),files,indeterminate:false}}}jobs.delete(j.id);publish(j,terminal)}
}
export function cancelTranscription(id:string,ownerId:number){const j=jobs.get(id);if(!j||j.ownerId!==ownerId||!['preparing','downloading-model','transcribing','translating'].includes(j.status))return false;j.cancelRequested=true;publish(j,{status:'cancelling',message:'Cancelando tarefa.',indeterminate:true});terminate(j);return true}
