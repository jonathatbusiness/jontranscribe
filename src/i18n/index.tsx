import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { InterfaceLanguage } from '../../shared/transcription'
import { en, type TranslationKey } from './locales/en'
import { ptBR } from './locales/pt-BR'
import { es } from './locales/es'
import { fr } from './locales/fr'

const catalogs: Record<InterfaceLanguage, Record<TranslationKey, string>> = {
  en, 'pt-BR': ptBR, es, fr
}

interface I18nContextValue {
  interfaceLanguage: InterfaceLanguage
  setInterfaceLanguage: (language: InterfaceLanguage) => void
  t: (key: TranslationKey, params?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [interfaceLanguage, setInterfaceLanguage] = useState<InterfaceLanguage>('en')
  useEffect(() => { document.documentElement.lang = interfaceLanguage }, [interfaceLanguage])
  const t: I18nContextValue['t'] = (key, params) => {
    const value = catalogs[interfaceLanguage][key] || en[key]
    return params ? value.replace(/\{([^{}]+)\}/g, (match, name: string) =>
      Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match) : value
  }
  return <I18nContext.Provider value={{ interfaceLanguage, setInterfaceLanguage, t }}>{children}</I18nContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw Error('I18nProvider ausente.')
  return context
}
