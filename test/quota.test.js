import test from 'node:test'
import assert from 'node:assert/strict'
import {handler} from '../lib/chat.js'

const env={NODE_ENV:'production',STUDIO_PASSWORD:'test',ENABLE_LIVE:'true',
  FAL_KEY:'fake'}
const req=(extra={})=>new Request('https://studio.example/api/chat',{method:'POST',
  headers:{'content-type':'application/json'},body:JSON.stringify({
    user:'reviewer',password:'test',live:true,prompt:'lake',...extra})})

test('hosted demo requires login but no external counter or key hash',async()=>{
  const chat=handler(()=>({status:'completed',fal:{phase:'finished'},output:[]}))
  assert.equal((await chat(req(),{...env,STUDIO_PASSWORD:''})).status,503)
  assert.equal((await chat(req({password:'bad'}),env)).status,401)
  assert.equal(chat.status(env).remaining,null)
  for(let i=0;i<4;i++) assert.equal((await chat(req(),env)).status,200)
})

test('hosted demo honors an optional per-process cap',async()=>{
  const chat=handler(()=>({status:'completed',fal:{phase:'finished'},output:[]}))
  const limited={...env,MAX_LIVE_REQUESTS:'1'}
  assert.equal((await chat(req(),limited)).status,200)
  assert.equal((await chat(req(),limited)).status,429)
})
