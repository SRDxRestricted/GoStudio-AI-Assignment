import {useEffect,useRef,useState} from 'react'
import './director.css'
import {formatReply} from './DirectorText'

export function WorkspaceSwitch({director=false}){
  return <nav className="workspaceSwitch" aria-label="Switch workspace">
    <a href="#studio" aria-current={!director?'page':undefined}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.6"/>
        <path d="m4 18 5-5 3 3 4-5 5 5"/>
      </svg>Image Studio
    </a>
    <a href="#director" aria-current={director?'page':undefined}>
      <span aria-hidden="true">✳</span>Director
    </a>
  </nav>
}

const welcome="Hey, I’m Frame’s Director. I’ll help turn your rough idea into a clear design strategy. What are you working on?"
const starters=[
  ['Shape a brand','I’m building a brand for '],
  ['Plan a campaign','I want to launch a campaign for '],
  ['Critique an idea','Help me improve this design concept: ']
]

function Reply({text,action}){
  const {content,colors}=formatReply(text,action)
  return <div className="direction">
    <h3><span aria-hidden="true">✳</span> Director</h3>
    {content}
    {!!colors.length&&<div className="palette">{colors.map(color=>
      <span key={color}><i style={{backgroundColor:color}}/>{color}</span>)}</div>}
  </div>
}

export default function Director({skin,brand,theme,Icon,user,onGenerate,unavailable}){
  const key='frame:director:'+user
  const [chats,setChats]=useState([])
  const [id,setId]=useState(null)
  const [draft,setDraft]=useState('')
  const [waiting,setWaiting]=useState('')
  const [error,setError]=useState('')
  const [menu,setMenu]=useState(false)
  const input=useRef(null)
  const bottom=useRef(null)
  const controller=useRef(null)
  const messages=chats.find(c=>c.id===id)?.messages||[]
  useEffect(()=>{
    try{
      const stored=JSON.parse(localStorage.getItem(key)||'[]')
      if(Array.isArray(stored))setChats(stored.filter(c=>c?.messages?.[0]?.content))
    }catch{}
    return ()=>controller.current?.abort()
  },[key])
  useEffect(()=>{
    if(id||waiting)bottom.current?.scrollIntoView({block:'end'})
  },[waiting,id,chats])
  function open(next){
    setMenu(false);setDraft('');setError('');setId(next)
    input.current?.focus()
  }
  async function send(text){
    const content=text.trim()
    if(!content||controller.current)return
    const request=new AbortController()
    controller.current=request
    const thread=[...messages,{role:'user',content}]
    setWaiting(content);setDraft('');setError('')
    try{
      const res=await fetch('/api/director',{method:'POST',signal:request.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:thread.slice(-31)})})
      const data=await res.json()
      if(!res.ok||!data.text)throw Error(data.error||'Director is unavailable.')
      const chat={id:id||crypto.randomUUID(),messages:[...thread,{role:'assistant',content:data.text,context:data.context}]}
      const updated=[chat,...chats.filter(c=>c.id!==id)].slice(0,12)
      setChats(updated);setId(chat.id)
      try{localStorage.setItem(key,JSON.stringify(updated))}
      catch{setError('Browser storage is full. This conversation is only available in this tab.')}
    }catch(err){
      if(request.signal.aborted)return
      setDraft(text)
      setError(err instanceof TypeError||err instanceof SyntaxError?'Could not reach Director. Please try again.':err.message)
    }finally{
      controller.current=null;setWaiting('')
      if(!request.signal.aborted)requestAnimationFrame(()=>input.current?.focus())
    }
  }
  return <main className="studio director" data-theme={skin} onKeyDown={e=>{if(e.key==='Escape')setMenu(false)}}>
    {menu&&<button className="shade" aria-label="Dismiss sidebar" onClick={()=>setMenu(false)}/>}
    <aside className={menu?'visible':''}>
      <div className="row">{brand}<button className="mobile" aria-label="Close sidebar" onClick={()=>setMenu(false)}><Icon name="close"/></button></div>
      <button className="new" disabled={!!waiting} onClick={()=>open(null)}><Icon name="plus"/>New chat</button>
      <h3>Director chats</h3>
      <nav aria-label="Director chats">
        {!chats.length&&<p>Your conversations will appear here.</p>}
        {chats.map(c=><button key={c.id} className={id===c.id?'current':''} disabled={!!waiting}
          onClick={()=>open(c.id)}><Icon name="chat"/><span>{c.messages[0].content}</span></button>)}
      </nav>
      <small>Saved in this browser</small>
    </aside>
    <section className="workspace">
      <header>
        <button className="mobile" aria-label="Open sidebar" onClick={()=>setMenu(true)}><Icon name="menu"/></button>
        <WorkspaceSwitch director/>{theme}
        <button className="mobile" aria-label="New chat" disabled={!!waiting} onClick={()=>open(null)}><Icon name="plus"/></button>
      </header>
      <div className="session">
        <section className="thread" aria-label="Director conversation" role="log">
          <article className={!messages.length&&!waiting?'directorIntro':''}>
            <Reply text={welcome}/>
            {!messages.length&&!waiting&&<div className="starters">{starters.map(([label,seed])=>
              <button key={label} onClick={()=>{setDraft(seed);input.current.focus()}}>{label}<Icon name="arrow"/></button>)}</div>}
            {messages.map((m,i)=>m.role==='user'?<div key={i} className="bubble"><p>{m.content}</p></div>:<Reply key={i} text={m.content} action={{onGenerate,disabled:!!waiting||!!draft.trim()||!!unavailable,
              notice:unavailable||(draft.trim()?'Finish your Director message first.':''),context:m.context||messages.slice(0,i).filter(item=>item.role==='user').map(item=>item.content).join('\n')}}/>)}
            {waiting&&<><div className="bubble"><p>{waiting}</p></div><div className="row thinking" role="status">
              <span className="renderDots" aria-hidden="true"><i/><i/><i/></span>Director is thinking…</div></>}
            <div ref={bottom}/>
          </article>
        </section>
        <footer>
          {error&&<p role="alert">{error}</p>}
          <form className="composer" onSubmit={e=>{e.preventDefault();send(draft)}}>
            <textarea ref={input} aria-label="Message Director" rows={2} maxLength={3000} value={draft}
              placeholder="Share an idea, a goal or a design challenge…" disabled={!!waiting}
              onChange={e=>setDraft(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft)}}}/>
            <div className="row">
              {!!messages.length&&<button type="button" disabled={!!waiting||!!draft.trim()}
                onClick={()=>send('Turn our decisions into a concise design brief I can share with a designer.')}>Create brief</button>}
              <button className="accent" disabled={!!waiting||!draft.trim()}>Send<Icon name="up"/></button>
            </div>
          </form>
        </footer>
      </div>
    </section>
  </main>
}
