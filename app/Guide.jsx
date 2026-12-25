import {useState} from 'react'

export async function inspectBrief(auth,prompt,editing,source){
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
    body:JSON.stringify({...auth,clarify:true,prompt,editing,image,consent:Boolean(image)})})
  if(!res.ok)throw Error()
  const {questions}=await res.json()
  if(!Array.isArray(questions))throw Error()
  return questions
}

export default function Guide({questions,prompt,finish,cancel}){
  const [index,setIndex]=useState(0)
  const [answers,setAnswers]=useState({})
  const q=questions[index]
  const answer=answers[index]||''
  const choose=value=>setAnswers({...answers,[index]:value})
  const last=index===questions.length-1
  const brief=[prompt,...questions.flatMap((item,i)=>answers[i]?.trim()?
    [item.text+' '+answers[i].trim()]:[])].join('\n')
  const long=brief.length>1600
  return <article>
    <p className="bubble">{prompt}</p>
    <form className="guide" onSubmit={e=>{
      e.preventDefault()
      if(!long)last?finish(brief):setIndex(index+1)
    }}>
      <small>Frame · {index+1} of {questions.length}</small>
      <h3 aria-live="polite">{q.text}</h3>
      {q.options.map(option=><button type="button" key={option} className="choice"
        aria-pressed={answer===option} onClick={()=>choose(answer===option?'':option)}>{option}</button>)}
      <input aria-label="Your own answer" placeholder="Or write your own answer" maxLength={240}
        value={q.options.includes(answer)?'':answer} onChange={e=>choose(e.target.value)}/>
      {long&&<small role="alert">Shorten the answer or skip to fit 1,600 characters.</small>}
      <div className="row">
        <button type="button" onClick={()=>index?setIndex(index-1):cancel()}>{index?'Back':'Edit prompt'}</button>
        <button type="button" onClick={()=>finish(prompt)}>Skip all</button>
        <button className="accent" disabled={long}>{last?'Review prompt':answer.trim()?'Next':'Skip'}</button>
      </div>
    </form>
  </article>
}
