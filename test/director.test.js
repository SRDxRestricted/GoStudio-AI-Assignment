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
    return Response.json({choices:[{message:{content:'Try warm ochre #C78022.'}}]})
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
