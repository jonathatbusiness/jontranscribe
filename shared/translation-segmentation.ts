export interface TranslationSegment { id:number; startMs:number; endMs:number; text:string }
export interface TranslationUnit { id:number; segmentIds:number[]; startMs:number; endMs:number; text:string; translatedText?:string }
export interface AlignedSubtitle { id:number; startMs:number; endMs:number; text:string; segmentIds:number[] }

const abbreviations = /(?:\b(?:sr|sra|dr|dra|prof|profa|etc|av|ex|mr|mrs|ms|st|vs|e\.g|i\.e))\.$/iu
const terminal = /[.!?。！？]["'”’)]*$/u
const paragraph = /\n\s*\n/u
const joinText = (a:string,b:string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u.test(a) && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(b) ? a+b : `${a} ${b}`

export function buildTranslationUnits(segments:TranslationSegment[], locale:string):TranslationUnit[] {
  const units:TranslationUnit[]=[]
  let current:TranslationUnit|undefined
  for(const segment of segments){
    const text=segment.text.trim()
    if(!text)continue
    const previous=current && segments.find(s=>s.id===current!.segmentIds[current!.segmentIds.length-1])
    const pause=previous?segment.startMs-previous.endMs:0
    const ended=previous && terminal.test(previous.text.trim()) && !abbreviations.test(previous.text.trim())
    const split=!current || pause>1500 || Boolean(previous && paragraph.test(previous.text)) || Boolean(ended) || (current.text.length+text.length>700)
    if(split){current={id:units.length,segmentIds:[segment.id],startMs:segment.startMs,endMs:segment.endMs,text};units.push(current)}
    else {current!.segmentIds.push(segment.id);current!.endMs=segment.endMs;current!.text=joinText(current!.text,text)}
  }
  // Intl.Segmenter is useful for sentence boundaries inside a segment, but a unit
  // cannot be split there without inventing word timestamps.
  void locale
  return units
}

function tokensFor(text:string,locale:string):string[] {
  const spaced=/\s/u.test(text)
  if(spaced)return text.match(/\S+\s*/gu)||[]
  const constructor=(Intl as typeof Intl & {Segmenter?:new (locale:string,options:{granularity:'grapheme'})=>{segment:(value:string)=>Iterable<{segment:string}>}}).Segmenter
  if(constructor)return [...new constructor(locale,{granularity:'grapheme'}).segment(text)].map(part=>part.segment)
  return Array.from(text)
}

function linesFor(text:string,latin:boolean):string {
  if(!latin||text.length<=42)return text
  const words=text.split(' ')
  let first='',second=''
  for(const word of words){
    if(!second && (!first || `${first} ${word}`.length<=42))first=first?`${first} ${word}`:word
    else second=second?`${second} ${word}`:word
  }
  return second?`${first}\n${second}`:first
}

export function alignTranslatedUnits(units:TranslationUnit[],segments:TranslationSegment[]=[],locale='pt'):AlignedSubtitle[] {
  const subtitles:AlignedSubtitle[]=[]
  for(const [index,unit] of units.entries()){
    const text=unit.translatedText?.trim()
    if(!text)throw Error('Unidade traduzida vazia.')
    if(unit.startMs<0||unit.endMs<unit.startMs||index>0&&unit.startMs<units[index-1].endMs)throw Error('Intervalos de legendas inválidos ou sobrepostos.')
    const latin=/\s/u.test(text)
    const limit=latin?84:42
    const count=Math.max(1,Math.ceil(text.length/limit),Math.ceil((unit.endMs-unit.startMs)/7000))
    const tokens=tokensFor(text,locale)
    const parts:string[]=[]
    let offset=0
    for(let part=0;part<count && offset<tokens.length;part++){
      const remaining=count-part
      const target=Math.ceil((tokens.length-offset)/remaining)
      let end=Math.min(tokens.length,offset+target)
      if(remaining>1){
        const min=Math.max(offset+1,end-4),max=Math.min(tokens.length-remaining+1,end+4)
        let best=end,bestScore=Infinity
        for(let candidate=min;candidate<=max;candidate++){
          const before=tokens[candidate-1]?.trimEnd()||''
          const score=Math.abs(candidate-end)-( /[.!?。！？;:,]$/u.test(before)?3:0)
          if(score<bestScore){best=candidate;bestScore=score}
        }
        end=best
      }
      parts.push(tokens.slice(offset,end).join('').trim())
      offset=end
    }
    if(offset<tokens.length)parts[parts.length-1]+=tokens.slice(offset).join('')
    const boundaries=[unit.startMs]
    const original=segments.filter(segment=>unit.segmentIds.includes(segment.id))
    for(let part=1;part<parts.length;part++){
      const fraction=parts.slice(0,part).join('').length/parts.join('').length
      const ideal=unit.startMs+(unit.endMs-unit.startMs)*fraction
      const lower=boundaries[boundaries.length-1]
      const candidate=original.map(s=>s.endMs).filter(ms=>ms>lower&&ms<unit.endMs).sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal))[0]
      boundaries.push(Math.round(candidate!==undefined&&Math.abs(candidate-ideal)<=1500?candidate:ideal))
    }
    boundaries.push(unit.endMs)
    for(let part=0;part<parts.length;part++){
      if(!parts[part]||boundaries[part+1]<=boundaries[part])throw Error('Tempo insuficiente para segmentar a legenda.')
      subtitles.push({id:subtitles.length+1,startMs:boundaries[part],endMs:boundaries[part+1],text:linesFor(parts[part],latin),segmentIds:[...unit.segmentIds]})
    }
  }
  return subtitles
}
