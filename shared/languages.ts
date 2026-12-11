import type { InterfaceLanguage, SupportedLanguage } from './transcription'

const whisperCodes = 'en zh de es ru ko fr ja pt tr pl ca nl ar sv it id hi fi vi he uk el ms cs ro da hu ta no th ur hr bg lt la mi ml cy sk te fa lv bn sr az sl kn et mk br eu is hy ne mn bs kk sq sw gl mr pa si km sn yo so af oc ka be tg sd gu am yi lo uz fo ht ps tk nn mt sa lb my bo tl mg as tt haw ln ha ba jw su yue'.split(' ')
const m2m100Codes = 'af am ar ast az ba be bg bn br bs ca ceb cs cy da de el en es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig ilo is it ja jv ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no ns oc or pa pl ps pt ro ru sd si sk sl so sq sr ss su sv sw ta th tl tn tr uk ur uz vi wo xh yi yo zh zu'.split(' ')
const m2m100Set = new Set(m2m100Codes)
const languageNames = new Intl.DisplayNames(['pt-BR'], { type: 'language' })
const aliases: Record<string, string> = { jw: 'jv' }

function labelFor(code: string): string {
  if (code === 'ns') return 'Soto do Norte'
  const name = languageNames.of(aliases[code] || code) || code
  return name.charAt(0).toLocaleUpperCase('pt-BR') + name.slice(1)
}

export function localizedLanguageName(code: string, locale: InterfaceLanguage): string {
  if (code === 'ns') return { en: 'Northern Sotho', 'pt-BR': 'Soto do Norte', es: 'Sotho septentrional', fr: 'Sotho du Nord' }[locale]
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(aliases[code] || code)
  return name && name !== (aliases[code] || code) ? name.charAt(0).toLocaleUpperCase(locale) + name.slice(1) : code
}

const whisperOnly = whisperCodes.map((whisperCode): SupportedLanguage => ({
  id: whisperCode,
  label: labelFor(whisperCode),
  whisperCode,
  translationCode: whisperCode === 'jw' ? 'jv' : m2m100Set.has(whisperCode) ? whisperCode : undefined,
  supportsTranscription: true,
  supportsTranslation: whisperCode === 'jw' || m2m100Set.has(whisperCode),
}))

const whisperIdByTranslationCode = new Map(whisperOnly.flatMap(language => language.translationCode ? [[language.translationCode, language.id] as const] : []))
const translationOnly = m2m100Codes
  .filter(code => !whisperIdByTranslationCode.has(code))
  .map((translationCode): SupportedLanguage => ({
    id: translationCode,
    label: labelFor(translationCode),
    translationCode,
    supportsTranscription: false,
    supportsTranslation: true,
  }))

export const supportedLanguages: SupportedLanguage[] = [...whisperOnly, ...translationOnly]
export const transcribableLanguages = whisperOnly
export const translatableLanguages = [...whisperOnly.filter(language => language.supportsTranslation), ...translationOnly]
export const languageById = new Map(supportedLanguages.map(language => [language.id, language]))
export const languageByWhisperCode = new Map(whisperOnly.map(language => [language.whisperCode!, language]))

const pinnedCodes = ['pt', 'en', 'es', 'it', 'fr', 'de']
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

export function orderLanguages(languages: SupportedLanguage[], locale: InterfaceLanguage = 'pt-BR'): SupportedLanguage[] {
  const rank = new Map(pinnedCodes.map((code, index) => [code, index]))
  return [...languages].sort((a, b) => {
    const aRank = rank.get(a.id)
    const bRank = rank.get(b.id)
    if (aRank !== undefined || bRank !== undefined) return (aRank ?? Infinity) - (bRank ?? Infinity)
    return normalized(localizedLanguageName(a.id, locale)).localeCompare(normalized(localizedLanguageName(b.id, locale)), locale)
  })
}

export function normalizeLanguageSearch(value: string): string {
  return normalized(value.trim())
}
