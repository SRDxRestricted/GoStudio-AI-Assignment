import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {handler,runAgent} from '../lib/chat.js'

const env = {STUDIO_PASSWORD:'test', ENABLE_LIVE:'true', FAL_KEY:'fake', MAX_LIVE_REQUESTS:'1'}
async function request(bytes, changes={}, type='image/png'){
  const form = new FormData()
  form.set('data', JSON.stringify({user:'reviewer',password:'test',live:true,prompt:'Brighten the sky',...changes}))
  form.set('photo',new File([bytes],'private-name.png',{type}))
  const req = new Request('http://localhost/api/chat',{method:'POST',body:form})
  req.headers.set('content-length',String((await req.clone().arrayBuffer()).byteLength))
  return req
}

test('reject invalid, unsigned and preview uploads before a provider call',async()=>{
  let count=0
  const chat=handler(()=>{count++})
  for(const [body,status] of [[{password:'bad'},401],[{live:false},400],[{reference:'https://example.org/x'},400],[{},400]]){
    assert.equal((await chat(await request('invalid',body),env)).status,status)
  }
  const large=await request('x')
  large.headers.set('content-length','5000000')
  assert.equal((await chat(large,env)).status,413)
  assert.equal(count,0)
})

test('photo edit strips metadata, uploads once and passes its URL to Nano Banana',async t=>{
  const bytes=await sharp({create:{width:40,height:30,channels:3,background:'white'}}).png().withMetadata().toBuffer()
  const calls=[]
  const reference='https://example.org/image.webp'
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    calls.push(opts)
    if(opts.method==='PUT')return Response.json({})
    if(String(url).includes('storage/upload/initiate'))return Response.json({upload_url:'https://example.org/upload',file_url:reference})
    return Response.json({id:'r',status:'completed',output:[],
      fal:{phase:'finished',sequence_number:1,conversation_id:'c',pending_input_ids:[],final_artifact_ids:[]}})
  })
  const chat=handler(runAgent)
  assert.equal((await chat(await request(bytes),env)).status,200)
  assert.equal((await chat(await request(bytes),env)).status,429)
  assert.deepEqual(calls.map(c=>c.method),['POST','PUT','POST'])
  assert.doesNotMatch(calls[0].body,/private-name/)
  const info=await sharp(Buffer.from(await calls[1].body.arrayBuffer())).metadata()
  assert.equal(info.format,'webp')
  assert.equal(info.exif,undefined)
  const [text,image]=JSON.parse(calls[2].body).input[0].content
  assert.match(text.text,/google\/nano-banana-2\.1\/edit/)
  assert.equal(image.image_url,reference)
})
