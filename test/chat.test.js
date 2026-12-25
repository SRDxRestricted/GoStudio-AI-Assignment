import test from 'node:test'
import assert from 'node:assert/strict'
import {handler,unpack,findResponse,runAgent,operationProgress} from '../lib/chat.js'

test('operation progress requires a valid total and reserves 100 for the loaded image',()=>{
  const progress=(completed,total)=>operationProgress({output:[{type:'fal.operation',status:'in_progress',progress:{completed,total}}]})
  assert.equal(progress(3,4),75)
  assert.equal(progress(2,2),99)
  assert.equal(progress(5),null)
  assert.equal(progress(0,0),null)
  assert.equal(operationProgress({}),null)
})

const env={STUDIO_PASSWORD:'test',ENABLE_LIVE:'true',FAL_KEY:'fake',MAX_LIVE_REQUESTS:'1'}
test('reject invalid controls before reserving credit and sanitize provider failures',async()=>{
  const chat=handler(()=>{throw Object.assign(Error('private'),{status:402})})
  for(const args of [{model:'unknown'},{model:'openai/gpt-image-2/edit'},{conversation:'one',model:'fal-ai/flux/dev'},{ratio:'2:8'}])
    assert.equal((await chat(req(args),env)).status,400)
  assert.equal(chat.status(env).remaining,1)
  const {error}=await (await chat(req(),env)).json()
  assert.match(error,/Insufficient fal credit/)
  assert.doesNotMatch(error,/private/)
})
const req=(data={})=>new Request('http://localhost/api/chat',{method:'POST',
  headers:{'content-type':'application/json'},
  body:JSON.stringify({prompt:'A lake',user:'reviewer',password:'test',live:true,...data})})
const result={fal:{phase:'finished',conversation_id:'one'},status:'completed',
  artifacts:[{files:[{url:'https://example.com/image.png'},{url:'javascript:alert()'}]}]}
test('SDK tracks one POST with a GET and renders an artifact without final IDs',async t=>{
  const methods=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    methods.push(options.method??'GET')
    const done=methods.length>1
    return Response.json({id:'response-1',status:done?'completed':'queued',
      fal:{phase:done?'finished':'queued',conversation_id:'studio-test',
        sequence_number:methods.length,pending_input_ids:[],final_artifact_ids:[]},
      output:done?[{type:'fal.artifact',id:'image-1',kind:'media',media_type:'image',revision:1,
        files:[{role:'primary',mime_type:'image/png',url:'https://example.org/result.png'}]}]:[]})
  })
  const chat=handler(runAgent)
  const {ticket}=await (await chat(req({track:true}),env)).json()
  assert.equal(ticket.id,'response-1')
  const recovered=await (await chat(req({recover:true,ticket}),env)).json()
  assert.deepEqual(recovered.images,['https://example.org/result.png'])
  assert.deepEqual(methods,['POST','GET'])
})
test('accepted jobs can be checked at zero allowance without resubmitting',async()=>{
  let sent=0,reads=0
  const chat=handler(()=>{sent++;return {id:'job',status:'queued'}},()=>{
    reads++
    if(reads===1)throw Error('private')
    return result
  })
  const {ticket}=await (await chat(req({track:true}),env)).json()
  assert.equal(ticket.id,'job')
  assert.equal(chat.status(env).remaining,0)
  const check={recover:true,ticket,prompt:''}
  assert.equal((await chat(req({...check,password:'bad'}),env)).status,401)
  assert.equal((await chat(req({...check,ticket:{...ticket,id:'other'}}),env)).status,400)
  assert.equal((await chat(req(check),env)).status,502)
  assert.deepEqual((await (await chat(req(check),env)).json()).images,['https://example.com/image.png'])
  assert.equal(sent,1)
  assert.equal(reads,2)
})
test('older prompts recover only the matching Frame response, even with unlinked input',async()=>{
  const agent={conversations:{list:async()=>({data:[{id:'one'}]}),items:{list:async()=>({data:[
    {type:'output',response_id:'second',sequence_number:4},
    {type:'input',input:'Please create one image. A lake at sunset',sequence_number:3},
    {type:'output',response_id:'first',sequence_number:2},
    {type:'input',input:[{content:[{type:'input_text',text:'Please create one image. A lake'}]}],sequence_number:1}
  ]})}}}
  assert.equal(await findResponse(agent,'A lake'),'first')
  assert.equal(await findResponse(agent,'A lake','other'),undefined)
  assert.equal(await findResponse(agent,'A'),undefined)
  const chat=handler(()=>assert.fail(),async()=>result)
  assert.equal((await chat(req({recover:true}),env)).status,200)
  assert.equal(chat.status(env).remaining,1)
})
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
