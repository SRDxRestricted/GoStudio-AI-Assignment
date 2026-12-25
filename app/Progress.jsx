import {useEffect,useState} from 'react'

export function duration(ms){
  const seconds=Math.floor(ms/1000)
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+
    String(seconds%60).padStart(2,'0')+'.'+Math.floor(ms%1000/100)
}

// A continuous contour drawing, independent of the provider's unknown progress.
const contours=Array.from({length:36},(_,i)=>{
  const y=92+i*2
  return <path key={i} style={{animationDelay: (-i*.083)+'s'}}
    d={`M0 ${y} C105 ${y+50},172 ${35+i*6},274 ${107+i*2}
        S430 ${-48+i*6},540 ${90+i*2} S696 ${y-44},800 ${y}`}/>
})

export default function Progress({start,label}){
  const [elapsed,setElapsed]=useState(0)
  useEffect(()=>{
    const update=()=>setElapsed(performance.now()-start)
    update()
    const interval=setInterval(update,100)
    return ()=>clearInterval(interval)
  },[start])
  return <article className="rendering">
    <div className="contour">
      <svg aria-hidden="true" viewBox="0 0 800 270" preserveAspectRatio="none">
        <defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="10" r="1" fill="currentColor" opacity=".17"/></pattern></defs>
        <rect width="800" height="270" fill="url(#dots)"/>
        <g fill="none" stroke="currentColor" strokeWidth="1.2">{contours}</g>
      </svg>
      <span/><span/><span/><span/>
    </div>
    <div className="row"><span role="status">{label}</span>
      <time role="timer" aria-label="Elapsed time">{duration(elapsed)}</time>
    </div>
  </article>
}
