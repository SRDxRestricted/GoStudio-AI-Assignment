'use client'
import {useState,useEffect,useRef} from 'react'

const examples = ['A coastal print with a vermilion sun and layered mountains',
  'A cobalt glass bottle on travertine, hard afternoon shadows',
  'A quiet street in Kyoto at dusk, shot on 35mm film']

export default function Studio(){
  const [auth,setAuth]=useState(null)
  const [live,setLive]=useState(false)
  const [history,setHistory]=useState([])
  const [turns,setTurns]=useState([])
  const [prompt,setPrompt]=useState('')
  const [reference,setReference]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const bottom=useRef(null)
  const lock=useRef(false)
  const last=turns.at(-1)
  const pending=last?.pending
  useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth'})},[turns,busy,error])

  async function post(data){
    const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data)})
    const json=await res.json()
    if(!res.ok) throw Error(json.error)
    return json
  }
  function reset(){
    setTurns([]); setError(''); setReference(''); setPrompt('')
  }
  async function login(e){
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.currentTarget))
    try{
      await post({...values,login:true})
      setAuth(values);reset()
      try {setHistory(JSON.parse(localStorage.getItem('frame:'+values.user)||'[]'))} catch {}
    } catch(err){setError(err.message)}
  }
  async function send(e){
    e.preventDefault()
    if(lock.current) return
    const form=new FormData(e.currentTarget)
    const answers=pending?.approval ? e.nativeEvent.submitter.value :
      pending?.questions.map(q=>({question_id:q.id,selected_option_ids:form.getAll(q.id),
        ...(form.get('text-'+q.id)?.trim()?{text:form.get('text-'+q.id).trim()}:{})}))
    if(Array.isArray(answers) && answers.some(a=>!a.text&&!a.selected_option_ids.length)){
      setError('Answer each question before continuing.');return
    }
    if(live && !confirm('Send this turn to fal? Live requests may consume credits.')) return
    lock.current=true;setBusy(true);setError('')
    try{
      const response=await post({...auth,prompt,reference,live,conversation:last?.conversation,pending,answers})
      const id=last?.id || crypto.randomUUID()
      const next=[...turns,{...response,id,live,prompt:pending ? (pending.approval?answers:'Answers sent') : prompt}]
      setTurns(next);setPrompt('');setReference('')
      const updated=[next,...history.filter(h=>h[0].id!==id)].slice(0,12)
      setHistory(updated)
      try {localStorage.setItem('frame:'+auth.user,JSON.stringify(updated))}
      catch {setError('Storage full. This chat is available until you close the page.')}
    } catch(err){setError(err.message)}
    finally{lock.current=false;setBusy(false)}
  }
  if(!auth)return <main className="gate"><form onSubmit={login}>
    <strong>◒ Frame</strong><h1>Image studio</h1>
    <label>Login ID<input name="user" defaultValue="reviewer" required/></label>
    <label>Password<input type="password" name="password" placeholder="Optional in local preview"/></label>
    <button className="accent">Open studio →</button><p role="alert">{error}</p>
    <small>Preview uses a sample image. No fal credits required.</small>
  </form></main>
  return <main>
    <header><strong>◒ Frame</strong>
      <select aria-label="Generation mode" disabled={busy} value={live?'live':'preview'}
        onChange={e=>{reset();setLive(e.target.value==='live')}}>
        <option value="preview">Preview · free</option><option value="live">Live · fal</option>
      </select>
      <button disabled={busy} onClick={reset}>＋ New chat</button>
      <button disabled={busy} onClick={()=>{reset();setAuth(null);setHistory([]);setLive(false)}}>Sign out</button>
    </header>
    <section>
      {history.length>0 && <select aria-label="Recent chats" disabled={busy} value="" onChange={e=>{
        const h=history[Number(e.target.value)];reset();setTurns(h);setLive(h[0].live)
      }}><option value="" disabled>Recent chats on this device</option>
        {history.map((h,i)=><option key={h[0].id} value={i}>{h[0].live?'Live':'Preview'} · {h[0].prompt.slice(0,42)}</option>)}</select>}
      {!turns.length && !busy && <article><small>01 / CREATIVE BRIEF</small>
        <h1>What do you see?</h1><p>Describe the subject, light and mood. Start with a suggestion or write your own.</p>
        {examples.map(x=><button className="idea" key={x} onClick={()=>setPrompt(x)}>{x} ↗</button>)}</article>}
      {turns.map((t,i)=><div key={i}><p className="bubble">{t.prompt}</p>
        <b>◒ Frame</b><p>{t.text}</p>{t.images.map((url,j)=><a key={j} href={url} target="_blank" rel="noreferrer">
          <img src={url} referrerPolicy="no-referrer" alt={t.prompt}/>Open full image ↗</a>)}
        <p role="alert">{t.warning}</p></div>)}
      {busy && <p role="status">Working on your brief…</p>}
      <p role="alert">{error}</p><div ref={bottom}/>
    </section>
    <footer><form onSubmit={send} key={pending?.id || 'brief'}>
      {pending ? pending.approval ? <><p>Allow the agent to continue?</p>
        <button disabled={busy} value="reject">Reject</button><button disabled={busy} value="approve">Approve</button></> :
        <>{pending.questions.map(q=><fieldset key={q.id}><legend>{q.text || q.question}</legend>
          {q.options?.map(o=><label key={o.id}><input type={q.multiple?'checkbox':'radio'} name={q.id} value={o.id}/>{o.label || o.text}</label>)}
          {q.allow_text && <input name={'text-'+q.id} placeholder="Your answer"/>}</fieldset>)}
          <button className="accent" disabled={busy}>Continue</button></> :
        <><textarea required maxLength={1600} disabled={busy} aria-label="Image brief" value={prompt}
          placeholder={last?'What should change?':'Describe an image…'} onChange={e=>setPrompt(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}}/>
        <div className="row">{live?<input type="url" aria-label="Reference image URL" placeholder="Optional HTTPS image URL" value={reference}
          disabled={busy} onChange={e=>setReference(e.target.value)}/>:<small>Sample only · no credits used</small>}
          <button className="accent" disabled={busy||!prompt.trim()}>{live?'Send':'Preview'} ↑</button></div></>}
    </form></footer>
  </main>
}
