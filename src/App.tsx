import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, FileAudio, FileVideo, FolderOpen, HardDrive, History, Plus, Settings, UploadCloud } from 'lucide-react'
import type { BackendId, ModelInfo, ProcessingDevice, TranscriptionConfig, TranscriptionEvent, UserPreferences } from '../shared/transcription'
import { ACTIVE_JOB_STATUSES, TERMINAL_JOB_STATUSES } from '../shared/transcription'
import { HistoryPage, ModelsPage, SettingsPage } from './Pages'
import { SearchableSelect } from './SearchableSelect'
import { languageById, orderLanguages, transcribableLanguages, translatableLanguages } from '../shared/languages'
import './App.css'
type DependencyResult={id:'python'|'ffmpeg'|'whisper'|'cpp-cpu'|'cpp-vulkan';status:'checking'|'installed'|'missing'|'incompatible'|'installing'|'error';version?:string;executablePath?:string;message?:string}
const Button=({children,disabled=false,onClick,primary=false}:{children:ReactNode;disabled?:boolean;onClick?:()=>void;primary?:boolean})=><button className={`button ${primary?'primary':''}`} disabled={disabled} onClick={onClick}>{children}</button>
type Section='new'|'history'|'models'|'settings'
const sections:Record<Section,{title:string;icon:typeof Plus}>={new:{title:'Nova transcrição',icon:Plus},history:{title:'Histórico',icon:History},models:{title:'Modelos de IA',icon:HardDrive},settings:{title:'Configurações',icon:Settings}}
const Shell=({children,section,onSectionChange}:{children:ReactNode;section:Section;onSectionChange:(section:Section)=>void})=><div className="shell"><aside className="sidebar"><div className="sidebar-brand"><span className="brand-mark"><AudioLines size={19}/></span>JonTranscribe</div><nav aria-label="Navegação principal">{(['new','history','models'] as Section[]).map(key=>{const Icon=sections[key].icon;return <button key={key} type="button" className={`nav-item ${section===key?'active':''}`} aria-current={section===key?'page':undefined} onClick={()=>onSectionChange(key)}><Icon size={19}/>{sections[key].title}</button>})}</nav><div className="sidebar-bottom"><button type="button" className={`nav-item ${section==='settings'?'active':''}`} aria-current={section==='settings'?'page':undefined} onClick={()=>onSectionChange('settings')}><Settings size={19}/>Configurações</button></div></aside><div className="content"><header className="topbar">{sections[section].title}</header><div className="content-scroll">{children}</div></div></div>
function Setup({results,onRetry}:{results:DependencyResult[];onRetry:()=>void}) {
  const [busy,setBusy]=useState<'python'|'ffmpeg'|'whisper'|null>(null)
  const [error,setError]=useState('')
  const [winget,setWinget]=useState(false)
  const lock=useRef(false)
  const python=results.find(r=>r.id==='python'&&r.status==='installed')?.executablePath
  const cppReady=results.some(r=>r.id==='cpp-cpu'&&r.status==='installed')
  useEffect(()=>{void window.jonTranscribe.getCapabilities().then(r=>setWinget(r.winget)).catch(()=>setWinget(false))},[])
  const install=async(id:'python'|'ffmpeg'|'whisper')=>{
    if(lock.current||!window.confirm(`Instalar ${id} neste computador?`))return
    lock.current=true;setBusy(id);setError('')
    try{const r=await window.jonTranscribe.installDependency(id,python);if(!r.success)throw Error(r.error||r.output||'Instalação falhou.');onRetry()}
    catch(e){setError(e instanceof Error?e.message:'Falha na instalação.')}
    finally{lock.current=false;setBusy(null)}
  }
  return <main className="page"><section className="setup"><small>CONFIGURAÇÃO INICIAL</small><h2>Prepare seu ambiente</h2><p className="lead">FFmpeg e pelo menos um motor de transcrição são necessários.</p><div className="dependency-list">{results.map(r=><div className="dependency-card" key={r.id}><div className="dependency-icon"><AudioLines size={20}/></div><div><h3>{r.id}</h3><p>{r.message||r.version||'Dependência não disponível.'}</p></div><span className={`status ${r.status==='installed'?'completed':''}`}><i/> {r.status==='installed'?'Instalado':busy===r.id?'Instalando…':r.id==='cpp-vulkan'||(cppReady&&(r.id==='python'||r.id==='whisper'))?'Opcional':'Configuração necessária'}</span>{r.status!=='installed'&&r.id!=='cpp-cpu'&&r.id!=='cpp-vulkan'&&<><Button disabled={!!busy||(r.id==='whisper'?!python:!winget)} onClick={()=>void install(r.id as 'python'|'ffmpeg'|'whisper')}>Instalar</Button><Button disabled={!!busy} onClick={()=>void window.jonTranscribe.openManualGuide(r.id as 'python'|'ffmpeg'|'whisper').catch(e=>setError(String(e)))}>Manual</Button></>}</div>)}</div>{error&&<p role="alert">{error}</p>}<div className="setup-footer"><span>{results.filter(r=>r.status==='installed').length} de {results.length} componentes encontrados</span><Button disabled={!!busy} onClick={onRetry}>Verificar novamente</Button></div></section></main>
}
type Media={path:string;name?:string;extension?:string;size?:number;duration?:number}
function MainPage({python,ffmpeg,availableBackends,prefs,onPrefsChange,onOpenModels,visible}:{python:string;ffmpeg:string;availableBackends:BackendId[];prefs:UserPreferences;onPrefsChange:(value:UserPreferences)=>void;onOpenModels:()=>void;visible:boolean}) {
  const [media,setMedia]=useState<Media|null>(null)
  const [dragging,setDragging]=useState(false)
  const [name,setName]=useState('')
  const [folder,setFolder]=useState(prefs.outputDirectory)
  const [formats,setFormats]=useState(prefs.formatsByBackend['cpp-cpu']||['txt'])
  const [selectionId,setSelectionId]=useState(prefs.deviceId)
  const [devices,setDevices]=useState<ProcessingDevice[]>([])
  const [deviceDiagnostic,setDeviceDiagnostic]=useState<'checking'|'available'|'unavailable'|'error'>('checking')
  const selectedDevice=selectionId==='auto'?devices.find(d=>d.id==='cpp-vulkan-default'&&d.available)||devices.find(d=>d.id==='cpp-cpu'&&d.available):devices.find(d=>d.id===selectionId&&d.available)
  const backendId:BackendId=selectedDevice?.backendId||availableBackends[0]||'cpp-cpu'
  const [model,setModel]=useState(prefs.modelsByBackend['cpp-cpu']||'small')
  const [language,setLanguage]=useState(prefs.language)
  const [targetLanguage,setTargetLanguage]=useState(prefs.targetLanguage||'pt')
  const [task,setTask]=useState<'transcribe'|'translate'>(prefs.task)
  const [translationModel,setTranslationModel]=useState<{status:string;sizeBytes:number;downloadedBytes?:number;message?:string}|null>(null)
  const [job,setJob]=useState<TranscriptionEvent|null>(null)
  const [exportFile,setExportFile]=useState('')
  const [message,setMessage]=useState('')
  const [starting,setStarting]=useState(false)
  const [selecting,setSelecting]=useState(false)
  const [cancelPending,setCancelPending]=useState(false)
  const [models,setModels]=useState<ModelInfo[]>([])
  const [modelsLoading,setModelsLoading]=useState(true)
  const [modelsError,setModelsError]=useState('')
  const [elapsed,setElapsed]=useState(0)
  const activeJobId=useRef<string|null>(null)
  const translationCheck=useRef(false)
  const startLock=useRef(false)
  const cancelLock=useRef(false)
  const selectionLock=useRef(false)
  const startedAt=useRef(0)
  const isRunning=starting||Boolean(job&&ACTIVE_JOB_STATUSES.includes(job.status))
  useEffect(()=>{if(isRunning)return;setLanguage(prefs.language);setTargetLanguage(prefs.targetLanguage||'pt');setTask(prefs.task);setFolder(prefs.outputDirectory);setSelectionId(prefs.deviceId)},[prefs.language,prefs.targetLanguage,prefs.task,prefs.outputDirectory,prefs.deviceId,isRunning])
  useEffect(()=>{if(isRunning)return;const preferred=prefs.modelsByBackend[backendId];if(preferred)setModel(preferred);setFormats(prefs.formatsByBackend[backendId]||['txt'])},[backendId,prefs.modelsByBackend,prefs.formatsByBackend,isRunning])
  const updatePrefs=useCallback((patch:Partial<UserPreferences>)=>onPrefsChange({...prefs,...patch}),[onPrefsChange,prefs])
  useEffect(()=>{if(task==='translate'&&selectionId==='python-cpu'){setSelectionId('auto');updatePrefs({deviceId:'auto'})}},[task,selectionId,updatePrefs])
  const refreshDevices=useCallback(async()=>{setDeviceDiagnostic('checking');try{const result=await window.jonTranscribe.listDevices(prefs.experimentalPython);setDevices(result.devices);setDeviceDiagnostic(result.diagnostic.status)}catch{setDeviceDiagnostic('error')}},[prefs.experimentalPython])
  useEffect(()=>{if(devices.length&&selectionId!=='auto'&&!devices.some(d=>d.id===selectionId&&d.available)){setSelectionId('auto');onPrefsChange({...prefs,deviceId:'auto'});setMessage('Dispositivo salvo indisponível. Automático foi selecionado.')}},[devices,selectionId,onPrefsChange,prefs])
  const refreshModels=useCallback(async()=>{
    setModelsLoading(true);setModelsError('')
    try {
      const result=await window.jonTranscribe.detectModels(backendId,python)
      setModels(result)
      setModel(current=>result.some(m=>m.id===current&&m.status!=='error')?current:result.find(m=>m.id==='small'&&m.status!=='error')?.id||result.find(m=>m.status!=='error')?.id||'')
    } catch(e) {setModels([]);setModelsError(e instanceof Error?e.message:'Falha ao consultar modelos.')}
    finally {setModelsLoading(false)}
  },[backendId,python])
  useEffect(()=>{if(visible){void refreshModels();void refreshDevices()}},[visible,refreshModels,refreshDevices])
  useEffect(()=>{if(!visible)return;void window.jonTranscribe.getTranslationModel(false).then(setTranslationModel).catch(e=>setModelsError(e instanceof Error?e.message:'Falha ao consultar o tradutor.'));return window.jonTranscribe.onTranslationModelProgress(setTranslationModel)},[visible])
  useEffect(()=>{if(task!=='translate'||translationModel?.status!=='unverified'||translationCheck.current)return;translationCheck.current=true;setTranslationModel({...translationModel,status:'checking',message:'Verificando a integridade do modelo instalado…'});void window.jonTranscribe.getTranslationModel(true).then(setTranslationModel).catch(e=>setTranslationModel({...translationModel,status:'error',message:e instanceof Error?e.message:'Falha ao verificar o modelo.'})).finally(()=>{translationCheck.current=false})},[task,translationModel])
  useEffect(()=>window.jonTranscribe.onTranscriptionStatus(update=>{
    if(activeJobId.current!==update.jobId)return
    setJob(previous=>!previous||previous.jobId!==update.jobId?update:{...previous,...(previous.status!==update.status||previous.message!==update.message&&/Organizando|Sincronizando/u.test(update.message||'')?{percentage:undefined,estimatedRemainingSeconds:undefined,processedSeconds:undefined,speed:undefined,translatedUnits:undefined,totalUnits:undefined,indeterminate:true}:{}),...update})
    if(TERMINAL_JOB_STATUSES.includes(update.status)) {
      activeJobId.current=null;startLock.current=false;setStarting(false);setElapsed(update.elapsedSeconds??Math.floor((Date.now()-startedAt.current)/1000));void refreshModels();void refreshDevices()
    }
  }),[refreshModels,refreshDevices])
  const jobActive=Boolean(job&&ACTIVE_JOB_STATUSES.includes(job.status))
  useEffect(()=>{
    if(!jobActive)return
    const timer=window.setInterval(()=>{if(activeJobId.current)setElapsed(Math.floor((Date.now()-startedAt.current)/1000))},1000)
    return ()=>window.clearInterval(timer)
  },[jobActive])
  const selectMediaPath=async(p:string)=>{
    const result=await window.jonTranscribe.validateMedia(p,ffmpeg)
    if(!result.valid){setMessage(result.message||'Arquivo inválido.');return}
    setMedia(result);setName(result.name?.replace(/\.[^.]+$/,'')||'');setMessage('')
  }
  const select=async(action:()=>Promise<void>)=>{
    if(startLock.current||selectionLock.current||isRunning)return
    selectionLock.current=true;setSelecting(true)
    try{await action()}catch(e){setMessage(e instanceof Error?e.message:'Falha ao selecionar arquivo.')}
    finally{selectionLock.current=false;setSelecting(false)}
  }
  const choose=()=>select(async()=>{const p=await window.jonTranscribe.chooseMedia();if(p)await selectMediaPath(p)})
  const chooseFolder=()=>select(async()=>{const p=await window.jonTranscribe.chooseFolder();if(p){const result=await window.jonTranscribe.validateOutput(p);if(!result.valid)throw Error(result.message||'Pasta inválida.');setFolder(p);updatePrefs({outputDirectory:p});setMessage('')}})
  const selectedModel=models.find(m=>m.id===model)
  const validName=name.trim()&&!/[<>:"/\\|?*]/.test(name)&&!/[. ]$/.test(name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  const sameLanguage=task==='translate'&&language!=='auto'&&languageById.get(language)?.translationCode===languageById.get(targetLanguage)?.translationCode
  const canStart=Boolean(selectedDevice&&media&&folder&&validName&&formats.length&&!isRunning&&!selecting&&!modelsLoading&&selectedModel&&selectedModel.status!=='error'&&(backendId==='python-cpu'||selectedModel.status!=='not-downloaded')&&!(task==='translate'&&(backendId==='python-cpu'||translationModel?.status!=='available'))&&!sameLanguage)
  const start=async()=>{
    if(!media||!canStart||startLock.current||selectionLock.current)return
    startLock.current=true;setStarting(true);let jobId:string|null=null
    try {
      const allowModelDownload=backendId==='python-cpu'&&selectedModel?.status!=='available'
      if(allowModelDownload&&!window.confirm('O modelo será verificado e poderá precisar de download pela internet. Continuar?'))return
      const config:TranscriptionConfig={sourcePath:media.path,backendId,selectionId,pythonExecutable:backendId==='python-cpu'?python:undefined,model,language,targetLanguage,task,outputDir:folder,baseName:name,formats:[...formats],ffmpegPath:ffmpeg,durationSeconds:media.duration&&media.duration>0?media.duration:undefined,allowModelDownload}
      const conflicts=await window.jonTranscribe.findConflicts(config)
      if(conflicts.length&&!window.confirm('Sobrescrever somente estes arquivos?\n'+conflicts.join('\n')))return
      config.authorizedConflicts=conflicts
      jobId=crypto.randomUUID();activeJobId.current=jobId;startedAt.current=Date.now();setElapsed(0);setMessage('')
      setJob({jobId,status:'preparing',backendId,message:'Preparando a tarefa.',indeterminate:true,elapsedSeconds:0,model,device:selectedDevice?.name})
      const result=await window.jonTranscribe.startTranscription(jobId,config)
      if(!result.accepted||result.jobId!==jobId)throw Error('A tarefa não foi aceita.')
    }catch(e){const detail=e instanceof Error?e.message:'Erro inesperado.';if(jobId&&activeJobId.current===jobId){setJob({jobId,status:'failed',backendId,message:'Não foi possível iniciar.',detail,model,device:selectedDevice?.name});activeJobId.current=null}else setMessage(detail)}
    finally{setStarting(false);if(!activeJobId.current)startLock.current=false}
  }
  const canCancel=!starting&&Boolean(job&&['preparing','downloading-model','transcribing','translating'].includes(job.status))
  const cancel=async()=>{
    if(!job||!canCancel||cancelLock.current)return
    cancelLock.current=true;setCancelPending(true)
    try{if(!await window.jonTranscribe.cancelTranscription(job.jobId)&&activeJobId.current===job.jobId)setMessage('Não foi possível cancelar a tarefa.')}
    catch(e){setMessage(e instanceof Error?e.message:'Falha ao cancelar.')}
    finally{cancelLock.current=false;setCancelPending(false)}
  }
  const disabled=isRunning||selecting
  const newTranscription=()=>{if(isRunning)return;setMedia(null);setName('');setJob(null);setMessage('');setElapsed(0)}
  const openFile=async(file:string,folderOnly=false)=>{try{if(folderOnly)await window.jonTranscribe.showExport(file);else await window.jonTranscribe.openExport(file)}catch(e){setMessage(e instanceof Error?e.message:'Arquivo indisponível.')}}
  const labels={available:'Instalado',unverified:'Verificando integridade','not-downloaded':'Não instalado',error:'Indisponível'}
  const formatSeconds=(value:number)=>[Math.floor(value/3600),Math.floor(value/60)%60,Math.floor(value)%60].map(v=>String(v).padStart(2,'0')).join(':')
  const clock=formatSeconds(elapsed)
  const processed=job?.processedSeconds
  const duration=media?.duration
  const completedFile=job?.files?.includes(exportFile)?exportFile:job?.files?.[0]||''
  const modelLabel=(id:string|undefined)=>id==='large-v3-turbo'?'Turbo':id==='large-v3'?'Large v3':id?id.charAt(0).toLocaleUpperCase('pt-BR')+id.slice(1):'—'
  return <main className="page">
    <div className={`dropzone ${media?'has-media':''} ${dragging?'dragging':''}`} onDragEnter={e=>{e.preventDefault();if(!disabled)setDragging(true)}} onDragLeave={e=>{e.preventDefault();if(!e.currentTarget.contains(e.relatedTarget as Node))setDragging(false)}} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect=disabled?'none':'copy'}} onDrop={e=>{e.preventDefault();setDragging(false);if(disabled||startLock.current)return;const f=e.dataTransfer.files[0];if(f){const p=window.jonTranscribe.getPathForFile(f);if(p)void select(()=>selectMediaPath(p));else setMessage('Não foi possível obter o caminho do arquivo.')}}}>
      {media?<><div className="selected-media"><span className="drop-icon">{['mp4','mkv','mov','avi','webm'].includes(media.extension?.toLowerCase()||'')?<FileVideo size={24}/>:<FileAudio size={24}/>}</span><div className="media-details"><h3 title={media.name}>{media.name}</h3><p>{[media.duration!==undefined?formatSeconds(media.duration):null,media.size!==undefined?`${(media.size/1048576).toFixed(1)} MB`:null].filter(Boolean).join(' · ')}</p></div></div><Button disabled={disabled} onClick={()=>void choose()}>{selecting?'Verificando…':'Trocar arquivo'}</Button></>:<><div className="drop-icon"><UploadCloud size={27}/></div><h3>Arraste seu áudio ou vídeo aqui</h3><p>MP3, WAV, M4A, AAC, FLAC, OGG, MP4, MKV, MOV, AVI e WEBM</p><Button disabled={disabled} onClick={()=>void choose()}>{selecting?'Verificando…':'Selecionar arquivo'}</Button></>}
    </div>
    <div className="settings-grid"><div className="settings-card"><h3>Transcrição</h3>
      <div className="field"><span>Modelo</span><SearchableSelect ariaLabel="Modelo" searchable={false} disabled={disabled||modelsLoading||!models.length} value={model} options={models.map(m=>({value:m.id,label:`${modelLabel(m.id)} — ${labels[m.status]}`,disabled:m.status==='error'}))} onChange={value=>{setModel(value);updatePrefs({modelsByBackend:{...prefs.modelsByBackend,[backendId]:value}})}}/></div>
      {modelsError&&<div><p>{modelsError}</p><Button disabled={disabled||modelsLoading} onClick={()=>void refreshModels()}>Tentar novamente</Button></div>}
      {selectedModel?.status==='not-downloaded'&&<p>Este modelo precisa ser baixado antes da transcrição. <Button onClick={onOpenModels}>Gerenciar modelos</Button></p>}{selectedModel?.status==='unverified'&&<p>{selectedModel.message||'O modelo será verificado antes da transcrição.'}</p>}
      <div className="field"><span>Dispositivo de processamento</span><SearchableSelect ariaLabel="Dispositivo de processamento" searchable={false} disabled={disabled||!devices.length} value={selectionId} options={[{value:'auto',label:'Automático (recomendado)'},...devices.filter(d=>d.available&&(d.backendId!=='python-cpu'||prefs.experimentalPython&&task!=='translate')).map(d=>({value:d.id,label:`${d.type==='gpu'?'GPU':'CPU'} — ${d.name}`}))]} onChange={next=>{setModels([]);setModelsLoading(true);setSelectionId(next);updatePrefs({deviceId:next});if(next!=='python-cpu')setFormats(current=>current.filter(format=>format!=='tsv'))}}/></div>
      <p className="device-status" aria-live="polite">{selectionId==='auto'?'O aplicativo selecionará o dispositivo disponível mais adequado.':deviceDiagnostic==='checking'?'Verificando dispositivos disponíveis...':selectionId==='cpp-vulkan-default'?'Aceleração por GPU disponível.':selectionId==='python-cpu'?'Motor experimental Python selecionado.':deviceDiagnostic==='error'?'Não foi possível verificar a GPU.':'Processamento por CPU.'}</p>
      <div className="field"><span>Idioma do áudio</span><SearchableSelect ariaLabel="Idioma do áudio" disabled={disabled} value={language} options={[{value:'auto',label:'Detecção automática'},...orderLanguages(transcribableLanguages).map(item=>({value:item.id,label:item.label}))]} onChange={value=>{setLanguage(value);updatePrefs({language:value})}}/></div>
      <div className="field"><span>Tarefa</span><SearchableSelect ariaLabel="Tarefa" searchable={false} disabled={disabled} value={task} options={[{value:'transcribe',label:'Transcrever'},{value:'translate',label:'Traduzir'}]} onChange={value=>{const nextTask=value as 'transcribe'|'translate';const next=nextTask==='translate'?formats.filter(format=>format!=='tsv'):[...formats];if(!next.length)next.push('txt');setTask(nextTask);setFormats(next);if(nextTask==='translate'&&selectionId==='python-cpu'){setSelectionId('auto');updatePrefs({deviceId:'auto'})}updatePrefs({task:nextTask,formatsByBackend:{...prefs.formatsByBackend,[backendId]:next}})}}/></div>
      {task==='translate'&&<><div className="field"><span>Traduzir para</span><SearchableSelect ariaLabel="Idioma de destino" disabled={disabled} value={targetLanguage} options={orderLanguages(translatableLanguages).map(item=>({value:item.id,label:item.label}))} onChange={value=>{setTargetLanguage(value);updatePrefs({targetLanguage:value})}}/></div><p>Tradução multilíngue local pela CPU. O modelo ocupa cerca de 473 MiB.</p>{sameLanguage&&<p role="alert">O idioma de origem e o destino são iguais. Escolha outro destino ou use Transcrever.</p>}{translationModel?.status==='checking'&&!jobActive&&<p role="status">Verificando integridade do modelo instalado...</p>}{translationModel?.status!=='available'&&translationModel?.status!=='checking'&&<p>Para traduzir, instale o modelo multilíngue em <Button onClick={onOpenModels}>Gerenciar modelos</Button>.</p>}</>}
    </div><div className="settings-card"><h3>Saída</h3><label className="field"><span>Nome do arquivo</span><input disabled={disabled} placeholder="Nome da transcrição" value={name} onChange={e=>setName(e.target.value)}/></label><div className="field"><label htmlFor="output-folder">Pasta de destino</label><div className="folder-row"><input id="output-folder" readOnly title={folder||'Nenhuma pasta selecionada'} value={folder}/><button type="button" className="folder-button" disabled={disabled} onClick={()=>void chooseFolder()} title="Selecionar pasta de destino" aria-label="Selecionar pasta de destino"><FolderOpen size={18}/></button></div></div><div className="formats"><span>Formatos de exportação</span><div className="format-options">{['txt','srt','vtt','json','tsv'].map(f=><button type="button" disabled={disabled||(f==='tsv'&&(backendId!=='python-cpu'||task==='translate'))} title={f==='tsv'&&(backendId!=='python-cpu'||task==='translate')?'TSV indisponível para esta tarefa ou mecanismo':undefined} aria-pressed={formats.includes(f)} className={formats.includes(f)?'selected':''} key={f} onClick={()=>{const next=formats.includes(f)?formats.filter(v=>v!==f):[...formats,f];if(!next.length)return;setFormats(next);updatePrefs({formatsByBackend:{...prefs.formatsByBackend,[backendId]:next}})}}>{f.toUpperCase()}</button>)}</div></div></div></div>
    <div className="progress-panel phase6-panel" aria-live="polite"><div className="progress-content"><span className={`status ${job?.status||''}`}><i/> {job?.status==='completed'?(task==='translate'?'Tradução concluída':'Transcrição concluída'):job?.status==='cancelled'?(task==='translate'?'Tradução cancelada':'Transcrição cancelada'):job?.message||'Configure a transcrição'}</span>
      {job&&jobActive&&<><progress className="transcription-progress" max={100} value={job.indeterminate||job.percentage===undefined?undefined:job.percentage}/><p>{job.percentage!==undefined&&!job.indeterminate?`${job.percentage}% da etapa${job.status==='transcribing'&&!job.nativePercentage?' (estimado)':''}`:'Progresso da etapa indeterminado'}</p></>}
      {job&&(jobActive||job.status==='completed')&&<div className="job-metrics">{job.status==='transcribing'&&<span>Mídia <strong>{processed!==undefined&&duration?`${formatSeconds(processed)} / ${formatSeconds(duration)}`:'—'}</strong></span>}{job.status==='translating'&&<span>Unidades <strong>{job.translatedUnits!==undefined?`${job.translatedUnits} / ${job.totalUnits}`:`— / ${job.totalUnits??'—'}`}</strong></span>}<span>Tempo {job.status==='completed'?'total':'decorrido'} <strong>{clock}</strong></span>{job.status==='transcribing'&&<span>Tempo restante <strong>{job.estimatedRemainingSeconds!==undefined?formatSeconds(job.estimatedRemainingSeconds):'Calculando…'}</strong></span>}{job.status==='transcribing'&&job.speed!==undefined&&<span>Velocidade de transcrição <strong>{job.speed.toFixed(2)}x</strong></span>}{job.status==='completed'&&duration&&elapsed>0&&<span>Velocidade total <strong>{(duration/elapsed).toFixed(2)}x</strong></span>}<span>Modelo <strong>{modelLabel(job.model)}</strong></span>{job.status==='completed'&&task==='translate'?<><span>Transcrição <strong>{job.transcriptionDevice||job.device||'—'}</strong></span><span>Tradução <strong>CPU</strong></span></>:<span>Dispositivo <strong>{job.device||'—'}</strong>{job.backendId==='cpp-vulkan'&&job.status==='transcribing'&&<small className="gpu-in-use">GPU em uso</small>}</span>}</div>}
      {job?.detail&&<details><summary>Detalhes técnicos</summary><pre>{job.detail}</pre></details>}{job?.status==='failed'&&job.backendId==='cpp-vulkan'&&devices.some(d=>d.id==='cpp-cpu'&&d.available)&&<Button onClick={()=>{setSelectionId('cpp-cpu');setMessage('CPU selecionada. Clique em Iniciar transcrição para tentar novamente.')}}>Tentar novamente com CPU</Button>}{message&&<p role="alert">{message}</p>}{job?.files?.map(f=><p key={f} className="export-path">{f}</p>)}{job?.status==='completed'&&<div className="action-row"><SearchableSelect ariaLabel="Arquivo exportado" searchable={false} value={completedFile} options={(job.files||[]).map(file=>({value:file,label:file.replace(/^.*[\\/]/,'')}))} onChange={setExportFile}/><Button onClick={()=>{if(completedFile)void openFile(completedFile)}}>Abrir arquivo</Button><Button onClick={()=>{if(completedFile)void openFile(completedFile,true)}}>Abrir pasta</Button><Button onClick={newTranscription}>Nova transcrição</Button></div>}
    </div>{isRunning?<Button disabled={!canCancel||cancelPending} onClick={()=>void cancel()}>{job?.status==='cancelling'||cancelPending?'Cancelando…':'Cancelar'}</Button>:<Button primary disabled={!canStart} onClick={()=>void start()}>{task==='translate'?'Iniciar tradução':'Iniciar transcrição'}</Button>}</div>
  </main>
}
const Splash=()=> <div className="splash"><span className="brand-mark"><AudioLines size={32}/></span><h1>JonTranscribe</h1><p>Transcrição inteligente e local</p><span className="splash-spinner" role="status" aria-label="Carregando"/><p className="splash-message">Verificando ambiente de processamento...</p></div>
export default function App(){
  const[checking,setChecking]=useState(true),[results,setResults]=useState<DependencyResult[]>([]),[section,setSection]=useState<Section>('new')
  const[prefs,setPrefs]=useState<UserPreferences|null>(null),[error,setError]=useState('')
  const initialized=useRef(false)
  const check=(includePython=false)=>{setChecking(true);Promise.all([window.jonTranscribe.checkDependencies(includePython),window.jonTranscribe.getPreferences()]).then(([dependencies,preferences])=>{setResults(dependencies);setPrefs(preferences)}).catch(e=>setError(String(e))).finally(()=>setChecking(false))}
  const refreshDependencies=()=>{void window.jonTranscribe.checkDependencies(prefs?.experimentalPython===true).then(setResults).catch(e=>setError(String(e)))}
  useEffect(check,[])
  useEffect(()=>{if(!prefs)return;if(!initialized.current){initialized.current=true;return}const timer=window.setTimeout(()=>{void window.jonTranscribe.savePreferences(prefs).catch(e=>setError(String(e)))},400);return()=>window.clearTimeout(timer)},[prefs])
  if(checking)return <Splash/>
  const installed=(id:DependencyResult['id'])=>results.some(r=>r.id===id&&r.status==='installed')
  const availableBackends:BackendId[]=[...(installed('cpp-cpu')?['cpp-cpu' as const]:[]),...(installed('cpp-vulkan')?['cpp-vulkan' as const]:[]),...(prefs?.experimentalPython&&installed('python')&&installed('whisper')?['python-cpu' as const]:[])]
  const ready=installed('ffmpeg')&&(installed('cpp-cpu')||installed('cpp-vulkan')||Boolean(prefs?.experimentalPython&&installed('python')&&installed('whisper')))
  const pythonExecutable=results.find(r=>r.id==='python')?.executablePath||''
  return <Shell section={section} onSectionChange={setSection}>{error&&<p role="alert" className="page">{error}</p>}<div hidden={section!=='new'}>{prefs&&ready?<MainPage python={pythonExecutable} ffmpeg={results.find(r=>r.id==='ffmpeg')?.executablePath||''} availableBackends={availableBackends} prefs={prefs} onPrefsChange={setPrefs} onOpenModels={()=>setSection('models')} visible={section==='new'}/>:<Setup results={results} onRetry={check}/>}</div>{section==='history'&&<HistoryPage onNew={()=>setSection('new')}/ >}{section==='models'&&prefs&&<ModelsPage prefs={prefs} onChange={setPrefs}/ >}{section==='settings'&&prefs&&<SettingsPage prefs={prefs} onChange={setPrefs} dependencies={results} onRetry={refreshDependencies} onEnablePython={async()=>{const dependencies=await window.jonTranscribe.checkDependencies(true);setResults(dependencies);return dependencies}}/>}</Shell>
}
