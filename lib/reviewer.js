import {createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const derive=promisify(scrypt)
export const user='test123'
export const lifetime=8*60*60
export const cookieName='frame-review'
const salt='b2af35c175acdba7e30e11826042d4ff'
const verifier=Buffer.from('3bbedcc688c04d718b24d1e8e20a13c43f01821cef144d7e54f2f1a839881d7c','hex')

export async function validLogin(name,password){
  if(typeof password!=='string'||!password||password.length>128)return false
  const candidate=await derive(password,salt,32)
  return timingSafeEqual(candidate,verifier)&&name===user
}

function sign(payload,env){
  const secret=env.FRAME_SESSION_SECRET||env.FAL_KEY
  if(!secret)return null
  return createHmac('sha256',secret).update('frame-review-v1:'+user+':'+salt+':'+payload).digest('hex')
}

export function issue(env=process.env){
  const payload=(Date.now()+lifetime*1000)+'.'+randomBytes(16).toString('hex')
  const signature=sign(payload,env)
  return signature?payload+'.'+signature:null
}

export function authorized(request,env=process.env){
  const value=request.cookies.get(cookieName)?.value
  if(!value||!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value))return false
  const [expires,nonce,mac]=value.split('.')
  if(Number(expires)<=Date.now())return false
  const expected=sign(expires+'.'+nonce,env)
  return !!expected&&timingSafeEqual(Buffer.from(mac),Buffer.from(expected))
}

export function denied(){
  return Response.json({error:'Sign in to Frame to continue.'},{status:401,headers:{'Cache-Control':'no-store'}})
}
