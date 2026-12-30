import {NextResponse} from 'next/server'
import {authorized,cookieName,denied,issue,lifetime,user,validLogin} from '../../../lib/reviewer.js'

const headers={'Cache-Control':'private, no-store'}

export function GET(request){
  return NextResponse.json({user:authorized(request)?user:null},{headers})
}

export async function POST(request){
  if(!request.headers.get('content-type')?.startsWith('application/json')||
    request.headers.get('sec-fetch-site')==='cross-site')return denied()
  const data=await request.json().catch(()=>null)
  const logout=data?.logout===true
  if(!logout&&!await validLogin(data?.user,data?.password))return denied()
  const token=logout?'':issue()
  if(token===null)return NextResponse.json({error:'Session signing is unavailable.'},{status:503,headers})
  const response=NextResponse.json({user:logout?null:user},{headers})
  response.cookies.set(cookieName,token,{path:'/',httpOnly:true,sameSite:'lax',
    secure:request.nextUrl.protocol==='https:'||!!process.env.VERCEL,maxAge:logout?0:lifetime})
  return response
}
