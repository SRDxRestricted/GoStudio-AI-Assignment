import {useEffect,useRef,useState} from 'react'

export default function PromptEditor({auth,value,change,editing,busy,editor,pick}){
  const [enabled,setEnabled]=useState(true)
  const [draft,setDraft]=useState(null)
  const [result,setResult]=useState(null)
  const [atEnd,setAtEnd]=useState(true)
  const [composing,setComposing]=useState(false)
  const mirror=useRef(null)
  const request=useRef(null)
  const active=result?.input===value && result.editing===editing && !busy && !composing ? result : null
  const suggestion=active?.text && (active.rewrite||atEnd) ? active.text : ''
  const suffix=!active?.rewrite ? suggestion : ''

  function dismiss(){
    request.current?.abort()
    setDraft(null)
    setResult(null)
  }

  useEffect(()=>{
    try{setEnabled(localStorage.getItem('frame-suggestions')!=='off')}catch{}
    return ()=>request.current?.abort()
  },[])
  useEffect(()=>{
    if(busy || composing || !draft || draft.input!==value || !value.trim() ||
      (!draft.rewrite && (!enabled || value.trim().length<3 || !atEnd)))return
    const controller=new AbortController()
    request.current=controller
    const {rewrite}=draft
    const timer=setTimeout(async()=>{
      const state={input:value,editing,rewrite}
      setResult({...state,waiting:true})
      try{
        const response=await fetch('/api/enhance',{
          method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...auth,prompt:value,rewrite,editing})
        })
        const data=await response.json()
        if(controller.signal.aborted)return
        if(!response.ok||!data.suggestion){
          setResult({...state,error:data.error||'No changes suggested.'})
        }else setResult({...state,text:data.suggestion})
      }catch{
        if(!controller.signal.aborted)setResult({...state,error:'Suggestions unavailable.'})
      }
    },rewrite?0:550)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[draft,value,enabled,busy,editing,composing,atEnd,auth])

  function accept(){
    if(!suggestion)return
    const next=active.rewrite?suggestion:value.trimEnd()+suggestion
    dismiss()
    change(next)
    requestAnimationFrame(()=>{
      editor.current?.focus()
      editor.current?.setSelectionRange(next.length,next.length)
    })
  }
  function onKey(e){
    if(e.nativeEvent.isComposing||composing)return
    if(e.key==='Tab' && suggestion && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey){
      e.preventDefault()
      accept()
    }else if(e.key==='Escape')dismiss()
    else if(e.key==='Enter'&&!e.shiftKey){
      e.preventDefault()
      e.currentTarget.form.requestSubmit()
    }
  }
  function toggle(){
    dismiss()
    setEnabled(!enabled)
    try{localStorage.setItem('frame-suggestions',enabled?'off':'on')}catch{}
  }
  return <>
    <div className="draft">
      <div className="mirror" ref={mirror} aria-hidden="true">
        <span>{value}</span>{suffix && <span className="ghost">{value.endsWith(' ')?suffix.trimStart():suffix}</span>}{'\u200b'}
      </div>
      <textarea ref={editor} required maxLength={1600} disabled={busy} aria-label="Image brief" value={value}
        aria-describedby="assistInfo"
        onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();pick(e.clipboardData.files[0])}}}
        placeholder={editing?'What would you like to change?':'Describe the image you have in mind…'}
        onSelect={e=>setAtEnd(e.target.selectionStart===value.length&&e.target.selectionEnd===value.length)}
        onScroll={e=>{mirror.current.scrollTop=e.target.scrollTop}}
        onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)}
        onChange={e=>{
          const input=e.target.value
          dismiss()
          change(input)
          setAtEnd(e.target.selectionStart===input.length)
          if(enabled)setDraft({input,rewrite:false})
        }}
        onKeyDown={onKey}/>
    </div>
    {active?.rewrite && suggestion && <p className="rewrite">{suggestion}</p>}
    <div className="assist" id="assistInfo">
      {suggestion?<><button type="button" onClick={accept} aria-label="Accept suggestion"><kbd>Tab</kbd> Accept</button>
        <button type="button" onClick={dismiss}>Dismiss</button></>:
        <span role="status">{active?.waiting?'Writing…':active?.error}</span>}
      <button type="button" className="enhance" onClick={()=>{
        dismiss()
        setDraft({input:value,rewrite:true})
        editor.current?.focus()
      }} disabled={busy||!value.trim()||active?.waiting&&active.rewrite}>Enhance</button>
      <button type="button" aria-pressed={enabled} title="Send draft text to Groq after a typing pause" onClick={toggle}>
        Groq {enabled?'on':'off'}
      </button>
    </div>
  </>
}
