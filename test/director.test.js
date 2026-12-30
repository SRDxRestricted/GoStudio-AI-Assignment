import test from 'node:test'
import assert from 'node:assert/strict'
import {createDirector} from '../lib/director.js'
const env={GROQ_KEY_DIRECTOR:'director-only',GROQ_KEY:'other',FAL_KEY:'unrelated'}
const prompt={role:'user',content:'Build a brand for my bakery'}
const req=(messages=[prompt])=>new Request('http://localhost/api/director',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({messages})})

test('Director sends only its key, system instructions and recent text to Groq',async()=>{
  let captured
  const director=createDirector(async(url,options)=>{
    captured={url,options}
    return Response.json({choices:[{message:{content:JSON.stringify({kind:'chat',text:'Try warm ochre #C78022.'})}}]})
  })
  const history=[prompt,{role:'assistant',content:'Which audience?'},{role:'user',content:'Students',image:'private'}]
  const result=await director(req(history),env)
  assert.equal((await result.json()).text,'Try warm ochre #C78022.')
  assert.equal(captured.url,'https://api.groq.com/openai/v1/chat/completions')
  assert.equal(captured.options.headers.Authorization,'Bearer director-only')
  assert.doesNotMatch(captured.options.body,/private|director-only|unrelated/)
  const {messages}=JSON.parse(captured.options.body)
  assert.equal(messages[0].role,'system')
  assert.match(messages[0].content,/visual strategy/)
  assert.equal(messages[3].content,'Students')
})

test('Director cannot fall back to other credentials or accept a system role',async()=>{
  let calls=0
  const director=createDirector(()=>calls++)
  assert.equal((await director(req(),{GROQ_KEY:'other'})).status,503)
  for(const messages of [[],[prompt,prompt],[{...prompt,role:'system'}],[{...prompt,content:'x'.repeat(3001)}]]){
    assert.equal((await director(req(messages),env)).status,400)
  }
  assert.equal(calls,0)
})

test('Director protects provider error details',async()=>{
  const director=createDirector(async()=>Response.json({error:'private key'},{status:401}))
  const result=await director(req(),env)
  assert.equal(result.status,502)
  assert.doesNotMatch(await result.text(),/private key/)
})

async function simulate(data,lines,full=false){
  const director=createDirector(async()=>Response.json({choices:[{message:{content:JSON.stringify(data)}}]}))
  const history=lines.map((content,i)=>({role:i%2?'assistant':'user',content}))
  const result=await director(req(history),env)
  assert.equal(result.status,200)
  const reply=await result.json()
  return full?reply:reply.text
}
test('comparison handoff keeps sports brand answers on one line',async()=>{
  const options=['Run','Jump','Play'].map(title=>({title,concept:'Ball',type:'Sans',palette:'#FF0000',fit:'Bold',tradeoff:'Small sizes'}))
  const result=await simulate({kind:'comparison',options,recommendation:'Run for speed.'},
    ['Sports equipment','Brand name?','brand name is play it'],true)
  assert.equal(result.context,'Sports equipment\nbrand name is play it')
})
const logo='I want a logo for my new clothing brand'
const facts={kind:'brand',name:'Thread',audience:'students',difference:'repairable seams'}
test('Play It answers survive spelling corrections, paraphrases and a repeated question',async()=>{
  const start='I need a logo for a sports equipment brand'
  const questions=await simulate(facts,[start])
  const answer='play it is the brand name\ni am designined it for atletes\nwe are cheap in price plus quality'
  const options=['Run','Jump','Play'].map(title=>({title,concept:'Ball',type:'Sans',palette:'#FF0000',fit:'Bold',tradeoff:'Small sizes'}))
  const data={kind:'brand',name:'Play It',audience:'athletes',difference:'affordable quality',options,recommendation:'Run for speed.'}
  const lines=[start,questions,answer]
  assert.match(await simulate(data,lines),/^\| Direction/)
  const result=await simulate({...data,evidence:{audience:'atletes',difference:'cheap in price plus quality'}},
    [start,questions,answer.replaceAll('\n',' ')],true)
  assert.match(result.context,/Audience: athletes\nDifferentiator: affordable quality/)
  const repeat='1. Who are you designing for?\n2. What sets your brand apart from similar brands?'
  assert.match(await simulate(data,[...lines,repeat,'designint it for athletes\nour pricing is much cheaper']),/^\| Direction/)
  assert.equal(await simulate({...data,options:[],difference:'',evidence:{audience:'atletes'}},
    [start,questions,'play it for atletes']), '1. What sets your brand apart from similar brands?')
})
test('brand intake asks plain questions and accepts partial answers across turns',async()=>{
  const questions=await simulate(facts,[logo])
  assert.equal(questions.split('\n').length,3)
  assert.doesNotMatch(questions,/\|/)
  const next=await simulate(facts,[logo,questions,'Thread for students'])
  assert.equal(next,'1. What sets your brand apart from similar brands?')
})
test('complete discovery produces aligned three and four direction tables and a recommendation',async()=>{
  for(const count of [3,4]){
    const options=Array.from({length:count},(_,i)=>({title:'Mark '+i,concept:'**Woven** |\nloop',type:'Serif',palette:'#FF0000',fit:'Easy to spot',tradeoff:'Costly stitching'}))
    const text=await simulate({...facts,options,recommendation:'Mark 1 for legibility.'},[logo,'Name and audience?', 'Thread for students','Differentiator?', 'Repairable seams'])
    const lines=text.split('\n')
    for(const line of lines.slice(0,7))assert.equal(line.split('|').length,count+3)
    assert.match(text,/Woven \/ loop/)
    assert.match(text,/My pick/)
  }
})
test('Director recovers from malformed comparison output once',async()=>{
  let calls=0
  const director=createDirector(async()=>{
    const options=['One','Two','Three'].map(title=>({title,concept:'Mark',type:'Sans',palette:['#123456','#FFFFFF'],fit:'Clear',tradeoff:'Size'}))
    const data={kind:'comparison',options:++calls===1?[]:options,recommendation:'One'}
    return Response.json({choices:[{message:{content:JSON.stringify(data)}}]})
  })
  const result=await director(req(),env)
  assert.equal(calls,2)
  assert.match((await result.json()).text,/#123456 \/ #FFFFFF/)
})

test('price and quality on separate lines do not fill the audience slot',async()=>{
  const start='Want to create a logo for my sports wear brand'
  const questions=await simulate(facts,[start])
  const answer='Name - play it\nit is budget friendly quality sports wear\nIt is cheaper and quality wear'
  const history=[start,questions,answer]
  const messages=history.map((content,i)=>({role:i%2?'assistant':'user',content}))
  let calls=0
  const director=createDirector(async()=>{calls++;throw Error('offline')})
  const result=await director(req(messages),env)
  const {text}=await result.json()
  assert.equal(text,'1. Who are you designing for?')
  assert.equal(calls,0)
  const options=['Run','Jump','Play'].map(title=>({title,concept:'Ball',type:'Sans',palette:'#FF0000',fit:'Bold',tradeoff:'Small sizes'}))
  const data={kind:'brand',name:'Play It',audience:'students',difference:'affordable',options,recommendation:'Run for speed.'}
  const comparison=await simulate(data,[...history,text,'students'],true)
  assert.match(comparison.text,/^\| Direction/)
  assert.match(comparison.context,/Brand: Play It\nAudience: students\nDifferentiator: it is budget friendly/)
  assert.match(await simulate(data,[start,questions,'Name - play it\naffordable for students\nquality wear']),/^\| Direction/)
})
