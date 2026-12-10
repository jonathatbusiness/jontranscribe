import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { timestampMilliseconds } from '../shared/transcript-timestamps'

test('Whisper.cpp JSON timestamps and offsets are milliseconds without double conversion', async () => {
  const fixture = JSON.parse(await readFile(new URL('./fixtures/whisper-cpp-1.9.6-timestamps.json', import.meta.url), 'utf8'))
  const segment = fixture.transcription[0]
  assert.equal(timestampMilliseconds(segment.timestamps.from), 5500)
  assert.equal(timestampMilliseconds(segment.offsets.from, 'milliseconds'), 5500)
  assert.equal(timestampMilliseconds(5.5, 'seconds'), 5500)
})

test('rejects negative, malformed, and out-of-range textual timestamps', () => {
  assert.throws(() => timestampMilliseconds(-1))
  assert.throws(() => timestampMilliseconds('00:67:05,500'))
  assert.throws(() => timestampMilliseconds('not-a-time'))
})
