import test from 'node:test'
import assert from 'node:assert/strict'
import {handler,unpack} from '../lib/chat.js'

const env={STUDIO_PASSWORD:'test',ENABLE_LIVE:'true',FAL_KEY:'fake',MAX_LIVE_REQUESTS:'1'}
const req=(data={})=>new Request('http://localhost/api/chat',{method:'POST',
  headers:{'content-type':'application/json'},
  body:JSON.stringify({prompt:'A lake',user:'reviewer',password:'test',live:true,...data})})
const result={fal:{phase:'finished',conversation_id:'one'},status:'completed',
  artifacts:[{files:[{url:'https://example.com/image.png'},{url:'javascript:alert()'}]}]}
test('preview never calls provider',async()=>{
  const r=await handler(()=>{throw Error()})(req({live:false}),env)
  assert.deepEqual((await r.json()).images,['/sample.svg'])
})
test('live status reports remaining requests without secrets or charges',async()=>{
  let calls=0
  const chat=handler(()=>{calls++;return result})
  assert.deepEqual(chat.status({FAL_KEY:'secret'}),{requiresPassword:false,enabled:false,remaining:0})
  assert.deepEqual(chat.status(env),{requiresPassword:true,enabled:true,remaining:1})
  assert.equal((await chat(req({login:true}),env)).status,200)
  assert.equal((await chat(req({password:''}),env)).status,401)
  assert.equal(chat.status(env).remaining,1)
  assert.equal(calls,0)
  assert.equal((await chat(req(),env)).status,200)
  assert.equal(chat.status(env).remaining,0)
  assert.equal((await chat(req(),env)).status,429)
  assert.equal(calls,1)
})
test('live access requires login and explicit opt-in',async()=>{
  const chat=handler(()=>result)
  assert.equal((await chat(req({password:'wrong'}),env)).status,401)
  assert.equal((await chat(req(),{...env,ENABLE_LIVE:''})).status,403)
  assert.equal((await chat(req({prompt:' '}),env)).status,400)
})
test('reserve before dispatch and filter artifact URLs',async()=>{
  const chat=handler(()=>result)
  const [a,b]=await Promise.all([chat(req(),env),chat(req(),env)])
  assert.deepEqual([a.status,b.status].sort(),[200,429])
  assert.deepEqual(unpack(result).images,['https://example.com/image.png'])
})
test('failed requests never leak credentials or retry',async()=>{
  const chat=handler(()=>{throw Error('secret')})
  const r=await chat(req(),env)
  assert.equal(r.status,502)
  assert.doesNotMatch(await r.text(),/secret/)
  assert.equal((await chat(req(),env)).status,429)
})
test('retain response ID for clarification',()=>{
  const r=unpack({id:'resp',fal:{phase:'waiting_for_input'},pending_inputs:[{id:'p',questions:[{id:'q'}]}]})
  assert.equal(r.pending.response,'resp')
})
test('invalid live flags never spend the request allowance',async()=>{
  let calls=0
  const chat=handler(()=>{calls++;return result})
  for(const live of ['false','true',1,null]){
    assert.equal((await chat(req({live}),env)).status,400)
  }
  assert.equal(calls,0)
  assert.equal((await chat(req(),env)).status,200)
})
test('show only final images when the SDK supplies final artifacts',()=>{
  const final_artifacts=[
    {media_type:'video',files:[{url:'https://example.com/movie.mp4'}]},
    {files:[{url:'https://example.com/data',mime_type:'application/json'},
      {url:'https://example.com/final',mime_type:'image/webp'}]}
  ]
  assert.deepEqual(unpack({...result,final_artifacts}).images,['https://example.com/final'])
})
