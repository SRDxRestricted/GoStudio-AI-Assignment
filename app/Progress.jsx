import {useEffect,useState} from 'react'

export function duration(ms){
  const seconds=Math.floor(ms/1000)
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+
    String(seconds%60).padStart(2,'0')+'.'+Math.floor(ms%1000/100)
}

export default function Progress({start,label,percent,queued,thinking}){
  const [elapsed,setElapsed]=useState(0)
  useEffect(()=>{
    const update=()=>setElapsed(performance.now()-start)
    update()
    const interval=setInterval(update,100)
    return ()=>clearInterval(interval)
  },[start])
  const estimate=Math.round(95*(1-Math.exp(-elapsed/18000)))
  const value=percent??(queued?0:estimate)
  return <article className="rendering">
    <div className="row">
      {!thinking && value<100 && <span className="renderDots" aria-hidden="true"><i/><i/><i/></span>}
      <span role="status">{queued?'In queue':label}</span>
      <time role="timer" aria-label="Elapsed time">{duration(elapsed)}</time>
    </div>
    {!thinking&&<div className="meter">
      <progress max="100" value={value} aria-label={percent==null?'Estimated progress':'Operation progress'}/>
      <span>{percent==null&&!queued?'Est. ':''}{value}%</span>
    </div>}
  </article>
}
