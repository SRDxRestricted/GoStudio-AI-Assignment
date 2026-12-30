'use client'
import {useState,useEffect,useRef} from 'react'

import Director from './Director'
import {restoreTurn} from './DirectorText'
import Home,{photos,source} from './Home'

import Progress,{duration} from './Progress'
import PromptEditor from './PromptEditor'
import Guide,{inspectBrief} from './Guide'
import {fallbackQuestion} from '../lib/followup'
import {createModels,editModels,ratios} from '../lib/controls'
import Comparison from './Comparison'
import './interaction.css'

async function readStatus(){
  try{
    const res=await fetch('/api/chat',{cache:'no-store',signal:AbortSignal.timeout(10000)})
    if(res.status===401)return {expired:true}
    return res.ok?await res.json():null
  }catch{return null}
}

const paths={
  moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  link:'M10 13a5 5 0 0 0 7 .2l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.2l-3 3a5 5 0 0 0 7 7l2-2',
  next:'M4 12h16m-7-7 7 7-7 7', prev:'M20 12H4m7 7-7-7 7-7',
  up:'M12 20V4m-7 7 7-7 7 7', plus:'M5 12h14M12 5v14',
  eye:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide:'M3 3l18 18M9 5q7-2 13 7l-3 3M5 8l-3 4q6 9 13 6',
  exit:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  menu:'M3 6h18M3 12h18M3 18h18', close:'M5 5l14 14M19 5 5 19',
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  image:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 9h.1',
  arrow:'M5 19 19 5M6 5h13v13',
  compare:'M9 4H3v16h6m6 0h6V4h-6M12 2v20',
  chat:'M4 4h16v13H9l-5 4z', copy:'M8 8h12v13H8zM4 16H3V3h12v1',
}
function Icon({name}){
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
function Brand(){
  return <div className="brand"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="currentColor">
    <path d="M2 2h28l-6 7H2zM2 12h20l-6 7H2zM2 22h11l-7 8H2z"/></svg>Frame</div>
}
function Art({turn,url}){
  const [failed,setFailed]=useState(false)

  return failed?<span>Image unavailable. The link may have expired.</span>:
    <img src={url} alt={turn.prompt} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
}

function Viewer({images,close}){
  const dialog=useRef(null)
  const [slider,setSlider]=useState(images.length===2)
  const [feedback,setFeedback]=useState('')
  useEffect(()=>{dialog.current.showModal()},[])
  async function save({url}){
    try {

      const response=await fetch(url,{referrerPolicy:'no-referrer'})
      if(response && !response.ok)throw Error()
      const blob=await response.blob()
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download='Frame-image.'+(blob.type.split('/')[1]?.split('+')[0]||'png')
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }catch{setFeedback('Download unavailable. Open the original to save it from your browser.')}
  }
  return <dialog aria-label="Image viewer" ref={dialog} onClose={close} onClick={e=>{if(e.target===dialog.current)close()}}>
    <button className="close" aria-label="Close viewer" onClick={close}><Icon name="close"/></button>
    {images.length===2&&<div className="compareTools">
      <button aria-pressed={slider} onClick={()=>setSlider(true)}>Slider</button>
      <button aria-pressed={!slider} onClick={()=>setSlider(false)}>Side by side</button>
    </div>}
    {slider?<Comparison images={images}/>:<div className="gallery">{images.map((item,i)=><figure key={i}>
      <Art {...item}/>
      <figcaption>{images.length===2?(i?'After':'Before'):'Generated image'}
        <button onClick={()=>save(item,i)}><Icon name="save"/>Save</button>
        {item.turn.scene==null&&<a href={item.url} target="_blank" rel="noreferrer">Open original</a>}
      </figcaption></figure>)}</div>}
    {feedback&&<p role="status">{feedback}</p>}
  </dialog>
}

function Message({text}){
  const content=useRef(null)
  const [expanded,setExpanded]=useState(false)
  const [truncated,setTruncated]=useState(false)
  useEffect(()=>{
    if(expanded)return
    const node=content.current
    const measure=()=>setTruncated(node.scrollHeight>node.clientHeight+1)
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(node)
    return ()=>observer.disconnect()
  },[text,expanded])
  return <div className="bubble">
    <p ref={content} className={expanded?'':'collapsed'}>{text}</p>
    {(expanded||truncated)&&<button type="button" aria-expanded={expanded}
      onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':'Show more'}</button>}
  </div>
}

export default function Studio(){
  const [auth,setAuth]=useState(null)
  const [checking,setChecking]=useState(true)
  const [loginError,setLoginError]=useState('')
  useEffect(()=>{
    let active=true
    fetch('/api/session',{cache:'no-store'}).then(r=>r.json()).then(data=>{
      if(active&&data.user)startSession(data.user)
    }).catch(()=>{}).finally(()=>{if(active)setChecking(false)})
    return ()=>{active=false}
  },[])

  const [history,setHistory]=useState([])
  const [turns,setTurns]=useState([])
  const [prompt,setPrompt]=useState('')
  const [guide,setGuide]=useState(null)
  const [reference,setReference]=useState('')
  const [choices,setChoices]=useState({})
  const [ratio,setRatio]=useState('')
  const [branch,setBranch]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [photo,setPhoto]=useState(photos[0])
  const [directing,setDirecting]=useState(false)
  const [inside,setInside]=useState(false)
  const [access,setAccess]=useState(null)
  useEffect(()=>{
    if(!auth||(!inside&&!directing))return
    let current=true
    let retry
    let request=0
    const refresh=async()=>{
      clearTimeout(retry)
      const id=++request
      const status=await readStatus()
      if(!current||id!==request)return
      if(status?.expired){setAuth(null);setLoginError('Session expired. Sign in again.');return}
      setAccess(status||{failed:true})
      if(!status)retry=setTimeout(refresh,10000)
    }
    refresh()
    window.addEventListener('focus',refresh)
    return ()=>{current=false;clearTimeout(retry);window.removeEventListener('focus',refresh)}
  },[inside,directing,auth,busy])
  const blocked=(!access?.enabled || access.remaining===0)
  const availability=!access?'Checking live access…':access.failed?'Access check failed. Retrying…':!access.enabled?
    'Image generation is currently unavailable.':
    'Live request limit reached.'
  const [dark,setDark]=useState(true)
  const [file,setFile]=useState(null)
  const [preview,setPreview]=useState('')
  const picker=useRef(null)
  useEffect(()=>{
    const sync=()=>{
      const studio=location.hash==='#studio'
      const directing=location.hash==='#director'
      setDirecting(directing)
      setInside(studio||directing||location.hash==='#join')
      setMenu(false)
    }
    sync()
    window.addEventListener('hashchange',sync)
    try{setDark(localStorage.getItem('frame-theme')!=='light')}catch{}
    return ()=>window.removeEventListener('hashchange',sync)
  },[auth])
  useEffect(()=>{
    if(!file){setPreview('');return}
    const url=URL.createObjectURL(file)
    setPreview(url)
    return ()=>URL.revokeObjectURL(url)
  },[file])
  function enter(example,join=false){
    if(join&&!auth){location.hash='join';return}
    if(example){
      reset();setPrompt(example.prompt);setPhoto(example)
    }
    location.hash='studio'
    setInside(true)
    window.scrollTo(0,0)
  }
  function pick(image){
    if(!image || busy || pending || guide)return
    if(!['image/jpeg','image/png','image/webp'].includes(image.type)||!image.size||image.size>4194304){
      setError('Choose a JPEG, PNG or WebP photo up to 4 MB.');return
    }

    setError('');setReference('');setAttach(false);setFile(image)
    editor.current?.focus()
  }
  const theme=<button type="button" className="theme" aria-label={dark?'Use light theme':'Use dark theme'}
    onClick={()=>{
      setDark(!dark)
      try{localStorage.setItem('frame-theme',dark?'light':'dark')}catch{}
    }}><Icon name={dark?'sun':'moon'}/></button>
  const brand=<a href="#top" aria-label="Frame home" className="brandLink"><Brand/></a>

  const [menu,setMenu]=useState(false)
  const [viewer,setViewer]=useState(null)
  // Keep source photos in this tab only. Never serialize them into chat history.
  const originals=useRef(new WeakMap())
  function compare(turn,previous,item){
    const input=originals.current.get(turn)||turn.sourceImage
    const url=input instanceof File ? URL.createObjectURL(input) : input
    setViewer([url?{url,turn:{live:true,prompt:'Source photo'}}:{url:previous.images[0],turn:previous},item])
  }
  useEffect(()=>()=>{if(viewer?.[0].url.startsWith('blob:'))URL.revokeObjectURL(viewer[0].url)},[viewer])
  const [attach,setAttach]=useState(false)
  const [working,setWorking]=useState('')
  const editor=useRef(null)
  const bottom=useRef(null)
  const lock=useRef(false)
  const last=turns.at(-1)
  const pending=last?.pending
  const task=last?.conversation||file||reference?'edit':'create'
  const models=task==='edit'?editModels:createModels
  const model=choices[task]||models[0][0]
  useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth'})},[turns,busy,error,guide])
  const visual=file||reference||turns.findLast(t=>t.live&&t.images.length)?.images[0]
  function editBrief(){
    setPrompt(guide.brief)
    setGuide(null)
    requestAnimationFrame(()=>editor.current?.focus())
  }

  async function post(data,photoFile){
    const options={method:'POST'}
    if(photoFile){
      const form=new FormData()
      form.set('data',JSON.stringify(data))
      form.set('photo',photoFile,'reference')
      options.body=form
    }else{
      options.headers={'Content-Type':'application/json'}
      options.body=JSON.stringify(data)
    }
    const res=await fetch('/api/chat',options)
    if(res.status===413)throw Error('Photo too large. Choose an image up to 4 MB.')
    const json=await res.json().catch(()=>null)
    if(!json)throw Error('Server response interrupted. The request may still finish.')

    if(!res.ok) throw Error(json.error)
    return json
  }
  function reset(){
    setBranch('');setRatio('');setChoices({})
    setGuide(null)
    setFile(null); setMenu(false); setAttach(false); setTurns([]); setError(''); setReference(''); setPrompt('')
  }
  function fork(turn,url,previous,again){
    const input=again?(originals.current.get(turn)||turn.sourceImage||(turn.needsOriginal?null:previous?.images[0])):url
    if(again&&turn.needsOriginal&&!input){
      setError('The original reference is no longer in this tab. Start a new chat and attach it again.')
      return
    }
    if((prompt.trim()||file||reference)&&!confirm('Replace your unsent draft? Saved chats will stay unchanged.'))return
    reset()
    setBranch(again?'Regenerate':'Edit from here')
    if(input instanceof File)setFile(input)
    else if(input)setReference(input)
    if(again){
      setPrompt(turn.prompt)
      setRatio(turn.ratio||'')
      const kind=input?'edit':'create'
      if((input?editModels:createModels).some(([id])=>id===turn.model))setChoices({[kind]:turn.model})
    }
    requestAnimationFrame(()=>editor.current?.focus())
  }
  function startSession(name){
    const user=name
    setAuth({user})
    try {setHistory(JSON.parse(localStorage.getItem('frame:public:'+user)||'[]').filter(h=>h[0]?.live).map(chat=>chat.map(restoreTurn)))}
    catch {setHistory([])}
  }
  async function login(e){
    e.preventDefault()
    if(checking)return
    const form=new FormData(e.currentTarget)
    setChecking(true);setLoginError('')
    try{
      const res=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({user:form.get('user').trim(),password:form.get('password')})})
      if(res.status===401){setLoginError('Incorrect username or password.');return}
      if(!res.ok)throw Error()
      startSession((await res.json()).user)
      if(location.hash==='#join')location.hash='studio'
    }catch{setLoginError('Unable to sign in. Please try again.')}
    finally{setChecking(false)}
  }
  async function logout(){
    try{
      const res=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({logout:true})})
      if(!res.ok)throw Error()
      reset();setAuth(null);setHistory([]);setAccess(null);location.hash='top'
    }catch{setError('Could not sign out. Please try again.')}
  }

  async function send(e){
    e.preventDefault()
    if(lock.current || blocked || (!pending && !prompt.trim())) return
    const brief=pending?'Answers sent':prompt
    const form=new FormData(e.currentTarget)
    setPrompt('')
    if(!pending){
      const share=visual&&confirm(file?
        'Share a reduced copy with Groq for a photo-specific question? Cancel uses only your text.':
        'Share this image link with Groq for an image-specific question? Cancel uses only your text.')
      const editing=Boolean(visual||last?.conversation)
      lock.current=true;setBusy(true);setError('')
      setWorking({start:performance.now(),text:brief,thinking:true,label:share?'Looking at the image':'Reading your prompt'})
      try{
        const result=await inspectBrief(brief,editing,share?visual:undefined)
        setGuide({brief,...result})
      }catch{
        setGuide({brief,questions:fallbackQuestion(brief,editing),fallback:true})
      }finally{lock.current=false;setBusy(false)}
      return
    }
    const answers=pending?.approval ? e.nativeEvent.submitter?.value ?? "reject" :
      pending?.questions.map(q=>({question_id:q.id,selected_option_ids:form.getAll(q.id),
        ...(form.get('text-'+q.id)?.trim()?{text:form.get('text-'+q.id).trim()}:{})}))
    if(Array.isArray(answers) && answers.some(a=>!a.text&&!a.selected_option_ids.length)){
      setError('Answer each question before continuing.');return
    }
    return generate(brief,answers)
  }

  function currentGeneration(){
    return {file,reference,turns,last,pending,model,ratio}
  }

  function generateDirection(brief){
    if(lock.current||blocked)return
    if((prompt.trim()||guide||file||reference)&&!confirm('Replace your unsent Studio draft and generate this direction?'))return
    reset()
    location.hash='studio'
    setDirecting(false)
    setInside(true)
    return generate(brief,undefined,[],{turns:[],model:createModels[0][0],ratio:''})
  }

  async function generate(brief,answers,clarifications=[],fresh){
    const {file,reference,turns,last,pending,model,ratio}=fresh||currentGeneration()
    if(lock.current)return
    if(!fresh&&!confirm(file?'Upload this photo to fal and use credits to edit it? The uploaded reference may be accessible to anyone with its link.':'Send this turn to fal? Live requests may consume credits.')){
      if(!guide&&!pending)setPrompt(brief)
      return
    }
    setGuide(null)
    const start=performance.now()
    const label=pending?'Continuing request':
      (last?.conversation||reference||file)?'Editing image':'Generating image'
    setWorking({start,label,text:brief})
    lock.current=true;setBusy(true);setError('')
    try{
      let response=await post({prompt:brief,clarifications,reference,live:true,track:true,conversation:last?.conversation,pending,answers,
            ...(!pending?{model,ratio:ratio||undefined}:{})},file)
      let failures=0
      while(response.ticket){
        setWorking({start,label,text:brief,percent:response.percent,queued:response.queued})
        if(performance.now()-start>120000)throw Error('Generation timed out. The request may still finish.')
        await new Promise(resolve=>setTimeout(resolve,2000))
        try{
          response=await post({recover:true,ticket:response.ticket})
          failures=0
        }catch(err){
          if(++failures>=3)
            throw Error('Lost connection while waiting for the image. The request may still finish.')
        }
      }
      const images=response.images
      if(images.length){
        setWorking({start,label:'Loading image',text:brief,percent:99})
        const img=new Image()
        img.referrerPolicy='no-referrer'
        img.src=images[0]
        const decoded=await Promise.race([img.decode().then(()=>true,()=>false),new Promise(resolve=>setTimeout(resolve,4500))])
        if(decoded){
          setWorking({start,label:'Image ready',text:brief,percent:100})
          await new Promise(resolve=>setTimeout(resolve,350))
        }
      }
      const elapsed=performance.now()-start
      const id=last?.id || crypto.randomUUID()
      const next=[...turns,{...response,id,live:true,images,elapsed,prompt:pending?.approval?answers:brief}]
      const original=file||reference||(pending&&originals.current.get(last))
      if(reference&&history.some(chat=>chat.some(t=>t.live&&t.images.includes(reference))))next.at(-1).sourceImage=reference
      Object.assign(next.at(-1),{model:pending?last.model:model,ratio:pending?last.ratio:ratio,needsOriginal:!!original})
      setBranch('')
      if(original)originals.current.set(next.at(-1),original)
      setFile(null);setAttach(false);setTurns(next);setPrompt('');setReference('')
      const updated=[next,...history.filter(h=>h[0].id!==id)].slice(0,12)
      setHistory(updated)
      try {localStorage.setItem('frame:public:'+auth.user,JSON.stringify(updated))}
      catch {setError('Storage full. This chat is available until you close the page.')}
    } catch(err){
      if(!pending)setPrompt(brief)
      setError(err instanceof TypeError?'Connection interrupted. The request may still finish.':err.message)}
    finally{lock.current=false;setBusy(false)}
  }

  function choose(i){
    setPhoto(photos[i]);setPrompt(photos[i].prompt);editor.current?.focus()
  }

  const skin=dark?'dark':'light'
  if(directing&&auth)return <Director onGenerate={generateDirection} unavailable={blocked?availability:busy?'Studio is busy.':''} skin={skin} brand={brand} theme={theme} Icon={Icon} user={auth.user}/>
  if(!inside)return <div data-theme={skin}><Home brand={brand} theme={theme} open={enter} Icon={Icon} account={auth}/></div>
  if(!auth)return <main data-theme={skin} className="gate">
    <section className="login">
      <div className="row">{brand}{theme}</div>
      <form onSubmit={login}>
        <h1>Sign in</h1>
        <p>Use your reviewer credentials to open Studio and Director.</p>
        <label htmlFor="login">Username</label>
        <input id="login" name="user" autoComplete="username" required maxLength={60}/>
        <label htmlFor="password">Password</label>
        <input id="password" type="password" name="password" autoComplete="current-password" required maxLength={128}/>
        {loginError&&<p role="alert">{loginError}</p>}
        <button className="accent enter" disabled={checking}>Sign in<Icon name="next"/></button>
        <small>Chats are saved in this browser. Anyone using it can reopen them.</small>
      </form>

    </section>
    <section className="showcase" aria-label="Reference photograph">
      <img src={source(photo.id)} alt={photo.prompt}/>
    </section>
  </main>
  return <main data-theme={skin} className="studio" onKeyDown={e=>{if(e.key==='Escape')setMenu(false)}}>
    {menu&&<button aria-label="Dismiss sidebar" className="shade" onClick={()=>setMenu(false)}/>}
    <aside className={menu?'visible':''}>
      <div className="row">{brand}<button className="mobile" aria-label="Close sidebar" onClick={()=>setMenu(false)}><Icon name="close"/></button></div>
      <a className="otherSpace" href="#director"><span aria-hidden="true">✳</span>Director</a>
      <button className="new" disabled={busy} onClick={reset}><Icon name="plus"/>New chat</button>
      <h3>Recent chats</h3>
      <nav aria-label="Recent chats">{history.length===0&&<p>Chats you start on this device will appear here.</p>}
      {history.map(h=><button key={h[0].id} disabled={busy} className={last?.id===h[0].id?'current':''}
        title={h[0].prompt} onClick={()=>{reset();setTurns(h);setPhoto(photos.find(p=>source(p.id)===h[0].images[0])??photos[0])}}>
        <Icon name="chat"/><span>{h[0].prompt}</span>{h[0].live&&<i/>}</button>)}</nav>
      <div className="profile"><b>{auth.user[0].toUpperCase()}</b><span>{auth.user}</span>
        <button aria-label="Sign out" title="Sign out" disabled={busy}
          onClick={logout}><Icon name="exit"/></button></div>
    </aside>
    <section className="workspace">
      <header><button className="mobile" aria-label="Open sidebar" onClick={()=>setMenu(true)}><Icon name="menu"/></button>
        <strong>Image studio</strong>
        {theme}

        <button className="mobile" disabled={busy} aria-label="New chat" onClick={reset}><Icon name="plus"/></button>
      </header>
      <div className={last||busy||guide?'session':'welcome'}>
        {!last&&!busy&&!guide?<h1>What will you create?</h1>:
        <section className="thread" aria-label="Conversation">
          {turns.map((turn,i)=>{
            const previous=turns.slice(0,i).findLast(t=>t.images.length)
            return <article key={i}>
              <Message text={turn.prompt}/>
              <div className="byline"><Brand/>
                {turn.elapsed!=null&&<time title="Elapsed time">{duration(turn.elapsed)}</time>}</div>
              <p>{turn.text}</p>
              {turn.images.map((url,j)=>{
                const item={turn,url}
                return <div key={j} className="result">
                  <button className="art" aria-label="Enlarge image" onClick={()=>setViewer([item])}>
                    <Art {...item}/><span><Icon name="expand"/></span>
                  </button>
                  <div className="actions">
                    {turn.live&&!pending&&!guide&&<>
                      <button disabled={busy} onClick={()=>fork(turn,url,previous,false)}>Edit from here</button>
                      {turn.prompt!=='Answers sent'&&<button disabled={busy} onClick={()=>fork(turn,url,previous,true)}>Regenerate</button>}
                    </>}
                    <button onClick={()=>setViewer([item])}><Icon name="expand"/>View &amp; save</button>
                    {(originals.current.has(turn)||turn.sourceImage||previous)&&turn.live&&<button onClick={()=>compare(turn,previous,item)}>
                      <Icon name="compare"/>Compare</button>}
                    {!pending&&<button disabled={busy} onClick={()=>{setPrompt(turn.prompt);editor.current?.focus()}}>
                      <Icon name="copy"/>Reuse prompt</button>}
                  </div>
                </div>
              })}
              {turn.warning&&<p role="alert">{turn.warning}</p>}
            </article>
          })}
          {busy&&working&&<><div className="sending"><Message text={working.text}/></div><Progress {...working}/></>}
          {guide&&<article><Message text={guide.brief}/><Guide questions={guide.questions} fallback={guide.fallback}
            finish={choices=>generate(guide.brief,undefined,choices)} cancel={editBrief}/></article>}
          <div ref={bottom}/>
        </section>}
        <footer hidden={!!guide}>
          {error&&<p role="alert">{error}</p>}
          <form className="composer" onSubmit={send} key={pending?.id || 'brief'}
            onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();pick(e.dataTransfer.files[0])}}>
      {pending ? pending.approval ? <><p>Allow the agent to continue?</p>
        <button disabled={busy} value="reject">Reject</button><button disabled={busy} value="approve">Approve</button></> :
        <>{pending.questions.map(q=><fieldset key={q.id}><legend>{q.text || q.question}</legend>
          {q.options?.map(o=><label key={o.id}><input type={q.multiple?'checkbox':'radio'} name={q.id} value={o.id}/>{o.label || o.text}</label>)}
          {q.allow_text && <input name={'text-'+q.id} placeholder="Your answer"/>}</fieldset>)}
          <button className="accent" disabled={busy}>Continue</button></> :

        <><input type="file" hidden aria-label="Local photo" ref={picker} accept="image/jpeg,image/png,image/webp"
            onChange={e=>{pick(e.target.files[0]);e.target.value=''}}/>
          {branch&&<div className="uploadPreview">
            {reference&&<img src={reference} alt="Branch source" referrerPolicy="no-referrer"/>}
            <div><strong>{branch}</strong><small>New chat · Original saved</small></div>
            <button type="button" disabled={busy} onClick={reset}>Clear</button></div>}
          {file&&<div className="uploadPreview">
            {preview&&<img src={preview} alt="Selected photo"/>}<div><strong>{file.name}</strong><small>On this device until you confirm</small></div>
            <button type="button" aria-label="Remove photo" disabled={busy} onClick={()=>setFile(null)}><Icon name="close"/></button></div>}
          <PromptEditor key={last?.id||'new'} value={prompt} change={setPrompt} busy={busy||!!guide} pick={pick} editor={editor}
            editing={Boolean(last?.conversation||file||attach)}>
            <select disabled={busy} aria-label="Preferred model" value={model}
              onChange={e=>setChoices({...choices,[task]:e.target.value})}>
              {models.map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select>
            <select disabled={busy} aria-label="Aspect ratio" value={ratio} onChange={e=>setRatio(e.target.value)}>
              <option value="">Auto ratio</option>
              {ratios.map(r=><option key={r}>{r}</option>)}
            </select>
          </PromptEditor>
          {attach&&<input type="url" aria-label="Reference image URL" placeholder="Paste an HTTPS image URL" value={reference}
            disabled={busy} onChange={e=>setReference(e.target.value)}/>}
          <div className="row">
            <button type="button" className="reference" disabled={busy} onClick={()=>picker.current?.click()} title="JPEG, PNG or WebP up to 4 MB">
              <Icon name="image"/>{file?'Replace photo':'Add photo'}</button>
            {!file&&<button type="button" className="reference" disabled={busy} onClick={()=>{setAttach(!attach);setReference('')}}>
              <Icon name={attach?'close':'link'}/>{attach?'Remove':'URL'}</button>}
            <button className="accent" disabled={busy||blocked||!prompt.trim()}>{last||reference||file?'Edit':'Generate'}<Icon name="up"/></button>
          </div></>}
          </form>
          {blocked&&<small className="notice">{availability}</small>}
        </footer>
        {!last&&!busy&&!guide&&<section className="ideas"><h3>Try a prompt</h3>
          <div>{photos.slice(0,3).map(({id,title,prompt},i)=><button key={title} title={prompt} onClick={()=>choose(i)}>
            <img src={source(id)} alt=""/><span>{title}<Icon name="arrow"/></span></button>)}</div></section>}
      </div>
    </section>
    {viewer&&<Viewer images={viewer} close={()=>setViewer(null)}/>}
  </main>
}
