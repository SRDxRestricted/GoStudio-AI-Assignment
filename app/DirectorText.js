import {createElement as h} from 'react'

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
  const content=clean.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__)/g).map((part,i)=>{
    if(i%2===0)return inline(part)
    const label=part.slice(2,-2).replace(/^["“](.+)["”](:?)$/,'$1$2')
    return h('strong',{key:i},inline(label))
  })
  return {content,colors:[...colors].slice(0,6)}
}
