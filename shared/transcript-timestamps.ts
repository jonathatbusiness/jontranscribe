export function timestampMilliseconds(value: unknown, numericUnit: 'seconds' | 'milliseconds' = 'seconds'): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.round(numericUnit === 'seconds' ? value * 1000 : value)
  if (typeof value === 'string') {
    const match = value.match(/^(?:(\d+):)?([0-5]\d):([0-5]\d)(?:[.,](\d{1,3}))?$/)
    if (match) return (Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000 + Number((match[4] || '').padEnd(3, '0'))
  }
  throw new Error('Timestamp inválido.')
}
