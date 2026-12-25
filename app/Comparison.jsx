import {useState} from 'react'

export default function Comparison({images}){
  const [position,setPosition]=useState(50)
  const [ratio,setRatio]=useState(1.5)
  const [failed,setFailed]=useState(false)
  if(failed)return <p role="alert">An image link is unavailable. Switch to side by side to inspect the other image.</p>
  return <div className="split" style={{'--cut':position+'%', '--ratio':ratio}}>
    {images.map(({url},i)=><img key={i} alt={i?'After edit':'Before edit'} src={url}
      referrerPolicy="no-referrer" draggable={false} onError={()=>setFailed(true)}
      ref={img=>{if(i===1 && img?.naturalHeight)setRatio(img.naturalWidth/img.naturalHeight)}}
      onLoad={e=>{if(i===1)setRatio(e.target.naturalWidth/e.target.naturalHeight)}}/>)}
    <span className="before">Before</span><span className="after">After</span>
    <div className="divider" aria-hidden="true"><span>
      <svg width="24" height="18" viewBox="0 0 24 18" stroke="currentColor" fill="none" strokeWidth="1.7">
        <path d="M9 4 4 9l5 5m6-10 5 5-5 5"/></svg>
    </span></div>
    <input type="range" min="0" max="100" step="0.5" value={position}
      aria-label="Compare before and after" aria-valuetext={Math.round(position)+'% before'}
      onChange={e=>setPosition(Number(e.target.value))}
      onDoubleClick={()=>setPosition(50)}/>
  </div>
}
