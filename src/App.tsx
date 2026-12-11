import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, FileAudio, FileVideo, FolderOpen, HardDrive, History, Plus, Settings, UploadCloud } from 'lucide-react'
import type { BackendId, ModelInfo, ProcessingDevice, TranscriptionConfig, TranscriptionEvent, UserPreferences } from '../shared/transcription'
import { ACTIVE_JOB_STATUSES, TERMINAL_JOB_STATUSES, isInterfaceLanguage } from '../shared/transcription'
import { HistoryPage, ModelsPage, SettingsPage } from './Pages'
import { SearchableSelect } from './SearchableSelect'
import { useI18n } from './i18n'
import { languageById, localizedLanguageName, orderLanguages, transcribableLanguages, translatableLanguages } from '../shared/languages'
import './App.css'
type DependencyResult={id:'python'|'ffmpeg'|'whisper'|'cpp-cpu'|'cpp-vulkan';status:'checking'|'installed'|'missing'|'incompatible'|'installing'|'error';version?:string;executablePath?:string;message?:string}
const Button=({children,disabled=false,onClick,primary=false}:{children:ReactNode;disabled?:boolean;onClick?:()=>void;primary?:boolean})=><button className={`button ${primary?'primary':''}`} disabled={disabled} onClick={onClick}>{children}</button>
type Section='new'|'history'|'models'|'settings'
const sections:Record<Section,{title:'nav.new'|'nav.history'|'nav.models'|'nav.settings';icon:typeof Plus}>={new:{title:'nav.new',icon:Plus},history:{title:'nav.history',icon:History},models:{title:'nav.models',icon:HardDrive},settings:{title:'nav.settings',icon:Settings}}
const interfaceLanguageOptions=[{value:'en',label:'English'},{value:'pt-BR',label:'Português (Brasil)'},{value:'es',label:'Español'},{value:'fr',label:'Français'}]
const Shell=({children,section,onSectionChange,interfaceLanguage,onInterfaceLanguageChange,languageDisabled}:{children:ReactNode;section:Section;onSectionChange:(section:Section)=>void;interfaceLanguage:UserPreferences['interfaceLanguage'];onInterfaceLanguageChange:(value:string)=>void;languageDisabled:boolean})=>{
  const {t}=useI18n()
  return <div className="shell"><aside className="sidebar"><div className="sidebar-brand"><span className="brand-mark"><AudioLines size={19}/></span>JonTranscribe</div><nav aria-label={t('nav.main')}>{(['new','history','models'] as Section[]).map(key=>{const Icon=sections[key].icon;return <button key={key} type="button" className={`nav-item ${section===key?'active':''}`} aria-current={section===key?'page':undefined} onClick={()=>onSectionChange(key)}><Icon size={19}/>{t(sections[key].title)}</button>})}</nav><div className="sidebar-language"><label>{t('settings.interfaceLanguage')}</label><SearchableSelect ariaLabel={t('settings.interfaceLanguage')} searchable={false} disabled={languageDisabled} value={interfaceLanguage} options={interfaceLanguageOptions} onChange={onInterfaceLanguageChange}/></div><div className="sidebar-bottom"><button type="button" className={`nav-item ${section==='settings'?'active':''}`} aria-current={section==='settings'?'page':undefined} onClick={()=>onSectionChange('settings')}><Settings size={19}/>{t(sections.settings.title)}</button></div></aside><div className="content"><header className="topbar">{t(sections[section].title)}</header><div className="content-scroll">{children}</div></div></div>
}
function Setup({results,onRetry}:{results:DependencyResult[];onRetry:()=>void}) {
  const {t}=useI18n()
  const [busy,setBusy]=useState<'python'|'ffmpeg'|'whisper'|null>(null)
  const [error,setError]=useState('')
  const [winget,setWinget]=useState(false)
  const lock=useRef(false)
  const python=results.find(r=>r.id==='python'&&r.status==='installed')?.executablePath
  const cppReady=results.some(r=>r.id==='cpp-cpu'&&r.status==='installed')
  useEffect(()=>{void window.jonTranscribe.getCapabilities().then(r=>setWinget(r.winget)).catch(()=>setWinget(false))},[])
  const install=async(id:'python'|'ffmpeg'|'whisper')=>{
    if(lock.current||!window.confirm(t('setup.confirm',{name:id})))return
    lock.current=true;setBusy(id);setError('')
    try{const r=await window.jonTranscribe.installDependency(id,python);if(!r.success)throw Error(r.error||r.output||t('setup.failed'));onRetry()}
    catch(e){setError(e instanceof Error?e.message:t('setup.failed'))}
    finally{lock.current=false;setBusy(null)}
  }
  return <main className="page"><section className="setup"><small>{t('setup.title')}</small><h2>{t('setup.prepare')}</h2><p className="lead">{t('setup.requirements')}</p><div className="dependency-list">{results.map(r=><div className="dependency-card" key={r.id}><div className="dependency-icon"><AudioLines size={20}/></div><div><h3>{r.id}</h3><p>{r.message||r.version||t('setup.unavailable')}</p></div><span className={`status ${r.status==='installed'?'completed':''}`}><i/> {r.status==='installed'?t('model.installed'):busy===r.id?t('setup.installing'):r.id==='cpp-vulkan'||(cppReady&&(r.id==='python'||r.id==='whisper'))?t('settings.optional'):t('setup.required')}</span>{r.status!=='installed'&&r.id!=='cpp-cpu'&&r.id!=='cpp-vulkan'&&<><Button disabled={!!busy||(r.id==='whisper'?!python:!winget)} onClick={()=>void install(r.id as 'python'|'ffmpeg'|'whisper')}>{t('setup.install')}</Button><Button disabled={!!busy} onClick={()=>void window.jonTranscribe.openManualGuide(r.id as 'python'|'ffmpeg'|'whisper').catch(e=>setError(String(e)))}>{t('setup.manual')}</Button></>}</div>)}</div>{error&&<p role="alert">{error}</p>}<div className="setup-footer"><span>{t('setup.found',{count:results.filter(r=>r.status==='installed').length,total:results.length})}</span><Button disabled={!!busy} onClick={onRetry}>{t('action.recheck')}</Button></div></section></main>
}
type Media={path:string;name?:string;extension?:string;size?:number;duration?:number}
function MainPage({python,ffmpeg,availableBackends,prefs,onPrefsChange,onOpenModels,visible}:{python:string;ffmpeg:string;availableBackends:BackendId[];prefs:UserPreferences;onPrefsChange:(value:UserPreferences)=>void;onOpenModels:()=>void;visible:boolean}) {
  const { t, interfaceLanguage } = useI18n()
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
  const [targetLanguage,setTargetLanguage]=useState(prefs.targetLanguage||'en')
  const [task,setTask]=useState<'transcribe'|'translate'>(prefs.task)
  const [translationModel,setTranslationModel]=useState<{status:string;sizeBytes:number;downloadedBytes?:number;message?:string}|null>(null)
  const [job,setJob]=useState<TranscriptionEvent|null>(null)
  const [exportFile,setExportFile]=useState('')
  const [message,setMessage]=useState<{key: Parameters<typeof t>[0];params?:Record<string,string|number>}|{raw:string}|null>(null)
  const displayMessage=message&&('raw' in message?message.raw:t(message.key,message.params))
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
  useEffect(()=>{if(isRunning)return;setLanguage(prefs.language);setTargetLanguage(prefs.targetLanguage||'en');setTask(prefs.task);setFolder(prefs.outputDirectory);setSelectionId(prefs.deviceId)},[prefs.language,prefs.targetLanguage,prefs.task,prefs.outputDirectory,prefs.deviceId,isRunning])
  useEffect(()=>{if(isRunning)return;const preferred=prefs.modelsByBackend[backendId];if(preferred)setModel(preferred);setFormats(prefs.formatsByBackend[backendId]||['txt'])},[backendId,prefs.modelsByBackend,prefs.formatsByBackend,isRunning])
  const updatePrefs=useCallback((patch:Partial<UserPreferences>)=>onPrefsChange({...prefs,...patch}),[onPrefsChange,prefs])
  useEffect(()=>{if(task==='translate'&&selectionId==='python-cpu'){setSelectionId('auto');updatePrefs({deviceId:'auto'})}},[task,selectionId,updatePrefs])
  const refreshDevices=useCallback(async()=>{setDeviceDiagnostic('checking');try{const result=await window.jonTranscribe.listDevices(prefs.experimentalPython);setDevices(result.devices);setDeviceDiagnostic(result.diagnostic.status)}catch{setDeviceDiagnostic('error')}},[prefs.experimentalPython])
  useEffect(()=>{if(devices.length&&selectionId!=='auto'&&!devices.some(d=>d.id===selectionId&&d.available)){setSelectionId('auto');onPrefsChange({...prefs,deviceId:'auto'});setMessage({key:'device.savedUnavailable'})}},[devices,selectionId,onPrefsChange,prefs])
  const refreshModels=useCallback(async()=>{
    setModelsLoading(true);setModelsError('')
    try {
      const result=await window.jonTranscribe.detectModels(backendId,python)
      setModels(result)
      setModel(current=>result.some(m=>m.id===current&&m.status!=='error')?current:result.find(m=>m.id==='small'&&m.status!=='error')?.id||result.find(m=>m.status!=='error')?.id||'')
    } catch(e) {setModels([]);setModelsError(e instanceof Error?e.message:t('error.models'))}
    finally {setModelsLoading(false)}
  },[backendId,python,t])
  useEffect(()=>{if(visible){void refreshModels();void refreshDevices()}},[visible,refreshModels,refreshDevices])
  useEffect(()=>{if(!visible)return;void window.jonTranscribe.getTranslationModel(false).then(setTranslationModel).catch(e=>setModelsError(e instanceof Error?e.message:t('error.translator')));return window.jonTranscribe.onTranslationModelProgress(setTranslationModel)},[visible,t])
  useEffect(()=>{if(task!=='translate'||translationModel?.status!=='unverified'||translationCheck.current)return;translationCheck.current=true;setTranslationModel({...translationModel,status:'checking'});void window.jonTranscribe.getTranslationModel(true).then(setTranslationModel).catch(e=>setTranslationModel({...translationModel,status:'error',message:e instanceof Error?e.message:t('error.modelCheck')})).finally(()=>{translationCheck.current=false})},[task,translationModel,t])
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
    if(!result.valid){setMessage(result.message?{raw:result.message}:{key:'error.invalidFile'});return}
    setMedia(result);setName(result.name?.replace(/\.[^.]+$/,'')||'');setMessage(null)
  }
  const select=async(action:()=>Promise<void>)=>{
    if(startLock.current||selectionLock.current||isRunning)return
    selectionLock.current=true;setSelecting(true)
    try{await action()}catch(e){setMessage(e instanceof Error?{raw:e.message}:{key:'error.selectFile'})}
    finally{selectionLock.current=false;setSelecting(false)}
  }
  const choose=()=>select(async()=>{const p=await window.jonTranscribe.chooseMedia();if(p)await selectMediaPath(p)})
  const chooseFolder=()=>select(async()=>{const p=await window.jonTranscribe.chooseFolder();if(p){const result=await window.jonTranscribe.validateOutput(p);if(!result.valid)throw Error(result.message||t('error.invalidFolder'));setFolder(p);updatePrefs({outputDirectory:p});setMessage(null)}})
  const selectedModel=models.find(m=>m.id===model)
  const validName=name.trim()&&!/[<>:"/\\|?*]/.test(name)&&!/[. ]$/.test(name)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  const sameLanguage=task==='translate'&&language!=='auto'&&languageById.get(language)?.translationCode===languageById.get(targetLanguage)?.translationCode
  const canStart=Boolean(selectedDevice&&media&&folder&&validName&&formats.length&&!isRunning&&!selecting&&!modelsLoading&&selectedModel&&selectedModel.status!=='error'&&(backendId==='python-cpu'||selectedModel.status!=='not-downloaded')&&!(task==='translate'&&(backendId==='python-cpu'||translationModel?.status!=='available'))&&!sameLanguage)
  const start=async()=>{
    if(!media||!canStart||startLock.current||selectionLock.current)return
    startLock.current=true;setStarting(true);let jobId:string|null=null
    try {
      const allowModelDownload=backendId==='python-cpu'&&selectedModel?.status!=='available'
      if(allowModelDownload&&!window.confirm(t('confirm.modelDownload')))return
      const config:TranscriptionConfig={sourcePath:media.path,backendId,selectionId,pythonExecutable:backendId==='python-cpu'?python:undefined,model,language,targetLanguage,task,outputDir:folder,baseName:name,formats:[...formats],ffmpegPath:ffmpeg,durationSeconds:media.duration&&media.duration>0?media.duration:undefined,allowModelDownload}
      const conflicts=await window.jonTranscribe.findConflicts(config)
      if(conflicts.length&&!window.confirm(t('confirm.overwrite')+conflicts.join('\n')))return
      config.authorizedConflicts=conflicts
      jobId=crypto.randomUUID();activeJobId.current=jobId;startedAt.current=Date.now();setElapsed(0);setMessage(null)
      setJob({jobId,status:'preparing',backendId,message:'Preparando a tarefa.',indeterminate:true,elapsedSeconds:0,model,device:selectedDevice?.name})
      const result=await window.jonTranscribe.startTranscription(jobId,config)
      if(!result.accepted||result.jobId!==jobId)throw Error(t('error.notAccepted'))
    }catch(e){const detail=e instanceof Error?e.message:t('error.unexpected');if(jobId&&activeJobId.current===jobId){setJob({jobId,status:'failed',backendId,message:'Não foi possível iniciar.',detail,model,device:selectedDevice?.name});activeJobId.current=null}else setMessage({raw:detail})}
    finally{setStarting(false);if(!activeJobId.current)startLock.current=false}
  }
  const canCancel=!starting&&Boolean(job&&['preparing','downloading-model','transcribing','translating'].includes(job.status))
  const cancel=async()=>{
    if(!job||!canCancel||cancelLock.current)return
    cancelLock.current=true;setCancelPending(true)
    try{if(!await window.jonTranscribe.cancelTranscription(job.jobId)&&activeJobId.current===job.jobId)setMessage({key:'error.cancel'})}
    catch(e){setMessage(e instanceof Error?{raw:e.message}:{key:'error.cancelFailed'})}
    finally{cancelLock.current=false;setCancelPending(false)}
  }
  const disabled=isRunning||selecting
  const newTranscription=()=>{if(isRunning)return;setMedia(null);setName('');setJob(null);setMessage(null);setElapsed(0)}
  const openFile=async(file:string,folderOnly=false)=>{try{if(folderOnly)await window.jonTranscribe.showExport(file);else await window.jonTranscribe.openExport(file)}catch(e){setMessage(e instanceof Error?{raw:e.message}:{key:'error.fileUnavailable'})}}
  const labels={available:t('model.installed'),unverified:t('model.checking'),'not-downloaded':t('model.notInstalled'),error:t('model.unverified')}
  const formatSeconds=(value:number)=>[Math.floor(value/3600),Math.floor(value/60)%60,Math.floor(value)%60].map(v=>String(v).padStart(2,'0')).join(':')
  const clock=formatSeconds(elapsed)
  const processed=job?.processedSeconds
  const duration=media?.duration
  const completedFile=job?.files?.includes(exportFile)?exportFile:job?.files?.[0]||''
  const modelLabel=(id:string|undefined)=>id==='large-v3-turbo'?'Turbo':id==='large-v3'?'Large v3':id?id.charAt(0).toLocaleUpperCase('pt-BR')+id.slice(1):'—'
  const jobLabel=()=>{
    if(!job)return t('job.configure')
    if(job.status==='completed')return t(task==='translate'?'job.translationCompleted':'job.transcriptionCompleted')
    if(job.status==='cancelled')return t('job.cancelled')
    if(job.status==='failed')return t('job.failed')
    if(job.status==='cancelling')return t('job.cancelling')
    if(job.message?.includes('Organizando'))return t('job.organizing')
    if(job.message?.includes('Sincronizando'))return t('job.synchronizing')
    if(job.message?.includes('Exportando'))return t('job.exporting')
    if(job.status==='preparing'||job.status==='downloading-model')return t('job.preparing')
    if(job.status==='translating')return t('job.translating')
    if(job.status==='transcribing')return t('job.transcribing')
    return job.message||t('job.configure')
  }
  return <main className="page">
    <div className={`dropzone ${media?'has-media':''} ${dragging?'dragging':''}`} onDragEnter={e=>{e.preventDefault();if(!disabled)setDragging(true)}} onDragLeave={e=>{e.preventDefault();if(!e.currentTarget.contains(e.relatedTarget as Node))setDragging(false)}} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect=disabled?'none':'copy'}} onDrop={e=>{e.preventDefault();setDragging(false);if(disabled||startLock.current)return;const f=e.dataTransfer.files[0];if(f){const p=window.jonTranscribe.getPathForFile(f);if(p)void select(()=>selectMediaPath(p));else setMessage({key:'error.path'})}}}>
      {media?<><div className="selected-media"><span className="drop-icon">{['mp4','mkv','mov','avi','webm'].includes(media.extension?.toLowerCase()||'')?<FileVideo size={24}/>:<FileAudio size={24}/>}</span><div className="media-details"><h3 title={media.name}>{media.name}</h3><p>{[media.duration!==undefined?formatSeconds(media.duration):null,media.size!==undefined?`${(media.size/1048576).toFixed(1)} MB`:null].filter(Boolean).join(' · ')}</p></div></div><Button disabled={disabled} onClick={()=>void choose()}>{selecting?t('misc.checking'):t('media.change')}</Button></>:<><div className="drop-icon"><UploadCloud size={27}/></div><h3>{t('media.drop')}</h3><p>MP3, WAV, M4A, AAC, FLAC, OGG, MP4, MKV, MOV, AVI e WEBM</p><Button disabled={disabled} onClick={()=>void choose()}>{selecting?t('misc.checking'):t('media.select')}</Button></>}
    </div>
    <div className="settings-grid"><div className="settings-card"><h3>{t('form.transcription')}</h3>
      <div className="field"><span>{t('form.model')}</span><SearchableSelect ariaLabel={t('form.model')} searchable={false} disabled={disabled||modelsLoading||!models.length} value={model} options={models.map(m=>({value:m.id,label:`${modelLabel(m.id)} — ${labels[m.status]}`,disabled:m.status==='error'}))} onChange={value=>{setModel(value);updatePrefs({modelsByBackend:{...prefs.modelsByBackend,[backendId]:value}})}}/></div>
      {modelsError&&<div><p>{modelsError}</p><Button disabled={disabled||modelsLoading} onClick={()=>void refreshModels()}>{t('misc.retry')}</Button></div>}
      {selectedModel?.status==='not-downloaded'&&<p>{t('misc.modelDownload')} <Button onClick={onOpenModels}>{t('misc.manageModels')}</Button></p>}{selectedModel?.status==='unverified'&&<p>{selectedModel.message||t('model.integrityNotVerified')}</p>}
      <div className="field"><span>{t('form.device')}</span><SearchableSelect ariaLabel={t('form.device')} searchable={false} disabled={disabled||!devices.length} value={selectionId} options={[{value:'auto',label:t('device.auto')},...devices.filter(d=>d.available&&(d.backendId!=='python-cpu'||prefs.experimentalPython&&task!=='translate')).map(d=>({value:d.id,label:`${d.type==='gpu'?'GPU':'CPU'} — ${d.name}`}))]} onChange={next=>{setModels([]);setModelsLoading(true);setSelectionId(next);updatePrefs({deviceId:next});if(next!=='python-cpu')setFormats(current=>current.filter(format=>format!=='tsv'))}}/></div>
      <p className="device-status" aria-live="polite">{selectionId==='auto'?t('device.autoDescription'):deviceDiagnostic==='checking'?t('device.checking'):selectionId==='cpp-vulkan-default'?t('device.gpuAvailable'):selectionId==='python-cpu'?t('misc.pythonSelected'):deviceDiagnostic==='error'?t('misc.gpuCheckFailed'):t('misc.cpuProcessing')}</p>
      <div className="field"><span>{t('form.audioLanguage')}</span><SearchableSelect ariaLabel={t('form.audioLanguage')} disabled={disabled} value={language} options={[{value:'auto',label:t('language.auto')},...orderLanguages(transcribableLanguages,interfaceLanguage).map(item=>({value:item.id,label:localizedLanguageName(item.id,interfaceLanguage)}))]} onChange={value=>{setLanguage(value);updatePrefs({language:value})}}/></div>
      <div className="field"><span>{t('form.task')}</span><SearchableSelect ariaLabel={t('form.task')} searchable={false} disabled={disabled} value={task} options={[{value:'transcribe',label:t('task.transcribe')},{value:'translate',label:t('task.translate')}]} onChange={value=>{const nextTask=value as 'transcribe'|'translate';const next=nextTask==='translate'?formats.filter(format=>format!=='tsv'):[...formats];if(!next.length)next.push('txt');setTask(nextTask);setFormats(next);if(nextTask==='translate'&&selectionId==='python-cpu'){setSelectionId('auto');updatePrefs({deviceId:'auto'})}updatePrefs({task:nextTask,formatsByBackend:{...prefs.formatsByBackend,[backendId]:next}})}}/></div>
      {task==='translate'&&<><div className="field"><span>{t('form.translateTo')}</span><SearchableSelect ariaLabel={t('form.translateTo')} disabled={disabled} value={targetLanguage} options={orderLanguages(translatableLanguages,interfaceLanguage).map(item=>({value:item.id,label:localizedLanguageName(item.id,interfaceLanguage)}))} onChange={value=>{setTargetLanguage(value);updatePrefs({targetLanguage:value})}}/></div><p>{t('translation.description',{size:473})}</p>{sameLanguage&&<p role="alert">{t('translation.sameLanguage')}</p>}{translationModel?.status==='checking'&&!jobActive&&<p role="status">{t('model.checking')}</p>}{translationModel?.status!=='available'&&translationModel?.status!=='checking'&&<p>{t('misc.installTranslation')} <Button onClick={onOpenModels}>{t('misc.manageModels')}</Button>.</p>}</>}
    </div><div className="settings-card"><h3>{t('form.output')}</h3><label className="field"><span>{t('form.filename')}</span><input disabled={disabled} placeholder={t('form.filenamePlaceholder')} value={name} onChange={e=>setName(e.target.value)}/></label><div className="field"><label htmlFor="output-folder">{t('form.destination')}</label><div className="folder-row"><input id="output-folder" readOnly title={folder||t('misc.noFolder')} value={folder}/><button type="button" className="folder-button" disabled={disabled} onClick={()=>void chooseFolder()} title={t('misc.selectDestination')} aria-label={t('misc.selectDestination')}><FolderOpen size={18}/></button></div></div><div className="formats"><span>{t('form.formats')}</span><div className="format-options">{['txt','srt','vtt','json','tsv'].map(f=><button type="button" disabled={disabled||(f==='tsv'&&(backendId!=='python-cpu'||task==='translate'))} title={f==='tsv'&&(backendId!=='python-cpu'||task==='translate')?t('misc.tsvUnavailable'):undefined} aria-pressed={formats.includes(f)} className={formats.includes(f)?'selected':''} key={f} onClick={()=>{const next=formats.includes(f)?formats.filter(v=>v!==f):[...formats,f];if(!next.length)return;setFormats(next);updatePrefs({formatsByBackend:{...prefs.formatsByBackend,[backendId]:next}})}}>{f.toUpperCase()}</button>)}</div></div></div></div>
    <div className="progress-panel phase6-panel" aria-live="polite"><div className="progress-content"><span className={`status ${job?.status||''}`}><i/> {jobLabel()}</span>
      {job&&jobActive&&<><progress className="transcription-progress" max={100} value={job.indeterminate||job.percentage===undefined?undefined:job.percentage}/><p>{job.percentage!==undefined&&!job.indeterminate?`${t('progress.stage',{percentage:job.percentage})}${job.status==='transcribing'&&!job.nativePercentage?t('misc.estimated'):''}`:t('progress.indeterminate')}</p></>}
      {job&&(jobActive||job.status==='completed')&&<div className="job-metrics">{job.status==='transcribing'&&<span>{t('metric.media')} <strong>{processed!==undefined&&duration?`${formatSeconds(processed)} / ${formatSeconds(duration)}`:'—'}</strong></span>}{job.status==='translating'&&<span>{t('metric.units')} <strong>{job.translatedUnits!==undefined?`${job.translatedUnits} / ${job.totalUnits}`:`— / ${job.totalUnits??'—'}`}</strong></span>}<span>{t(job.status==='completed'?'metric.totalTime':'metric.elapsed')} <strong>{clock}</strong></span>{job.status==='transcribing'&&<span>{t('metric.remaining')} <strong>{job.estimatedRemainingSeconds!==undefined?formatSeconds(job.estimatedRemainingSeconds):t('metric.calculating')}</strong></span>}{job.status==='transcribing'&&job.speed!==undefined&&<span>{t('metric.transcriptionSpeed')} <strong>{job.speed.toFixed(2)}x</strong></span>}{job.status==='completed'&&duration&&elapsed>0&&<span>{t('metric.totalSpeed')} <strong>{(duration/elapsed).toFixed(2)}x</strong></span>}<span>{t('metric.model')} <strong>{modelLabel(job.model)}</strong></span>{job.status==='completed'&&task==='translate'?<><span>{t('metric.transcription')} <strong>{job.transcriptionDevice||job.device||'—'}</strong></span><span>{t('metric.translation')} <strong>CPU</strong></span></>:<span>{t('metric.device')} <strong>{job.device||'—'}</strong>{job.backendId==='cpp-vulkan'&&job.status==='transcribing'&&<small className="gpu-in-use">{t('device.gpuInUse')}</small>}</span>}</div>}
      {job?.detail&&<details><summary>{t('misc.technicalDetails')}</summary><pre>{job.detail}</pre></details>}{job?.status==='failed'&&job.backendId==='cpp-vulkan'&&devices.some(d=>d.id==='cpp-cpu'&&d.available)&&<Button onClick={()=>{setSelectionId('cpp-cpu');setMessage({key:'misc.cpuSelected'})}}>{t('misc.retryCpu')}</Button>}{displayMessage&&<p role="alert">{displayMessage}</p>}{job?.files?.map(f=><p key={f} className="export-path">{f}</p>)}{job?.status==='completed'&&<div className="action-row"><SearchableSelect ariaLabel={t('misc.exportedFile')} searchable={false} value={completedFile} options={(job.files||[]).map(file=>({value:file,label:file.replace(/^.*[\\/]/,'')}))} onChange={setExportFile}/><Button onClick={()=>{if(completedFile)void openFile(completedFile)}}>{t('action.openFile')}</Button><Button onClick={()=>{if(completedFile)void openFile(completedFile,true)}}>{t('action.openFolder')}</Button><Button onClick={newTranscription}>{t('action.newTranscription')}</Button></div>}
    </div>{isRunning?<Button disabled={!canCancel||cancelPending} onClick={()=>void cancel()}>{job?.status==='cancelling'||cancelPending?t('job.cancelling'):t('action.cancel')}</Button>:<Button primary disabled={!canStart} onClick={()=>void start()}>{t(task==='translate'?'action.startTranslation':'action.startTranscription')}</Button>}</div>
  </main>
}
const Splash=()=> {const {t}=useI18n();return <div className="splash"><span className="brand-mark"><AudioLines size={32}/></span><h1>JonTranscribe</h1><p>{t('splash.tagline')}</p><span className="splash-spinner" role="status" aria-label={t('splash.loading')}/><p className="splash-message">{t('splash.checking')}</p></div>}
export default function App(){
  const { setInterfaceLanguage } = useI18n()
  const[checking,setChecking]=useState(true),[results,setResults]=useState<DependencyResult[]>([]),[section,setSection]=useState<Section>('new')
  const[prefs,setPrefs]=useState<UserPreferences|null>(null),[error,setError]=useState('')
  const [savingLanguage,setSavingLanguage]=useState(false)
  const skipAutomaticSave=useRef(false)
  const saveQueue=useRef<Promise<unknown>>(Promise.resolve())
  const enqueueSave=(value:UserPreferences)=>{
    const save=saveQueue.current.catch(()=>undefined).then(()=>window.jonTranscribe.savePreferences(value))
    saveQueue.current=save
    return save
  }
  const initialized=useRef(false)
  const check=(includePython=false)=>{setChecking(true);Promise.all([window.jonTranscribe.checkDependencies(includePython),window.jonTranscribe.getPreferences()]).then(([dependencies,preferences])=>{setResults(dependencies);setPrefs(preferences)}).catch(e=>setError(String(e))).finally(()=>setChecking(false))}
  const refreshDependencies=()=>{void window.jonTranscribe.checkDependencies(prefs?.experimentalPython===true).then(setResults).catch(e=>setError(String(e)))}
  useEffect(check,[])
  useEffect(()=>{if(prefs)setInterfaceLanguage(prefs.interfaceLanguage)},[prefs,setInterfaceLanguage])
  useEffect(()=>{if(!prefs)return;if(!initialized.current){initialized.current=true;return}if(skipAutomaticSave.current){skipAutomaticSave.current=false;return}const timer=window.setTimeout(()=>{void enqueueSave(prefs).catch(e=>setError(String(e)))},400);return()=>window.clearTimeout(timer)},[prefs])
  const changeInterfaceLanguage=(value:string)=>{
    if(!isInterfaceLanguage(value)||!prefs||savingLanguage||value===prefs.interfaceLanguage)return
    const previous=prefs
    const next={...previous,interfaceLanguage:value}
    setSavingLanguage(true)
    setInterfaceLanguage(value)
    skipAutomaticSave.current=true
    setPrefs(next)
    void enqueueSave(next).then(saved=>setPrefs(current=>{if(current!==next)return current;skipAutomaticSave.current=true;return saved})).catch(e=>{
      setError(String(e))
      setPrefs(current=>{if(current!==next)return current;skipAutomaticSave.current=true;return previous})
      setInterfaceLanguage(previous.interfaceLanguage)
    }).finally(()=>setSavingLanguage(false))
  }
  if(checking)return <Splash/>
  const installed=(id:DependencyResult['id'])=>results.some(r=>r.id===id&&r.status==='installed')
  const availableBackends:BackendId[]=[...(installed('cpp-cpu')?['cpp-cpu' as const]:[]),...(installed('cpp-vulkan')?['cpp-vulkan' as const]:[]),...(prefs?.experimentalPython&&installed('python')&&installed('whisper')?['python-cpu' as const]:[])]
  const ready=installed('ffmpeg')&&(installed('cpp-cpu')||installed('cpp-vulkan')||Boolean(prefs?.experimentalPython&&installed('python')&&installed('whisper')))
  const pythonExecutable=results.find(r=>r.id==='python')?.executablePath||''
  return <Shell section={section} onSectionChange={setSection} interfaceLanguage={prefs?.interfaceLanguage||'en'} onInterfaceLanguageChange={changeInterfaceLanguage} languageDisabled={!prefs||savingLanguage}>{error&&<p role="alert" className="page">{error}</p>}<div hidden={section!=='new'}>{prefs&&ready?<MainPage python={pythonExecutable} ffmpeg={results.find(r=>r.id==='ffmpeg')?.executablePath||''} availableBackends={availableBackends} prefs={prefs} onPrefsChange={setPrefs} onOpenModels={()=>setSection('models')} visible={section==='new'}/>:<Setup results={results} onRetry={check}/>}</div>{section==='history'&&<HistoryPage onNew={()=>setSection('new')}/ >}{section==='models'&&prefs&&<ModelsPage prefs={prefs} onChange={setPrefs}/ >}{section==='settings'&&prefs&&<SettingsPage prefs={prefs} onChange={setPrefs} dependencies={results} onRetry={refreshDependencies} onEnablePython={async()=>{const dependencies=await window.jonTranscribe.checkDependencies(true);setResults(dependencies);return dependencies}}/>}</Shell>
}
