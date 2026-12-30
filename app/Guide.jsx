import {useState} from 'react'

export async function inspectBrief(prompt,editing,source){
  let image=source
  if(source instanceof File){
    const bitmap=await createImageBitmap(source)
    const scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
    bitmap.close()
    image=canvas.toDataURL('image/jpeg',.8)
  }
  const res=await fetch('/api/enhance',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({clarify:true,prompt,editing,image,consent:Boolean(image)})})
  if(!res.ok)throw Error()
  const {questions,fallback}=await res.json()
  if(!Array.isArray(questions)||!questions.length)throw Error()
  return {questions,fallback}
}

export default function Guide({questions,finish,cancel,fallback}){
  const [index,setIndex]=useState(0)
  const [answers,setAnswers]=useState({})
  const q=questions[index]
  const answer=answers[index]||''
  const choose=value=>setAnswers({...answers,[index]:value})
  const last=index===questions.length-1
  const choices=questions.flatMap((item,i)=>answers[i]?.trim()
    ? [{question:item.text,answer:answers[i].trim()}] : [])
  return <form className="guide" onSubmit={e=>{
      e.preventDefault()
      if(last)finish(choices)
      else setIndex(index+1)
    }}>
      <small>{fallback?'Frame · Suggested question':'Frame · Follow-up'}</small>
      <h3 aria-live="polite">{q.text}</h3>
      {q.options.map(option=><button type="button" key={option} className="choice"
        aria-pressed={answer===option} onClick={()=>choose(answer===option?'':option)}>{option}</button>)}
      <input aria-label="Your own answer" placeholder="Or write your own answer" maxLength={240}
        value={q.options.includes(answer)?'':answer} onChange={e=>choose(e.target.value)}/>
      <div className="row">
        <button type="button" onClick={()=>index?setIndex(index-1):cancel()}>{index?'Back':'Edit prompt'}</button>
        <button type="button" onClick={()=>finish([])}>Skip all</button>
        <button className="accent">{last?'Continue':answer.trim()?'Next':'Skip'}</button>
      </div>
    </form>
}
