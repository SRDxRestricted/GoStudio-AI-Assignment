import {createElement as h} from 'react'

function cells(line){
  if(!line?.includes('|'))return []
  return line.trim().replace(/^\||(?<!\\)\|$/g,'').split(/(?<!\\)\|/)
    .map(cell=>cell.trim().replace(/\\\|/g,'|'))
}

function blocks(text,format){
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
          : h('td',{key:j},format(cell)))))))))
    start=end
    i=end-1
  }
  prose(lines.length)
  return result
}

// Format replies at display time so saved conversations benefit too.
export function formatReply(text){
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
  }))
  return {content,colors:[...colors].slice(0,6)}
}
