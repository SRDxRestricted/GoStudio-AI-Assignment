import { timingSafeEqual } from 'node:crypto'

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

export async function runAgent({prompt, conversation, reference, pending, answers, photo}, env) {
  const {createFalClient} = await import('@fal-ai/client')
  const {agent,storage} = createFalClient({credentials:env.FAL_KEY, retry:{maxRetries:0}})
  if (photo) reference = await storage.upload(photo, {lifecycle:{expiresIn:'1h'}})
  const options = {timeoutMs: 100000}
  if (pending) {
    const answer = pending.approval
      ? {kind:'approval',decision:answers === 'approve' ? 'approve' : 'reject'}
      : {kind:'answers',answers}
    await agent.responses.answer(pending.response, {input_request_id:pending.id,answer}, options)
    let last
    for await (const snapshot of agent.responses.stream(pending.response, options)) last = snapshot
    return last
  }
  const editing = Boolean(reference || conversation)
  // The SDK has a text-to-image setting but no separate image-edit task.
  const instruction = editing
    ? 'Please edit this image with google/nano-banana-2.1/edit. ' + prompt
    : 'Please create one image. ' + prompt
  const input = reference ? [{role:'user',content:[
    {type:'input_text',text:instruction},{type:'input_image',image_url:reference}
  ]}] : instruction
  const request = {input}
  if (conversation) request.conversation = conversation
  if (!editing) {
    request.fal = {generation_settings_overrides: {
      preferredModels: {'text-to-image': 'fal-ai/flux/schnell'}
    }}
  }
  return agent.run(request,options)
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
  const warning = result.status === 'failed' || result.error ? 'Generation failed. Check model access and credit before trying again.'
    : waiting && !pending ? 'Unsupported agent question. Start a new chat with a more specific brief.' : ''
  return {text:result.output_text || (images.length ? 'Here is your image.' : 'No image returned.'),
    images, conversation:result.fal.conversation_id, pending, warning}
}

export function handler(run) {
  let used = 0
  function status(env=process.env){
    const limit=Number(env.MAX_LIVE_REQUESTS || 2)
    const enabled=Boolean(env.STUDIO_PASSWORD && env.FAL_KEY && env.ENABLE_LIVE==='true')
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
    if (!authorized(body,env)) return fail('Check your login.',401)
    if (photo && (body.login || reference || pending || live !== true))
      return fail('Use one photo in a live edit.',400)
    if (body.login) return Response.json({ready:true})
    if (live !== undefined && typeof live !== 'boolean') return fail('Invalid generation mode.',400)
    if (!pending && (typeof prompt !== 'string' || !prompt.trim() || prompt.length>1600))
      return fail('Enter a brief up to 1600 characters.',400)
    if (reference && !/^https:\/\/[^\s]+$/.test(reference)) return fail('Use an HTTPS image URL.',400)
    if (!live) return Response.json({text:'Preview sample · No credits used',images:['/sample.svg']})
    if (!status(env).enabled)
      return fail('Live mode requires server credentials and ENABLE_LIVE=true.',403)
    if (photo) {
      try {body.photo = await preparePhoto(photo)}
      catch {return fail('Use a still JPEG, PNG or WebP photo up to 36 megapixels.',400)}
    }
    if (!status(env).remaining) return fail('Session limit reached. Check credit first.',429)
    used++
    try {
      return Response.json(unpack(await run(body, env)))
    } catch {
      return fail('Could not confirm the result. Check fal activity before resending to avoid a duplicate charge.',502)
    }
  }
  return Object.assign(chat,{status})
}
export const chat = handler(runAgent)
