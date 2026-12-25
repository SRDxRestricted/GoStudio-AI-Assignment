import {useEffect,useRef,useState} from 'react'

export default function PromptEditor({auth,value,change,editing,busy,editor,pick,onToggle}){
  const [enabled,setEnabled]=useState(true)
  const [draft,setDraft]=useState(null)
  const [result,setResult]=useState(null)
  const [composing,setComposing]=useState(false)
  const request=useRef(null)
  const active=result?.input===value && result.editing===editing && !busy && !composing ? result : null
  const suggestion=active?.text || ''

  function dismiss(){
    request.current?.abort()
    setDraft(null)
    setResult(null)
  }

  useEffect(()=>{
    try{if(localStorage.getItem('frame-suggestions')==='off'){setEnabled(false);onToggle(false)}}catch{}
    return ()=>request.current?.abort()
  },[])
  useEffect(()=>{
    if(busy || composing || !draft || draft.input!==value || !value.trim() ||
      (!draft.manual && (!enabled || value.trim().length<3)))return
    const controller=new AbortController()
    request.current=controller
    const {manual}=draft
    const timer=setTimeout(async()=>{
      const state={input:value,editing,manual}
      setResult({...state,waiting:true})
      try{
        const response=await fetch('/api/enhance',{
          method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...auth,prompt:value,editing})
        })
        const data=await response.json()
        if(controller.signal.aborted)return
        if(!response.ok||!data.suggestion){
          setResult({...state,error:data.error||'No changes suggested.'})
        }else setResult({...state,text:data.suggestion})
      }catch{
        if(!controller.signal.aborted)setResult({...state,error:'Suggestions unavailable.'})
      }
    },manual?0:550)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[draft,value,enabled,busy,editing,composing,auth])

  function accept(){
    if(!suggestion)return
    dismiss()
    change(suggestion)
    requestAnimationFrame(()=>{
      editor.current?.focus()
      editor.current?.setSelectionRange(suggestion.length,suggestion.length)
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
    onToggle(!enabled)
    try{localStorage.setItem('frame-suggestions',enabled?'off':'on')}catch{}
  }
  return <>
    <div className="draft">
      <div className="mirror" aria-hidden="true">{value}{'\u200b'}</div>
      <textarea ref={editor} required maxLength={1600} disabled={busy} aria-label="Image brief" value={value}
        aria-describedby={suggestion?'promptSuggestion assistInfo':'assistInfo'}
        onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();pick(e.clipboardData.files[0])}}}
        placeholder={editing?'What would you like to change?':'Describe the image you have in mind…'}
        onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)}
        onChange={e=>{
          const input=e.target.value
          dismiss()
          change(input)
          if(enabled)setDraft({input,manual:false})
        }}
        onKeyDown={onKey}/>
    </div>
    {suggestion && <p id="promptSuggestion" className="rewrite" role="status">{suggestion}</p>}
    <div className="assist" id="assistInfo">
      {suggestion?<><button type="button" onClick={accept} aria-label="Accept suggestion"><kbd>Tab</kbd> Accept</button>
        <button type="button" onClick={dismiss}>Dismiss</button></>:
        <span role="status">{active?.waiting?'Writing…':active?.error}</span>}
      <button type="button" className="enhance" onClick={()=>{
        dismiss()
        setDraft({input:value,manual:true})
        editor.current?.focus()
      }} disabled={busy||!value.trim()||active?.waiting&&active.manual}>Enhance</button>
      <button type="button" aria-pressed={enabled} title="Send draft text to Groq after a typing pause" onClick={toggle}>
        Groq {enabled?'on':'off'}
      </button>
    </div>
  </>
}
