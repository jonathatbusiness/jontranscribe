import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTranslationUnits, alignTranslatedUnits } from '../shared/translation-segmentation'

test('joins a sentence across three segments and preserves every source word',()=>{
  const input=[
    {id:2,startMs:0,endMs:900,text:'A descoberta foi apresentada'},
    {id:3,startMs:900,endMs:1800,text:'na União Geofísica'},
    {id:4,startMs:1800,endMs:2700,text:'Americana em São Francisco.'},
    {id:5,startMs:2800,endMs:3600,text:'Outra frase.'},
  ]
  const units=buildTranslationUnits(input,'pt')
  assert.equal(units.length,2)
  assert.deepEqual(units[0].segmentIds,[2,3,4])
  assert.equal(units[0].text,input.slice(0,3).map(s=>s.text).join(' '))
  const subtitles=alignTranslatedUnits(units.map((unit,i)=>({...unit,translatedText:i?'Another sentence.':'The discovery was presented at the American Geophysical Union in San Francisco.'})))
  assert.equal(subtitles[0].startMs,0)
  assert.equal(subtitles[0].endMs,2700)
  assert.deepEqual(subtitles.map(s=>s.id),[1,2])
})

test('abbreviations, decimals, pauses and scripts without spaces',()=>{
  const units=buildTranslationUnits([
    {id:0,startMs:0,endMs:500,text:'Dr.'},
    {id:1,startMs:500,endMs:900,text:'Silva mediu 3.14'},
    {id:2,startMs:900,endMs:1300,text:'metros.'},
    {id:3,startMs:4000,endMs:4500,text:'次の'},
    {id:4,startMs:4500,endMs:5000,text:'文です。'},
  ],'ja')
  assert.deepEqual(units.map(u=>u.segmentIds),[[0,1,2],[3,4]])
  assert.equal(units[1].text,'次の文です。')
  assert.throws(()=>alignTranslatedUnits([{...units[0],translatedText:''}]))
})

test('splits a long translated unit across its full 22.16-second interval',()=>{
  const text=('A descoberta foi apresentada na reunião da União Geofísica Americana em São Francisco. ').repeat(3).trim()
  const source=[{id:0,startMs:0,endMs:7000,text:'one'},{id:1,startMs:7000,endMs:14000,text:'two'},{id:2,startMs:14000,endMs:22160,text:'three'}]
  const subtitles=alignTranslatedUnits([{id:0,segmentIds:[0,1,2],startMs:0,endMs:22160,text:'source',translatedText:text}],source,'pt')
  assert.ok(subtitles.length>=4)
  assert.equal(subtitles[0].startMs,0)
  assert.equal(subtitles.at(-1)?.endMs,22160)
  assert.ok(subtitles.every((subtitle,i)=>subtitle.endMs>subtitle.startMs&&(!i||subtitle.startMs===subtitles[i-1].endMs)))
  assert.ok(subtitles.every(subtitle=>subtitle.text.split('\n').length<=2&&subtitle.text.split('\n').every(line=>line.length<=42)))
  assert.equal(subtitles.map(subtitle=>subtitle.text.replace('\n',' ')).join(' '),text)
})

test('splits writing without spaces without losing characters',()=>{
  const text='これは長い字幕の文章です。'.repeat(18)
  const subtitles=alignTranslatedUnits([{id:0,segmentIds:[0],startMs:100,endMs:15000,text:'source',translatedText:text}],[],'ja')
  assert.equal(subtitles.map(subtitle=>subtitle.text).join(''),text)
  assert.equal(subtitles.at(-1)?.endMs,15000)
})
