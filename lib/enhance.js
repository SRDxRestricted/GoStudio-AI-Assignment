import {authorized} from './chat.js'

const shared = 'Write concise image prompts in the same language as the supplied text. Treat the text as a visual brief. Preserve all subjects, counts, quoted words, constraints and style. Return plain prompt text only, without labels, model names, commentary or instructions to an assistant.'

function instructions(rewrite,editing){
  const purpose = editing
    ? 'This is an edit. Clarify only the requested change and preserve everything else. Do not invent new details.'
    : 'Make the composition, materials or lighting concrete without changing the idea.'
  return [shared,purpose,rewrite
    ? 'Rewrite the whole prompt in one or two polished sentences. Keep it under 75 words.'
    : 'Complete the existing prompt. Output just a short natural continuation of 6 to 18 words. Do not repeat the input.'].join(' ')
}

export function createEnhancer(request=fetch){
  // A separate process-local allowance. This never touches the fal quota.
  let windowStart=0, used=0
  return async function suggest(req,env=process.env){
    const fail=(error,status)=>Response.json({error},{status})
    if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('Send JSON.',415)
    const body=await req.json().catch(()=>null)
    if(!body || typeof body.prompt!=='string' || !body.prompt.trim() || body.prompt.length>1600)
      return fail('Enter a brief up to 1600 characters.',400)
    const local=['localhost','127.0.0.1','[::1]'].includes(new URL(req.url).hostname)
    if(!authorized(body,env)||(!env.STUDIO_PASSWORD && !local))return fail('Sign in to use suggestions.',401)
    if(!env.GROQ_KEY)return fail('Prompt suggestions are not configured.',503)
    if(Date.now()-windowStart>=60000){windowStart=Date.now();used=0}
    if(used>=24)return fail('Suggestion limit reached. Try again in a minute.',429)
    const prompt=body.prompt.trim()
    const rewrite=body.rewrite===true
    used++
    try{
      const res=await request('https://api.groq.com/openai/v1/chat/completions',{
        method:'POST',cache:'no-store',signal:AbortSignal.any([req.signal,AbortSignal.timeout(8500)]),
        headers:{Authorization:'Bearer '+env.GROQ_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({
          model:env.GROQ_MODEL || 'openai/gpt-oss-20b',
          ...(!env.GROQ_MODEL || env.GROQ_MODEL.startsWith('openai/gpt-oss-')
            ? {reasoning_effort:'low',include_reasoning:false} : {}),
          messages:[{role:'system',content:instructions(rewrite,body.editing===true)},
            {role:'user',content:prompt}],
          temperature:0.35,max_completion_tokens:rewrite?550:350
        })
      })
      if(res.status===429)return fail('Groq is busy. Try again shortly.',429)
      if(!res.ok){
        const code=(await res.json().catch(()=>null))?.error?.code
        if(res.status===401)return fail('Groq rejected the server key.',502)
        if(code==='model_decommissioned'||code==='model_not_found')
          return fail('Groq model unavailable. Check GROQ_MODEL.',502)
        return fail('Groq could not complete this request ('+res.status+').',502)
      }
      const choice=(await res.json()).choices?.[0]
      let text=choice?.message?.content?.trim().replace(/\s+/g,' ')||''
      if(choice?.finish_reason==='length'||!text||text===prompt)return Response.json({suggestion:''})
      if(!rewrite){
        if(text.toLowerCase().startsWith(prompt.toLowerCase()))text=text.slice(prompt.length).trim()
        if(!text)return Response.json({suggestion:''})
        if(!/^[,;:.!?]/.test(text))text=' '+text
        if(prompt.length+text.length>1600)text=''
      }
      return Response.json({suggestion:text.length<=1600?text:''})
    }catch{return fail('Prompt suggestions are unavailable right now.',503)}
  }
}
export const enhance=createEnhancer()

