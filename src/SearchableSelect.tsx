import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { normalizeLanguageSearch } from '../shared/languages'
import { useI18n } from './i18n'

export interface SelectOption { value: string; label: string; disabled?: boolean }

export function SearchableSelect({ value, options, disabled, onChange, ariaLabel, searchable = true, placeholder }: {
  value: string
  options: SelectOption[]
  disabled?: boolean
  onChange: (value: string) => void
  ariaLabel: string
  searchable?: boolean
  placeholder?: string
}) {
  const { t } = useI18n()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [placement, setPlacement] = useState<'above' | 'below'>('below')
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const selected = options.find(option => option.value === value)
  const filtered = useMemo(() => {
    const needle = normalizeLanguageSearch(query)
    return needle ? options.filter(option => normalizeLanguageSearch(`${option.label} ${option.value}`).includes(needle)) : options
  }, [options, query])

  const close = () => { setOpen(false); setQuery('') }
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) close() }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const show = () => {
    if (disabled) return
    const index = options.findIndex(option => option.value === value && !option.disabled)
    setOpen(true)
    setQuery('')
    setActive(index >= 0 ? index : Math.max(0, options.findIndex(option => !option.disabled)))
    const bounds = rootRef.current?.getBoundingClientRect()
    if (bounds) setPlacement(bounds.top > window.innerHeight - bounds.bottom && window.innerHeight - bounds.bottom < 260 ? 'above' : 'below')
  }
  const choose = (option: SelectOption) => {
    if (option.disabled) return
    onChange(option.value)
    close()
  }
  const moveActive = (direction: 1 | -1, list = filtered) => {
    if (!list.length) return
    setActive(current => {
      let index = current
      for (let count = 0; count < list.length; count++) {
        index = (index + direction + list.length) % list.length
        if (!list[index].disabled) return index
      }
      return current
    })
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) show(); else moveActive(1) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); if (!open) show(); else moveActive(-1) }
    else if (event.key === 'Home' && open) { event.preventDefault(); setActive(filtered.findIndex(option => !option.disabled)) }
    else if (event.key === 'End' && open) { event.preventDefault(); setActive(filtered.reduce((last, option, index) => option.disabled ? last : index, -1)) }
    else if (event.key === 'Enter' && open) { event.preventDefault(); const option = filtered[active]; if (option) choose(option) }
    else if (event.key === 'Escape' && open) { event.preventDefault(); close(); inputRef.current?.blur() }
  }

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); moveActive(event.key === 'ArrowDown' ? 1 : -1, options) }
    else if (open && event.key === 'Enter') { event.preventDefault(); const option = options[active]; if (option) choose(option) }
    else if (open && event.key === 'Escape') { event.preventDefault(); close() }
    else if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); show(); if (searchable) requestAnimationFrame(() => inputRef.current?.focus()) }
  }
  return <div className="searchable-select" ref={rootRef}>
    {open && searchable ? <input ref={inputRef} role="combobox" aria-label={ariaLabel} aria-autocomplete="list" aria-expanded="true" aria-controls={listId} aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined} disabled={disabled} autoFocus value={query} placeholder={placeholder ?? t('select.searchLanguage')} onChange={event => { setQuery(event.target.value); setActive(0) }} onKeyDown={onKeyDown} onBlur={event => { if (!rootRef.current?.contains(event.relatedTarget as Node)) close() }} /> : <button type="button" className="searchable-trigger" role="combobox" aria-label={ariaLabel} aria-expanded={open} aria-controls={listId} aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined} disabled={disabled} onClick={() => open ? close() : (show(), searchable && requestAnimationFrame(() => inputRef.current?.focus()))} onKeyDown={onTriggerKeyDown}>{selected?.label || ''}</button>}
    <ChevronDown className="searchable-chevron" size={16} aria-hidden="true" />
    {open && <div className={`searchable-options ${placement}`} id={listId} role="listbox" aria-label={ariaLabel}>
      {filtered.length ? filtered.map((option, index) => <button key={option.value} id={`${listId}-${index}`} type="button" role="option" aria-selected={option.value === value} aria-disabled={option.disabled || undefined} disabled={option.disabled} className={index === active ? 'active' : ''} onMouseEnter={() => { if (!option.disabled) setActive(index) }} onMouseDown={event => event.preventDefault()} onClick={event => { event.preventDefault(); event.stopPropagation(); choose(option) }}>{option.label}</button>) : <span className="searchable-empty">{t('select.noResults')}</span>}
    </div>}
  </div>
}
