import {createElement as h} from 'react'

function cells(line){
  if(!line?.includes('|'))return []
  return line.trim().replace(/^\||(?<!\\)\|$/g,'').split(/(?<!\\)\|/)
    .map(cell=>cell.trim().replace(/\\\|/g,'|'))
}

const intro='Generate one finished image for this brief. Follow only the selected direction.'

// Older comparisons joined individual characters with newlines.
export function repairDirection(text){
  return text.replace(/^(?:[^\r\n]\n){4,}[^\r\n]$/gmu,run=>run.replaceAll('\n',''))
}

export function restoreTurn(turn){
  return turn.prompt?.startsWith(intro)?{...turn,prompt:repairDirection(turn.prompt)}:turn
}

function actions(headings,rows,action){
  if(!action||headings[0]!=='Direction'||rows[0][0]!=='Visual idea')return null
  return h('tfoot',null,h('tr',null,
    h('th',{scope:'row'},action.notice||'Uses fal credits'),
    headings.slice(1).map((title,i)=>{
      const prompt=[
        intro,
        repairDirection(action.context).slice(0,720),
        'Direction: '+title.slice(0,80),
        ...rows.filter(([key])=>key!=='Trade-off').map(row=>row[0]+': '+row[i+1].slice(0,150))
      ].join('\n').slice(0,1600)
      return h('td',{key:i},h('button',{type:'button',className:'directionGenerate',
        disabled:action.disabled,'aria-label':'Generate with this direction: '+title,
        onClick:()=>action.onGenerate(prompt)},'Generate with this direction'))
    })))
}

function blocks(text,format,action){
  const lines=text.split(/\r?\n/)
  const result=[]
  let start=0
  function prose(end){
    const value=lines.slice(start,end).join('\n').trim()
    if(value)result.push(h('p',{key:start},format(value)))
  }
  for(let i=0;i<lines.length-2;i++){
    const headings=cells(lines[i])
    if(headings.length<2)continue
    const divider=cells(lines[i+1])
    if(divider.length!==headings.length||!divider.every(cell=>/^:?-{2,}:?$/.test(cell)))continue
    const rows=[]
    let end=i+2
    while(end<lines.length){
      const row=cells(lines[end])
      if(row.length!==headings.length)break
      rows.push(row)
      end++
    }
    if(!rows.length)continue
    prose(i)
    result.push(h('div',{key:i,className:'directorTable',tabIndex:0,role:'region','aria-label':'Design comparison'},
      h('table',null,
        h('thead',null,h('tr',null,headings.map((label,j)=>h('th',{key:j,scope:'col'},format(label))))),
        h('tbody',null,rows.map((row,k)=>h('tr',{key:k},row.map((cell,j)=>j===0
          ? h('th',{key:j,scope:'row'},format(cell))
          : h('td',{key:j},format(cell)))))),
        actions(headings,rows,action))))
    start=end
    i=end-1
  }
  prose(lines.length)
  return result
}

// Format replies at display time so saved conversations benefit too.
export function formatReply(text,action){
  const colors=new Set()
  const clean=text
    .replace(/^(\s*(?:[-•*] )?)["“]([^"”\n]{1,70})["”](?=\s*:)/gm,'$1$2')
    .replace(/["“`](#[\da-f]{3,8})["”`]/gi,'$1')
    .replace(/["“](\*\*[^*\n]+\*\*)["”]/g,'$1')
    .replace(/^#{1,6}\s+(.+)$/gm,'**$1**')
    .replace(/^([ \t]*)[-*] +/gm,'$1• ')
  function inline(value){
    return value.split(/(#[a-f\d]{8}\b|#[a-f\d]{6}\b|#[a-f\d]{4}\b|#[a-f\d]{3}\b)/gi)
      .map((part,i)=>{
        if(i%2===0)return part
        colors.add(part.toUpperCase())
        return h('span',{className:'colorCode',key:i},
          h('i',{'aria-hidden':true,style:{backgroundColor:part}}),part)
      })
  }
  const content=blocks(clean,value=>value.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__)/g).map((part,i)=>{
    if(i%2===0)return inline(part)
    const label=part.slice(2,-2).replace(/^["“](.+)["”](:?)$/,'$1$2')
    return h('strong',{key:i},inline(label))
  }),action)
  return {content,colors:[...colors].slice(0,6)}
}
