'use client'
import {useState,useEffect,useRef} from 'react'
import Landscape from './Landscape'
import Home,{photos,source} from './Home'

import Progress,{duration} from './Progress'
import PromptEditor from './PromptEditor'
import Guide,{inspectBrief} from './Guide'
import {createModels,editModels,ratios} from '../lib/controls'
import Comparison from './Comparison'
import './interaction.css'

async function readStatus(){
  try{
    const res=await fetch('/api/chat',{cache:'no-store'})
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
  if(turn.scene!=null && !turn.live) return <Landscape index={turn.scene}/>
  return failed?<span>Image unavailable. The link may have expired.</span>:
    <img src={url} alt={turn.prompt} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
}

function Viewer({images,close}){
  const dialog=useRef(null)
  const [slider,setSlider]=useState(images.length===2)
  const [feedback,setFeedback]=useState('')
  useEffect(()=>{dialog.current.showModal()},[])
  async function save({turn,url},i){
    try {
      const art=dialog.current.querySelectorAll('figure')[i].querySelector('.landscape')
      const response=art?null:await fetch(url,{referrerPolicy:'no-referrer'})
      if(response && !response.ok)throw Error()
      const blob=art?new Blob([new XMLSerializer().serializeToString(art)],{type:'image/svg+xml'}):await response.blob()
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download='Frame-'+(turn.live?'image':'sample')+'.'+(blob.type.split('/')[1]?.split('+')[0]||'png')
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
      <figcaption>{images.length===2?(i?'After':'Before'):item.turn.live?'Generated image':'Sample image'}
        <button onClick={()=>save(item,i)}><Icon name="save"/>Save</button>
        {item.turn.scene==null&&<a href={item.url} target="_blank" rel="noreferrer">Open original</a>}
      </figcaption></figure>)}</div>}
    {feedback&&<p role="status">{feedback}</p>}
  </dialog>
}

export default function Studio(){
  const [auth,setAuth]=useState(null)
  const [live,setLive]=useState(false)
  const [history,setHistory]=useState([])
  const [turns,setTurns]=useState([])
  const [prompt,setPrompt]=useState('')
  const [guide,setGuide]=useState(null)
  const [ask,setAsk]=useState(true)
  const [reviewed,setReviewed]=useState(null)
  const [reference,setReference]=useState('')
  const [choices,setChoices]=useState({})
  const [ratio,setRatio]=useState('')
  const [branch,setBranch]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [photo,setPhoto]=useState(photos[0])
  const [inside,setInside]=useState(false)
  const [access,setAccess]=useState(null)
  useEffect(()=>{
    if(!inside)return
    let current=true
    const refresh=()=>readStatus().then(status=>{if(current)setAccess(status)})
    refresh()
    window.addEventListener('focus',refresh)
    return ()=>{current=false;window.removeEventListener('focus',refresh)}
  },[inside,auth,live,busy])
  const blocked=live && (!access?.enabled || access.remaining===0)
  const availability=!access?'Checking live access…':!access.enabled?
    'Live is off. Check server credentials and ENABLE_LIVE.':
    access.remaining===0?'Live limit reached. Check fal usage before increasing the allowance.':
    access.remaining===null?'Live ready':
    'Live ready · '+access.remaining+' request'+(access.remaining===1?'':'s')+' left'
  const [dark,setDark]=useState(true)
  const [file,setFile]=useState(null)
  const [preview,setPreview]=useState('')
  const picker=useRef(null)
  useEffect(()=>{
    const sync=()=>{setInside(location.hash==='#studio');setMenu(false)}
    sync()
    window.addEventListener('hashchange',sync)
    try{setDark(localStorage.getItem('frame-theme')!=='light')}catch{}
    return ()=>window.removeEventListener('hashchange',sync)
  },[])
  useEffect(()=>{
    if(!file){setPreview('');return}
    const url=URL.createObjectURL(file)
    setPreview(url)
    return ()=>URL.revokeObjectURL(url)
  },[file])
  function enter(example){
    if(example){
      reset();setPrompt(example.prompt);setPhoto(example);setLive(false)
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
    if(last&&!live)setTurns([])
    setError('');setReference('');setAttach(false);setLive(true);setFile(image)
    editor.current?.focus()
  }
  const theme=<button type="button" className="theme" aria-label={dark?'Use light theme':'Use dark theme'}
    onClick={()=>{
      setDark(!dark)
      try{localStorage.setItem('frame-theme',dark?'light':'dark')}catch{}
    }}><Icon name={dark?'sun':'moon'}/></button>
  const brand=<a href="#top" aria-label="Frame home" className="brandLink"><Brand/></a>
  const [show,setShow]=useState(false)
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
  const ready=reviewed?.prompt===prompt && reviewed.visual===visual && reviewed.turn===last
  function review(text){
    setReviewed({prompt:text,visual,turn:last})
    setPrompt(text);setGuide(null)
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
    if(!json)throw Error('Server response interrupted. Check Recover result before resending.')
    if(res.status===401 && !data.login){
      setAuth(null);setHistory([]);setTurns([]);setFile(null);setReference('')
      throw Error('Please sign in again with your reviewer password.')
    }
    if(!res.ok) throw Error(json.error)
    return json
  }
  function reset(){
    setBranch('');setRatio('');setChoices({})
    setGuide(null);setReviewed(null)
    setFile(null); setMenu(false); setAttach(false); setTurns([]); setError(''); setReference(''); setPrompt('')
  }
  function fork(turn,url,previous,again){
    const input=again?(originals.current.get(turn)||turn.sourceImage||(turn.needsOriginal?null:previous?.images[0])):url
    if(again&&turn.needsOriginal&&!input){
      setError('The original reference is no longer in this tab. Start a new chat and attach it again.')
      return
    }
    if((prompt.trim()||file||reference)&&!confirm('Replace your unsent draft? Saved chats will stay unchanged.'))return
    reset();setLive(true)
    setBranch(again?'Regenerate':'Edit from here')
    if(input instanceof File)setFile(input)
    else if(input)setReference(input)
    if(again){
      setPrompt(turn.prompt)
      setRatio(turn.ratio||'')
      const kind=input?'edit':'create'
      if((input?editModels:createModels).some(([id])=>id===turn.model))setChoices({[kind]:turn.model})
      setReviewed({prompt:turn.prompt,visual:input,turn:undefined})
    }
    requestAnimationFrame(()=>editor.current?.focus())
  }
  async function login(e){
    e.preventDefault()
    if(busy)return
    setBusy(true)
    const values=Object.fromEntries(new FormData(e.currentTarget))
    try{
      await post({...values,login:true})
      setAuth(values);setError("");setShow(false)
      try {setHistory(JSON.parse(localStorage.getItem('frame:'+values.user)||'[]'))} catch {}
    } catch(err){setError(err.message)} finally{setBusy(false)}
  }
  async function send(e){
    e.preventDefault()
    const recover=e.nativeEvent.submitter?.value==='recover'
    if(lock.current || (!recover && (blocked || (!pending && !prompt.trim())))) return
    const key='frame:lookup:'+auth.user
    let saved
    try {saved=JSON.parse(sessionStorage.getItem(key))} catch {}
    const brief=pending?'Answers sent':recover&&!prompt.trim()?saved?.prompt:prompt
    const ticket=saved?.prompt===brief && saved?.chat===last?.id ? saved?.ticket : undefined
    if(recover&&!ticket&&(!brief?.trim()||pending)){
      setError('Paste the exact prompt you sent, then click Recover result. This uses no generation credits.')
      editor.current?.focus()
      return
    }
    const form=new FormData(e.currentTarget)
    if(live && !recover && !pending && ask && !ready){
      const inspect=!visual||confirm(file?
        'Share a reduced copy of this photo with Groq for image-specific questions? Cancel skips the questions.':
        'Share this image link and prompt with Groq for image-specific questions? Cancel skips the questions.')
      if(inspect){
        lock.current=true;setBusy(true);setError('')
        setWorking({start:performance.now(),text:prompt,thinking:true,label:visual?'Looking at the image':'Reading your prompt'})
        try{
          const questions=await inspectBrief(auth,prompt,Boolean(visual||last?.conversation),visual)
          if(questions.length){setGuide(questions);return}
          setReviewed({prompt,visual,turn:last})
        }catch{
          setError('Questions unavailable. Your prompt is unchanged. Send again to continue without questions.')
          setReviewed({prompt,visual,turn:last})
          return
        }finally{lock.current=false;setBusy(false)}
      }
    }
    const answers=pending?.approval ? e.nativeEvent.submitter?.value ?? "reject" :
      pending?.questions.map(q=>({question_id:q.id,selected_option_ids:form.getAll(q.id),
        ...(form.get('text-'+q.id)?.trim()?{text:form.get('text-'+q.id).trim()}:{})}))
    if(!recover && Array.isArray(answers) && answers.some(a=>!a.text&&!a.selected_option_ids.length)){
      setError('Answer each question before continuing.');return
    }
    if(live && !recover && !confirm(file?'Upload this photo to fal and use credits to edit it? The uploaded reference may be accessible to anyone with its link.':'Send this turn to fal? Live requests may consume credits.')) return
    const start=performance.now()
    const label=recover?'Checking fal history':!live?'Loading preview':pending?'Continuing request':
      (last?.conversation||reference||file)?'Editing image':'Generating image'
    setWorking({start,label,text:brief})
    lock.current=true;setBusy(true);setError('')
    try{
      const remember=ticket=>{
        try{sessionStorage.setItem(key,JSON.stringify({prompt:brief,chat:last?.id,ticket}))}catch{}
      }
      if(live&&!recover)remember()
      let response=recover
        ? await post({...auth,recover:true,prompt:brief,ticket,conversation:last?.conversation})
        : await post({...auth,prompt,reference,live,track:live,conversation:last?.conversation,pending,answers,
            ...(!pending&&live?{model,ratio:ratio||undefined}:{})},file)
      let failures=0
      while(response.ticket){
        setWorking({start,label,text:brief,percent:response.percent,queued:response.queued})
        remember(response.ticket)
        if(performance.now()-start>120000)throw Error('Still waiting for fal. Use Recover result to check again.')
        await new Promise(resolve=>setTimeout(resolve,2000))
        try{
          response=await post({...auth,recover:true,ticket:response.ticket})
          failures=0
        }catch(err){
          if(++failures>=3 || err.message.startsWith('Please sign in'))
            throw Error('Observation interrupted. Use Recover result to check again without generating twice.')
        }
      }
      const images=live?response.images:[source(photo.id)]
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
      const next=[...turns,{...response,id,live,images,elapsed,prompt:pending&&!recover&&pending.approval?answers:brief}]
      const original=file||reference||(pending&&originals.current.get(last))
      if(reference&&history.some(chat=>chat.some(t=>t.live&&t.images.includes(reference))))next.at(-1).sourceImage=reference
      if(live&&!recover)Object.assign(next.at(-1),{model:pending?last.model:model,ratio:pending?last.ratio:ratio,needsOriginal:!!original})
      setBranch('')
      if(original)originals.current.set(next.at(-1),original)
      setFile(null);setAttach(false);setTurns(next);setPrompt('');setReference('')
      const updated=[next,...history.filter(h=>h[0].id!==id)].slice(0,12)
      setHistory(updated)
      try {localStorage.setItem('frame:'+auth.user,JSON.stringify(updated))}
      catch {setError('Storage full. This chat is available until you close the page.')}
      if(live)try{sessionStorage.removeItem(key)}catch{}
    } catch(err){setError(err instanceof TypeError?'Connection interrupted. Use Recover result before resending.':err.message)}
    finally{lock.current=false;setBusy(false)}
  }

  function choose(i){
    setPhoto(photos[i]);setPrompt(photos[i].prompt);editor.current?.focus()
  }
  function mode(next){
    if(next===live)return
    setGuide(null);setReviewed(null)
    if(turns.length) reset()
    if(!next){setFile(null);setReference('');setAttach(false)}
    setLive(next)
  }
  const skin=dark?'dark':'light'
  if(!inside)return <div data-theme={skin}><Home brand={brand} theme={theme} open={enter} Icon={Icon} account={auth}/></div>
  if(!auth)return <main data-theme={skin} className="gate">
    <section className="login">
      <div className="row">{brand}{theme}</div>
      <form onSubmit={login}>
        <h1>Sign in</h1>
        <p>Open your Frame studio.</p>
        <label htmlFor="login">Login ID</label>
        <input id="login" name="user" autoComplete="username" defaultValue="reviewer" required/>
        <label htmlFor="password">Password</label>
        <div className="secret"><input id="password" name="password" type={show?'text':'password'}
          autoComplete="current-password" required={access?.requiresPassword} placeholder="Enter your password"/>
          <button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>
            <Icon name={show?'hide':'eye'}/></button></div>
        <button className="accent enter" disabled={busy}>{busy?'Opening…':'Open studio'}<Icon name="next"/></button>
        {error&&<p role="alert">{error}</p>}
        <small>{access?.requiresPassword?'Use your reviewer password.':'Leave blank if no local password is set.'}</small>
      </form>
      <div className="credit">{access?.enabled?availability:'Preview is free of charge'}</div>
    </section>
    <section className="showcase" aria-label="Reference photograph">
      <img src={source(photo.id)} alt={photo.prompt}/>
    </section>
  </main>
  return <main data-theme={skin} className="studio" onKeyDown={e=>{if(e.key==='Escape')setMenu(false)}}>
    {menu&&<button aria-label="Dismiss sidebar" className="shade" onClick={()=>setMenu(false)}/>}
    <aside className={menu?'visible':''}>
      <div className="row">{brand}<button className="mobile" aria-label="Close sidebar" onClick={()=>setMenu(false)}><Icon name="close"/></button></div>
      <button className="new" disabled={busy} onClick={reset}><Icon name="plus"/>New chat</button>
      <h3>Recent chats</h3>
      <nav aria-label="Recent chats">{history.length===0&&<p>Chats you start on this device will appear here.</p>}
      {history.map(h=><button key={h[0].id} disabled={busy} className={last?.id===h[0].id?'current':''}
        title={h[0].prompt} onClick={()=>{reset();setTurns(h);setLive(h[0].live);setPhoto(photos.find(p=>source(p.id)===h[0].images[0])??photos[0])}}>
        <Icon name="chat"/><span>{h[0].prompt}</span>{h[0].live&&<i/>}</button>)}</nav>
      <div className="profile"><b>{auth.user[0].toUpperCase()}</b><span>{auth.user}</span>
        <button aria-label="Sign out" title="Sign out" disabled={busy}
          onClick={()=>{reset();setAuth(null);setHistory([]);setLive(false);setPhoto(photos[0]);location.hash="top"}}><Icon name="exit"/></button></div>
    </aside>
    <section className="workspace">
      <header><button className="mobile" aria-label="Open sidebar" onClick={()=>setMenu(true)}><Icon name="menu"/></button>
        <strong>{last?turns[0].prompt:'Image studio'}</strong>
        {theme}
        <div className="switch" role="group" aria-label="Generation mode">
          <button disabled={busy} aria-pressed={!live} onClick={()=>mode(false)}>Preview</button>
          <button disabled={busy} aria-pressed={live} onClick={()=>mode(true)}>Live</button>
        </div>
        <button className="mobile" disabled={busy} aria-label="New chat" onClick={reset}><Icon name="plus"/></button>
      </header>
      <div className={last||busy||guide?'session':'welcome'}>
        {!last&&!busy&&!guide?<h1>What will you create?</h1>:
        <section className="thread" aria-label="Conversation">
          {turns.map((turn,i)=>{
            const previous=turns.slice(0,i).findLast(t=>t.images.length)
            return <article key={i}>
              <p className="bubble">{turn.prompt}</p>
              <div className="byline"><Brand/>{!turn.live&&<small>Sample</small>}
                {turn.elapsed!=null&&<time title="Elapsed time">{duration(turn.elapsed)}</time>}</div>
              <p>{turn.live?turn.text:'Preview shows a reference image. Switch to Live to generate or edit.'}</p>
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
          {busy&&working&&<><p className="bubble">{working.text}</p><Progress {...working}/></>}
          {guide&&<Guide questions={guide} prompt={prompt} finish={review} cancel={()=>setGuide(null)}/>}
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
          {live&&branch&&<div className="uploadPreview">
            {reference&&<img src={reference} alt="Branch source" referrerPolicy="no-referrer"/>}
            <div><strong>{branch}</strong><small>New chat · Original saved</small></div>
            <button type="button" disabled={busy} onClick={reset}>Clear</button></div>}
          {file&&<div className="uploadPreview">
            {preview&&<img src={preview} alt="Selected photo"/>}<div><strong>{file.name}</strong><small>On this device until you confirm</small></div>
            <button type="button" aria-label="Remove photo" disabled={busy} onClick={()=>setFile(null)}><Icon name="close"/></button></div>}
          <PromptEditor key={last?.id||'new'} auth={auth} value={prompt} change={setPrompt} busy={busy||!!guide} pick={pick} editor={editor}
            onToggle={setAsk}
            editing={Boolean(live&&(last?.conversation||file||attach))}/>
          {live&&attach&&<input type="url" aria-label="Reference image URL" placeholder="Paste an HTTPS image URL" value={reference}
            disabled={busy} onChange={e=>setReference(e.target.value)}/>}
          {live&&<div className="controls">
            <select disabled={busy} aria-label="Preferred model" value={model}
              onChange={e=>setChoices({...choices,[task]:e.target.value})}>
              {models.map(([id,label])=><option key={id} value={id}>{label}</option>)}
            </select>
            <select disabled={busy} aria-label="Aspect ratio" value={ratio} onChange={e=>setRatio(e.target.value)}>
              <option value="">Auto ratio</option>
              {ratios.map(r=><option key={r}>{r}</option>)}
            </select>
          </div>}
          {live&&<label className="guidance"><input type="checkbox" checked={ask} disabled={busy}
            onChange={e=>{setAsk(e.target.checked);setReviewed(null)}}/>
            {ask&&ready?'Prompt reviewed':'Ask follow-up questions with Groq if needed'}</label>}
          <div className="row">
            <button type="button" className="reference" disabled={busy} onClick={()=>picker.current?.click()} title="JPEG, PNG or WebP up to 4 MB">
              <Icon name="image"/>{file?'Replace photo':'Add photo'}</button>
            {live&&!file&&<button type="button" className="reference" disabled={busy} onClick={()=>{setAttach(!attach);setReference('')}}>
              <Icon name={attach?'close':'link'}/>{attach?'Remove':'URL'}</button>}
            <button className="accent" disabled={busy||blocked||!prompt.trim()}>{live?(last||reference||file?'Edit':'Generate'):'Preview'}<Icon name="up"/></button>
          </div></>}
          {live&&access?.enabled&&<button type="submit" value="recover" className="reference"
            formNoValidate disabled={busy}>Recover result · No credits used</button>}
          </form>
          <small className="notice">{live?availability+(blocked?'':' · You’ll confirm before using credits.'):'Preview is free. Select Live to generate or edit an image.'}</small>
        </footer>
        {!last&&!busy&&!guide&&<section className="ideas"><h3>Try a prompt</h3>
          <div>{photos.slice(0,3).map(({id,title,prompt},i)=><button key={title} title={prompt} onClick={()=>choose(i)}>
            <img src={source(id)} alt=""/><span>{title}<Icon name="arrow"/></span></button>)}</div></section>}
      </div>
    </section>
    {viewer&&<Viewer images={viewer} close={()=>setViewer(null)}/>}
  </main>
}
