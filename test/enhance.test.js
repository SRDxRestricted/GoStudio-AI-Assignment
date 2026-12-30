import test from 'node:test'
import assert from 'node:assert/strict'
import {createEnhancer} from '../lib/enhance.js'

const env={GROQ_KEY:'server-key',STUDIO_PASSWORD:'login-secret'}
const request=(changes={},host='localhost')=>new Request('http://'+host+'/api/enhance',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({prompt:'A misty lake',user:'reviewer',password:'login-secret',...changes})
})
const response=content=>Response.json({choices:[{message:{content}}]})

test('visual questions need consent and pass only the selected image and brief',async()=>{
  const image='https://example.org/bottle.png'
  const questions=[{text:'Where should the blue bottle sit?',options:['On wet slate','On white marble']}]
  let calls=0
  const suggest=createEnhancer(async(url,options)=>{
    calls++
    const data=JSON.parse(options.body)
    assert.equal(data.messages[1].content[1].image_url.url,image)
    assert.match(data.messages[1].content[0].text,/A misty lake/)
    assert.doesNotMatch(options.body,/login-secret|reviewer|server-key/)
    return response(JSON.stringify({questions}))
  })
  const args={clarify:true,image,editing:true}
  assert.equal((await suggest(request(args),env)).status,400)
  assert.deepEqual(await (await suggest(request({...args,consent:true}),env)).json(),{questions})
  assert.equal(calls,1)
})

test('precise briefs, edits and provider failures always have a question',async()=>{
  for(const editing of [true,false]){
    for(const questions of [[],[{text:'Which lake?',options:['one']}],null]){
      const suggest=createEnhancer(async()=>response(JSON.stringify({questions})))
      const result=await (await suggest(request({clarify:true,editing}),env)).json()
      assert.equal(result.fallback,true)
      assert.equal(result.questions.length,1)
      assert.match(result.questions[0].text,/misty lake/)
      assert.ok(result.questions[0].options.length>=2)
    }
  }
})
test('valid questions are requested even for a complete prompt',async()=>{
  const questions=[{text:'Which lake detail matters most?',options:['Water','Trees']}]
  const suggest=createEnhancer(async(url,options)=>{
    assert.match(JSON.parse(options.body).messages[0].content,/Always ask one/)
    return response(JSON.stringify({questions}))
  })
  assert.deepEqual(await (await suggest(request({clarify:true}),env)).json(),{questions})
})

test('automatic enhancement returns the complete replacement, including a shared prefix',async()=>{
  const suggest=createEnhancer(async(url,options)=>{
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(options.headers.Authorization,'Bearer server-key')
    assert.doesNotMatch(options.body,/login-secret|private-photo|server-key|reviewer/)
    assert.equal(JSON.parse(options.body).messages[1].content,'A misty lake')
    assert.match(JSON.parse(options.body).messages[0].content,/Rewrite the whole prompt/)
    return response('A misty lake, reflecting pine trees.')
  })
  const result=await suggest(request({reference:'private-photo'}),env)
  assert.deepEqual(await result.json(),{suggestion:'A misty lake, reflecting pine trees.'})
})

test('rewrite preserves full text and uses instructions for edits',async()=>{
  const suggest=createEnhancer(async(url,options)=>{
    const system=JSON.parse(options.body).messages[0].content
    assert.match(system,/Rewrite the whole prompt/)
    assert.match(system,/requested change/)
    return response('A misty lake at sunrise.')
  })
  const result=await suggest(request({editing:true}),env)
  assert.equal((await result.json()).suggestion,'A misty lake at sunrise.')
})

test('block invalid requests before provider dispatch',async()=>{
  let calls=0
  const suggest=createEnhancer(()=>{calls++})
  assert.equal((await suggest(request(),{})).status,503)
  assert.equal((await suggest(request({prompt:'x'.repeat(1601)}),env)).status,400)
  assert.equal(calls,0)
})

test('reject excessive completions and suppress provider error details',async()=>{
  const tooLong=createEnhancer(async()=>response('y'.repeat(1601)))
  const result=await tooLong(request({prompt:'x'.repeat(1599)}),env)
  assert.equal((await result.json()).suggestion,'')
  const fail=createEnhancer(async()=>{throw Error('server-key')})
  const error=await fail(request(),env)
  assert.equal(error.status,503)
  assert.doesNotMatch(await error.text(),/server-key/)
})

test('suggestion rate limit is independent and stops at 24 calls',async()=>{
  let count=0
  const suggest=createEnhancer(async()=>{count++;return response('at sunrise')})
  for(let i=0;i<24;i++)assert.equal((await suggest(request(),env)).status,200)
  assert.equal((await suggest(request(),env)).status,429)
  assert.equal(count,24)
})

test('public hosted suggestions work without a reviewer account',async()=>{
  const suggest=createEnhancer(async()=>response('A lake at sunrise'))
  const res=await suggest(request({user:undefined,password:undefined},'example.org'),env)
  assert.equal(res.status,200)
})
