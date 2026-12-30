import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {handler} from '../lib/chat.js'

const env={NODE_ENV:'production',STUDIO_PASSWORD:'test',ENABLE_LIVE:'true',
  MAX_LIVE_REQUESTS:'1',FAL_KEY:'fake',UPSTASH_REDIS_REST_URL:'https://test.upstash.io',
  UPSTASH_REDIS_REST_TOKEN:'token',FAL_RESTRICTED_KEY_SHA256:createHash('sha256').update('fake').digest('hex')}
const req=(extra={})=>new Request('https://studio.example/api/chat',{method:'POST',
  headers:{'content-type':'application/json'},body:JSON.stringify({
    user:'reviewer',password:'test',live:true,prompt:'lake',...extra})})

test('hosted access rejects a changed key, missing configuration and Redis failures',async t=>{
  let calls=0
  const chat=handler(()=>calls++)
  let result=-1
  t.mock.method(globalThis,'fetch',async()=>Response.json({result}))
  for(const change of [{FAL_KEY:'new'},{UPSTASH_REDIS_REST_TOKEN:''},{MAX_LIVE_REQUESTS:'NaN'},
    {UPSTASH_REDIS_REST_URL:'https://test.upstash.io.example.com'}]){
    assert.equal((await chat(req(),{...env,...change})).status,403)
  }
  for(result of [-1,null,'1',1.5]){
    assert.equal((await chat(req(),env)).status,503)
    assert.equal((await chat.publicStatus(env)).enabled,false)
  }
  assert.equal(calls,0)
})

test('two workers share one reservation even after a provider timeout and cold start',async t=>{
  let used=0,calls=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const [command,,count,key,limit,reserve]=JSON.parse(options.body)
    assert.deepEqual([command,count,key,limit],['EVAL','1','frame:live:used','1'])
    return Response.json({result:reserve==='0'?used:used>=Number(limit)?-2:++used})
  })
  const worker=()=>handler(()=>{calls++;throw Error('timeout')})
  assert.equal((await worker()(req({model:'video'}),env)).status,400)
  assert.equal((await worker()(req({password:'bad'}),env)).status,401)
  assert.equal((await worker().publicStatus(env)).remaining,1)
  const responses=await Promise.all([worker()(req(),env),worker()(req(),env)])
  assert.deepEqual(responses.map(r=>r.status).sort(),[429,502])
  assert.equal((await worker().publicStatus(env)).remaining,0)
  assert.equal((await worker()(req(),env)).status,429)
  assert.equal(calls,1)
})
