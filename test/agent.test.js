import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from 'node:dns/promises'
import {randomUUID} from 'node:crypto'
import {handler, runAgent} from '../lib/chat.js'
import {check, summary} from '../scripts/check-fal.js'

// GoStudio's assignment email allows these two endpoints for this smoke test.
const generate = 'fal-ai/flux/schnell'
const edit = 'google/nano-banana-2.1/edit'

function mockFal(t) {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(JSON.parse(options.body))
    const id = 'image-' + requests.length
    return Response.json({
      id: 'response-' + requests.length, status: 'completed',
      fal: {phase: 'finished', conversation_id: 'studio-test', sequence_number: 1,
        pending_input_ids: [], final_artifact_ids: [id]},
      output: [{type: 'fal.artifact', id, kind: 'media', media_type: 'image', revision: 1,
        files: [{role: 'primary', mime_type: 'image/png', url: 'https://example.org/' + id + '.png'}]}]
    })
  })
  return requests
}

function studio(env) {
  let details
  const chat = handler(async (...args) => {
    const response = await runAgent(...args)
    details = summary(response)
    return response
  })
  return async data => {
    const response = await chat(new Request('http://localhost/api/chat', {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({...data, user: env.STUDIO_USER || 'reviewer',
        password: env.STUDIO_PASSWORD, live: true})
    }), env)
    const result = await response.json()
    assert.equal(response.status, 200, result.error)
    assert.ok(!result.warning && !result.pending && result.images.length === 1,
      (data.conversation ? 'Edit' : 'Generation') + ' expected one image. ' + JSON.stringify(details))
    return result
  }
}

const offline = {FAL_KEY: 'fake', ENABLE_LIVE: 'true', STUDIO_PASSWORD: 'test'}

test('creative controls set SDK preferences and branch from a specific image',async t=>{
  const requests=mockFal(t)
  const send=studio(offline)
  const first=await send({prompt:'A bridge',model:'fal-ai/flux/dev',ratio:'16:9'})
  assert.deepEqual(requests[0].fal.generation_settings_overrides,{
    preferredModels:{'text-to-image':'fal-ai/flux/dev'},preferences:{aspect_ratio:'16:9'}})
  await send({prompt:'Add fog',reference:first.images[0],model:'openai/gpt-image-2/edit',ratio:'3:4'})
  assert.equal(requests[1].conversation,undefined)
  assert.equal(requests[1].input[0].content[1].image_url,first.images[0])
  assert.match(requests[1].input[0].content[0].text,/openai\/gpt-image-2\/edit/)
  assert.equal(requests[1].fal.generation_settings_overrides.preferences.aspect_ratio,'3:4')
})

async function generateAndEdit(env) {
  const send = studio(env)
  const first = await send({prompt: 'One minimalist coastal poster with a red sun.'})
  assert.ok(first.conversation)
  const second = await send({prompt: 'Change only the sun to gold.', conversation: first.conversation})
  assert.equal(second.conversation, first.conversation)
  assert.notEqual(first.images[0], second.images[0])
}

test('fal SDK requests Schnell then Nano Banana edit in the same conversation', async t => {
  const requests = mockFal(t)
  await generateAndEdit(offline)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].input, 'Please create one image. One minimalist coastal poster with a red sun.')
  assert.deepEqual(requests[0].fal.generation_settings_overrides.preferredModels,
    {'text-to-image': generate})
  assert.equal(requests[0].conversation, undefined)
  assert.equal(requests[1].input, 'Please edit this image with ' + edit + '. Change only the sun to gold.')
  assert.equal(requests[1].fal, undefined)
  assert.equal(requests[1].conversation, 'studio-test')
})

test('fal SDK uses the edit model for a first turn with a reference', async t => {
  const requests = mockFal(t)
  const reference = 'https://example.org/reference.png'
  await studio(offline)({prompt: 'Make the sun gold.', reference})
  assert.equal(requests.length, 1)
  const [text, image] = requests[0].input[0].content
  assert.equal(text.text, 'Please edit this image with ' + edit + '. Make the sun gold.')
  assert.equal(requests[0].fal, undefined)
  assert.deepEqual(image, {type: 'input_image', image_url: reference})
})

test('diagnostic reads only the matching poster response and hides provider text', async t => {
  const methods = []
  const replies = [
    {data: [{id: 'c'}]},
    {data: [{type: 'input', response_id: 'r', input: 'User brief: One minimalist coastal poster with a red sun.'}]},
    {id: 'r', status: 'failed', error: {code: 'model_unavailable', message: 'private'},
      fal: {phase: 'finished', conversation_id: 'c', sequence_number: 1,
        pending_input_ids: [], final_artifact_ids: []}, output: []}
  ]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    methods.push(options.method)
    return Response.json(replies.shift())
  })
  const report = await check('fake')
  assert.deepEqual(methods, ['GET', 'GET', 'GET'])
  assert.equal(report.errorCode, 'model_unavailable')
  assert.doesNotMatch(JSON.stringify(report), /private/)
})

test('lookup follows both cursors and matches structured input with an unlinked response', async t => {
  const replies = [
    {data: [], next_cursor: 'moreChats'},
    {data: [{id: 'c'}]},
    {data: [{type: 'input', response_id: null, input: [{role: 'user', content: [
      {type: 'input_text', text: 'One minimalist coastal poster'},
      {type: 'input_text', text: 'with a RED sun!'}
    ]}]}], next_cursor: 'moreItems'},
    {data: [{type: 'output', response_id: 'poster'}]},
    {id: 'poster', status: 'completed', output: [], fal: {phase: 'finished',
      conversation_id: 'c', sequence_number: 1, pending_input_ids: [], final_artifact_ids: []}}
  ]
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.method, 'GET')
    urls.push(new URL(url))
    return Response.json(replies.shift())
  })
  const report = await check('fake')
  assert.equal(report.imageFiles, 0)
  assert.equal(urls[1].searchParams.get('cursor'), 'moreChats')
  assert.equal(urls[3].searchParams.get('cursor'), 'moreItems')
  assert.ok(urls[4].pathname.endsWith('/responses/poster'))
})

test('text-only reply is opt-in and redacts credentials, emails and signed links', async t => {
  const response = {id:'r', status:'completed', fal:{phase:'finished', conversation_id:'c',
    sequence_number:1, pending_input_ids:[], final_artifact_ids:[]},
    output:[{id:'m', type:'message', role:'assistant', content:[
      {type:'output_text', text:'Model unavailable. fake-secret https://example.org/?signature=signed user@example.org token=private'},
      {type:'fal.block', kind:'plan', fallback_text:'Review draft'}
    ]}]}
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.method, 'GET')
    if (String(url).includes('/responses/')) return Response.json(response)
    if (String(url).includes('/items')) return Response.json({data:[
      {type:'input', response_id:'r', input:'One minimalist coastal poster with a red sun.'}
    ]})
    return Response.json({data:[{id:'c'}]})
  })
  assert.equal((await check('fake-secret')).reply, undefined)
  const report = await check('fake-secret', {showReply:true})
  assert.equal(report.planCount, 1)
  assert.match(report.reply, /Model unavailable/)
  assert.doesNotMatch(report.reply, /fake-secret|example|signed|private/)
})

test('empty history reports zero visible conversations', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({data: []}))
  assert.equal((await check('fake')).conversations, 0)
})

// Require a dedicated invocation so a stale shell flag cannot make npm test spend credits.
test('paid generation and follow-up edit', {skip: process.env.RUN_FAL_SMOKE !== 'yes' ||
  !process.argv.includes('--paid')}, async () => {
  assert.ok(process.env.FAL_KEY, 'Missing FAL_KEY')
  await lookup('fal.ai')
  // Isolated in-process handler. Never enable the web server or persist credentials.
  await generateAndEdit({FAL_KEY: process.env.FAL_KEY, STUDIO_PASSWORD: randomUUID(),
    ENABLE_LIVE: 'true', MAX_LIVE_REQUESTS: '2'})
})

test('follow-up choices reach fal without changing the visible brief or response',async t=>{
  const requests=mockFal(t)
  const prompt='Red mug'
  const clarifications=[{question:'What background?',answer:'Warm stone'},{question:'Lighting?',answer:'Sunrise'}]
  const result=await studio(offline)({prompt,clarifications})
  const [brief,context]=requests[0].input[0].content
  assert.deepEqual(brief,{type:'input_text',text:'Please create one image. Red mug'})
  assert.ok(context.text.endsWith(JSON.stringify(clarifications)))
  assert.doesNotMatch(JSON.stringify(result),/Warm stone|Sunrise/)
})

test('malformed follow-ups cannot dispatch a generation',async()=>{
  const chat=handler(()=>assert.fail('unexpected generation'))
  for(const clarifications of [null,{},[null],[{question:'Light?',answer:' '.repeat(3)}],
    [{question:'Light?',answer:'x'.repeat(241)}],Array(3).fill({question:'Color?',answer:'Blue'})]){
    const res=await chat(new Request('http://localhost/api/chat',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({live:true,prompt:'Mug',clarifications})}),offline)
    assert.equal(res.status,400)
  }
})
