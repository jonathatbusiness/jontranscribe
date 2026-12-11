export type JobStatus = 'idle' | 'preparing' | 'downloading-model' | 'transcribing' | 'translating' | 'exporting' | 'completed' | 'cancelling' | 'cancelled' | 'failed'
export type BackendId = 'cpp-cpu' | 'cpp-vulkan' | 'python-cpu'
export interface ProcessingDevice { id: string; name: string; backendId: BackendId; type: 'cpu' | 'gpu'; available: boolean; deviceIndex?: number; memoryBytes?: number; reason?: string }
export interface DeviceDiagnostic { status: 'checking' | 'available' | 'unavailable' | 'error'; summary: string; reason?: string; technicalDetails: string; checkedAt?: string }
export interface SupportedLanguage { id: string; label: string; whisperCode?: string; translationCode?: string; supportsTranscription: boolean; supportsTranslation: boolean }
export interface TranscriptionSegment { id: number; startMs: number; endMs: number; text: string; translatedText?: string }
export interface TranscriptionConfig { sourcePath: string; backendId: BackendId; selectionId?: string; deviceIndex?: number; pythonExecutable?: string; model: string; language: string; targetLanguage?: string; task: 'transcribe' | 'translate'; outputDir: string; baseName: string; formats: string[]; ffmpegPath: string; durationSeconds?: number; authorizedConflicts?: string[]; allowModelDownload?: boolean }
export interface TranscriptionEvent { jobId: string; status: JobStatus; backendId?: BackendId; message?: string; detail?: string; percentage?: number; nativePercentage?: boolean; indeterminate?: boolean; elapsedSeconds?: number; effectiveElapsedSeconds?: number; processedSeconds?: number; estimatedRemainingSeconds?: number; speed?: number; translatedUnits?: number; totalUnits?: number; model?: string; device?: string; transcriptionDevice?: string; sourceLanguage?: string; targetLanguage?: string; translationModel?: string; files?: string[] }
export interface TranscriptionStartResult { jobId: string; accepted: boolean }
export interface ModelInfo { id: string; status: 'available' | 'not-downloaded' | 'unverified' | 'error'; sizeBytes?: number; message?: string }
export type InterfaceLanguage = 'en' | 'pt-BR' | 'es' | 'fr'
export const INTERFACE_LANGUAGES = ['en', 'pt-BR', 'es', 'fr'] as const
export function isInterfaceLanguage(value: unknown): value is InterfaceLanguage {
  return typeof value === 'string' && INTERFACE_LANGUAGES.some(language => language === value)
}
export interface UserPreferences { schemaVersion: number; interfaceLanguage: InterfaceLanguage; language: string; targetLanguage: string; task: 'transcribe' | 'translate'; deviceId: string; modelsByBackend: Partial<Record<BackendId,string>>; formatsByBackend: Partial<Record<BackendId,string[]>>; outputDirectory: string; modelsDirectory: string; experimentalPython: boolean }
export interface ModelStorageInfo { directory: string; availableBytes: number; usedBytes: number; installedCount: number; models: string[]; destinationModels: string[] }
export interface ModelStorageProgress { copiedBytes: number; totalBytes: number; phase: 'copying' | 'verifying' }
export interface HistoryEntry { id: string; sourceName: string; completedAt: string; mediaDurationSeconds?: number; elapsedSeconds?: number; backendId: BackendId; deviceName?: string; model: string; language: string; targetLanguage?: string; translationModel?: string; task: 'transcribe' | 'translate'; files: string[] }
export interface CatalogModel extends ModelInfo { name: string; fileName: string; url: string; sha256: string; expectedBytes?: number; description: string; supportsTranslate: boolean; location?: 'user' | 'legacy'; downloadBytes?: number; downloadTotal?: number }
export interface TranslationModelFile { name: string; bytes: number; sha256: string; url: string; required: boolean }
export interface TranslationModelInfo { id: 'm2m100-418m-int8'; status: 'available' | 'not-downloaded' | 'unverified' | 'downloading' | 'error'; sizeBytes: number; downloadedBytes?: number; message?: string; files: TranslationModelFile[] }
export const ACTIVE_JOB_STATUSES: JobStatus[] = ['preparing', 'downloading-model', 'transcribing', 'translating', 'exporting', 'cancelling']
export const TERMINAL_JOB_STATUSES: JobStatus[] = ['completed', 'cancelled', 'failed']
