import {useEffect,useRef,useState} from 'react'

export const photos = [
  {id:3011849, title:'Alpine retreat', author:'Marius Schmidt', category:'Landscape',
    prompt:'A small cabin on a turquoise lake beneath a snowy mountain. Soft overcast light, muted earth tones, wide view.'},
  {id:10363634, title:'Afternoon light', author:'Khohelen', category:'Still life',
    prompt:'A single orange on rumpled white fabric. Use natural side light, deep shadows and a close crop.'},
  {id:3209045, title:'A quiet room', author:'Jason Boyd', category:'Interior',
    prompt:'A sunlit living room looking out onto lush greenery. Wide-angle architectural photograph in soft daylight.'},
  {id:19570672, title:'Studio portrait', author:'Marcelo Verfe', category:'Portrait',
    prompt:'A man with a beard in a tailored grey suit. A textured studio backdrop, soft light and a natural expression.'}
]

export function source(id){
  return 'https://images.pexels.com/photos/'+id+'/pexels-photo-'+id+'.jpeg?auto=compress&cs=tinysrgb&w=1440'
}

function Credit({photo}){
  return <a className="attribution" href={'https://www.pexels.com/photo/'+photo.id+'/'} target="_blank" rel="noreferrer">
    {photo.author} / Pexels</a>
}

export default function Home({open,brand,theme,Icon,account}){
  const [slide,setSlide]=useState(0)
  const current=photos[slide]
  const page=useRef(null)
  useEffect(()=>{
    if(!window.IntersectionObserver||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue
        entry.target.classList.add('arrived')
        observer.unobserve(entry.target)
      }
    },{rootMargin:'0px 0px -5% 0px'})
    const elements=page.current.querySelectorAll('.process h2,.process article,.exampleTitle,.examples article,.end')
    elements.forEach(element=>observer.observe(element))
    return ()=>observer.disconnect()
  },[])
  return <main ref={page} className="home" id="top">
    <header className="mast">
      {brand}
      <div className="links"><a href="#process">How it works</a><a href="#examples">Examples</a></div>
      <div className="entry">{theme}<button onClick={()=>open(null,true)}>{account?'Studio':'Sign in'}<Icon name="arrow"/></button></div>
    </header>
    <section className="lead">
      <div className="intro">
        <small>AI image studio</small>
        <h1>Create images.<br/>Edit with words.</h1>
        <p>Describe a scene or upload a photo. Ask Frame to change the light, the colors or the setting, one message at a time.</p>
        <div className="start"><button className="primary" onClick={()=>open()}>Open studio <Icon name="next"/></button>
          <a className="meetDirector" href="#director"><span aria-hidden="true">✳</span>Meet Director</a>
          <a href="#examples">View examples</a></div>
      </div>
      <figure className="feature">
        <img src={source(current.id)} fetchPriority="high" alt={current.prompt}/>
        <figcaption aria-live="polite"><span className="counter">0{slide+1} / 04</span>
          <span>{current.title}</span>
          <button aria-label="Previous photo" onClick={()=>setSlide((slide+3)%4)}><Icon name="prev"/></button>
          <button aria-label="Next photo" onClick={()=>setSlide((slide+1)%4)}><Icon name="next"/></button>
        </figcaption>
      </figure>
    </section>
    <section className="process" id="process">
      <h2>How it works</h2>
      <div>
        {[
          ['Generate an image','Describe the subject, setting and light. Confirm to generate your first image.'],
          ['Edit your own photo','Choose a JPEG, PNG or WebP from your device, up to 4 MB. Ask for a change like “Make the walls sage green.”'],
          ['Refine and compare','Keep editing in the same chat. Compare the latest version with the previous one and save the image you prefer.']
        ].map(([title,body],i)=><article key={title}><small>0{i+1}</small><div><h3>{title}</h3><p>{body}</p></div></article>)}
      </div>
    </section>
    <section id="examples" className="examples">
      <div className="exampleTitle"><h2>Prompt examples</h2>
        <p>These reference photos show the look each prompt describes. Your generated image will vary.</p></div>
      {photos.map((photo,i)=><article key={photo.id}>
        <figure><img loading="lazy" src={source(photo.id)} alt={photo.prompt}/><Credit photo={photo}/></figure>
        <div><small>0{i+1} &nbsp; / &nbsp; {photo.category}</small>
          <p>“{photo.prompt}”</p>
          <button onClick={()=>open(photo)}>Use this prompt <Icon name="arrow"/></button>
        </div>
      </article>)}
    </section>
    <div className="end">{brand}<a href="#top">Back to top <Icon name="up"/></a></div>
  </main>
}

