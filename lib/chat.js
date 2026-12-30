import {configured, hosted, usage} from './quota.js'
import { createHmac, timingSafeEqual } from 'node:crypto'
import {createModels,editModels,ratios} from './controls.js'

function matches(a, b) {
  return !!b && typeof a === 'string' && Buffer.byteLength(a) === Buffer.byteLength(b)
    && timingSafeEqual(Buffer.from(a), Buffer.from(b))
}

export function authorized({user,password},env) {
  return !env.STUDIO_PASSWORD || (matches(password,env.STUDIO_PASSWORD) &&
    matches(user,env.STUDIO_USER || 'reviewer'))
}

async function preparePhoto(photo) {
  const {default:sharp} = await import('sharp')
  const image = sharp(Buffer.from(await photo.arrayBuffer()), {limitInputPixels: 36000000})
  const {format,pages} = await image.metadata()
  if (!['jpeg','png','webp'].includes(format) || pages > 1 || photo.type !== 'image/'+format)
    throw Error('Unsupported image')
  // Apply orientation before dropping camera and location metadata.
  const bytes = await image.rotate().resize(2560,2560,{fit:'inside',withoutEnlargement:true})
    .webp({quality:92}).toBuffer()
  return new File([bytes], 'reference.webp', {type:'image/webp'})
}

const createPrefix = 'Please create one image. '
const editPrefix = model=>'Please edit this image with '+model+'. '

export async function runAgent({prompt, conversation, reference, pending, answers, photo, track,model,ratio}, env) {
  const {createFalClient} = await import('@fal-ai/client')
  const {agent,storage} = createFalClient({credentials:env.FAL_KEY, retry:{maxRetries:0}})
  if (photo) reference = await storage.upload(photo, {lifecycle:{expiresIn:'1h'}})
  const options = {timeoutMs: 100000}
  if (pending) {
    const answer = pending.approval
      ? {kind:'approval',decision:answers === 'approve' ? 'approve' : 'reject'}
      : {kind:'answers',answers}
    const accepted = await agent.responses.answer(pending.response, {input_request_id:pending.id,answer}, options)
    if (track) return accepted
    let last
    for await (const snapshot of agent.responses.stream(pending.response, options)) last = snapshot
    return last
  }
  const editing = Boolean(reference || conversation)
  // The SDK has a text-to-image setting but no separate image-edit task.
  model??=(editing?editModels:createModels)[0][0]
  const instruction = (editing ? editPrefix(model) : createPrefix) + prompt
  const input = reference ? [{role:'user',content:[
    {type:'input_text',text:instruction},{type:'input_image',image_url:reference}
  ]}] : instruction
  const request = {input}
  if (conversation) request.conversation = conversation
  if (!editing || ratio) {
    request.fal = {generation_settings_overrides: {
      ...(!editing?{preferredModels:{'text-to-image':model}}:{}),
      ...(ratio?{preferences:{aspect_ratio:ratio}}:{})
    }}
  }
  return track ? agent.responses.create(request,options) : agent.run(request,options)
}

// Older requests did not save response IDs. Match only the exact Frame brief.
export async function findResponse(agent,prompt,conversation) {
  const opts={timeoutMs:7000,limit:20}
  const chats=(await agent.conversations.list(opts)).data
  for(const chat of chats.slice(0,10)){
    if(conversation && chat.id!==conversation)continue
    const {data}=await agent.conversations.items.list(chat.id,opts)
    let id
    for(const item of data.sort((a,b)=>b.sequence_number-a.sequence_number)){
      if(item.type==='output' && item.response_id)id=item.response_id
      if(item.type!=='input')continue
      const text=typeof item.input==='string'?item.input:
        (Array.isArray(item.input)?item.input:[]).flatMap(m=>m.content??[])
          .find(p=>p.type==='input_text')?.text
      if([createPrefix,...editModels.map(([id])=>editPrefix(id))].some(prefix=>text?.trim()===prefix+prompt.trim()))
        return item.response_id || id
      id=undefined
    }
  }
}

async function lookup(body,env){
  const {createFalClient}=await import('@fal-ai/client')
  const {agent}=createFalClient({credentials:env.FAL_KEY,retry:{maxRetries:0}})
  const id=body.ticket?.id || await findResponse(agent,body.prompt,body.conversation)
  if(id)return agent.responses.retrieve(id,{timeoutMs:12000})
}

function sign(id,env){
  return createHmac('sha256',env.FAL_KEY).update('frame-response:'+id).digest('hex')
}

export function operationProgress(result){
  const active=result.output?.findLast(o=>o.type==='fal.operation' && o.status==='in_progress')
  const {completed,total}=active?.progress??{}
  if(Number.isFinite(completed)&&completed>=0&&Number.isFinite(total)&&total>0&&completed<=total)
    return Math.min(99,Math.floor(100*completed/total))
  return null
}

function reply(result,env){
  if(['queued','in_progress'].includes(result.status) && result.fal?.phase!=='waiting_for_input'){
    if(!result.id)throw Error('Missing response ID')
    return Response.json({ticket:{id:result.id,signature:sign(result.id,env)},
      queued:result.fal?.phase==='queued'||result.status==='queued',percent:operationProgress(result)})
  }
  return Response.json(unpack(result))
}

function failure(error){
  const code=String(error?.code||error?.body?.detail?.[0]?.type||'')
  const status=error?.status??error?.statusCode
  if(status===402||/credit|balance|billing/i.test(code))return 'Insufficient fal credit. Check the account balance before generating again.'
  if(status===429||/rate_limit/i.test(code))return 'fal is busy. Wait a minute and check Recover result before sending again.'
  if(/expired|download|invalid_image/i.test(code))return 'The reference could not be read. Upload the original photo or use a fresh HTTPS link.'
  if(/safety|moderation|content_policy/i.test(code))return 'The content screen blocked this request. Review the prompt and reference.'
  if(status===401||status===403)return 'fal denied access. Check the server key and model permissions.'
}

export function unpack(result) {
  const images = []
  const artifacts = result.final_artifacts?.length ? result.final_artifacts : result.artifacts
  for (const artifact of artifacts ?? []) {
    if (artifact.media_type && artifact.media_type !== 'image') continue
    for (const file of artifact.files ?? []) {
      const url = file.url ?? file.file_url
      const mime = file.mime_type ?? file.content_type
      if (typeof url === 'string' && /^https:\/\//.test(url) &&
        (!mime || mime.startsWith('image/'))) images.push(url)
    }
  }
  const waiting = result.fal.phase === 'waiting_for_input'
  const request = waiting && result.pending_inputs?.[0]
  const questions = request?.questions ?? request?.request?.questions ?? []
  const approval = !!request?.accepted_answers?.includes('approve')
  const pending = request && (questions.length || approval) ? {
    response:result.id, id:request.id ?? request.input_request_id, approval, questions
  } : null
  const warning = ['failed','cancelled','incomplete'].includes(result.status) || result.error ? failure(result.error)||'Generation did not finish. Check fal activity before sending again.'
    : waiting && !pending ? 'Unsupported agent question. Start a new chat with a more specific brief.' : ''
  return {text:result.output_text || (images.length ? 'Here is your image.' : 'No image returned.'),
    images, conversation:result.fal.conversation_id, pending, warning}
}

export function handler(run,read=lookup) {
  let used = 0
  function status(env=process.env){
    const limit=Number(env.MAX_LIVE_REQUESTS || 2)
    const enabled=Boolean(env.STUDIO_PASSWORD && env.FAL_KEY && env.ENABLE_LIVE==='true')
    if (hosted(env) && (!configured(env) || !Number.isSafeInteger(limit) || limit < 1))
      return {requiresPassword:true,enabled:false,remaining:0}
    return {
      requiresPassword:Boolean(env.STUDIO_PASSWORD),
      enabled,
      remaining:enabled && Number.isSafeInteger(limit) ? Math.max(0,limit-used) : 0
    }
  }
  async function chat(req, env = process.env) {
    const fail = (error,status) => Response.json({error},{status})
    const type = req.headers.get('content-type') || ''
    let body, photo
    if (type.startsWith('multipart/form-data')) {
      const length = Number(req.headers.get('content-length'))
      if (!Number.isSafeInteger(length) || length < 1 || length > 4*1024*1024+65536)
        return fail('Choose a photo up to 4 MB.',413)
      const form = await req.formData().catch(()=>null)
      try {body = JSON.parse(form?.get('data'))} catch {return fail('Invalid request.',400)}
      photo = form?.get('photo')
      if (!(photo instanceof File) || !photo.size || photo.size > 4*1024*1024)
        return fail('Choose a photo up to 4 MB.',400)
    } else if (type.startsWith('application/json')) {
      body = await req.json().catch(()=>null)
    } else return fail('Send JSON or an image form.',415)
    if (!body || typeof body !== 'object' || 'photo' in body) return fail('Invalid request.',400)
    const {prompt, reference, live, pending} = body
    if (hosted(env) && !env.STUDIO_PASSWORD) return fail('Reviewer login is not configured.',503)
    if (!authorized(body,env)) return fail('Check your login.',401)
    if (photo && (body.login || reference || pending || live !== true))
      return fail('Use one photo in a live edit.',400)
    if (body.login) return Response.json({ready:true})
    if ('recover' in body || 'ticket' in body) {
      if(!status(env).enabled)return fail('Live access is disabled.',403)
      if(body.recover!==true || photo)return fail('Invalid lookup.',400)
      if(body.ticket){
        const {id,signature}=body.ticket
        if(typeof id!=='string'||!id||!matches(signature,sign(id,env)))return fail('Invalid result link.',400)
      }else if(typeof prompt!=='string'||!prompt.trim()||prompt.length>1600)
        return fail('Enter the exact original prompt to recover an image.',400)
      try{
        const result=await read(body,env)
        if(!result)return fail('No match in recent fal history. Check the exact prompt and fal activity.',404)
        return reply(result,env)
      }catch{
        return fail('Could not read fal history. Try Recover result again. No new generation was sent.',502)
      }
    }
    if (live !== undefined && typeof live !== 'boolean') return fail('Invalid generation mode.',400)
    if (!pending && (typeof prompt !== 'string' || !prompt.trim() || prompt.length>1600))
      return fail('Enter a brief up to 1600 characters.',400)
    if (reference && !/^https:\/\/[^\s]+$/.test(reference)) return fail('Use an HTTPS image URL.',400)
    if (!live) return Response.json({text:'Preview sample · No credits used',images:['/sample.svg']})
    if (!status(env).enabled)
      return fail('Live mode requires server credentials and ENABLE_LIVE=true.',403)
    if ((body.conversation !== undefined && typeof body.conversation !== 'string') ||
        (reference && typeof reference !== 'string')) return fail('Invalid edit source.',400)
    const models=photo||reference||body.conversation?editModels:createModels
    if(body.model!==undefined&&!models.some(([id])=>id===body.model))return fail('Choose an available model for this task.',400)
    if(body.ratio!==undefined&&!ratios.includes(body.ratio))return fail('Choose a supported aspect ratio.',400)
    if (photo) {
      try {body.photo = await preparePhoto(photo)}
      catch {return fail('Use a still JPEG, PNG or WebP photo up to 36 megapixels.',400)}
    }
    const limit=status(env).remaining
    if (!limit) return fail('Live request limit reached.',429)
    if (hosted(env)) {
      try {
        if (await usage(env,limit,true) === null) return fail('Live request limit reached.',429)
      } catch {return fail('Cannot verify the shared allowance. No generation sent.',503)}
    } else used++
    try {
      return reply(await run(body, env),env)
    } catch (error) {
      return fail(failure(error)||'Could not confirm the result. Use Recover result before sending another paid request.',502)
    }
  }
  async function publicStatus(env=process.env) {
    const state=status(env)
    if (!hosted(env) || !state.enabled) return state
    try {
      const usedCount=await usage(env,state.remaining,false)
      return {...state,remaining:Math.max(0,state.remaining-usedCount)}
    } catch {return {...state,enabled:false,remaining:0}}
  }
  return Object.assign(chat,{status,publicStatus})
}
export const chat = handler(runAgent)
