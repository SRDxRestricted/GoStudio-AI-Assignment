import { chat } from '../../../lib/chat.js'
export const runtime = 'nodejs'
export const maxDuration = 120
import {authorized,denied} from '../../../lib/reviewer.js'
export function GET(request) {
  if(!authorized(request))return denied()
  return Response.json(chat.status(), {headers:{'Cache-Control':'no-store'}})
}
export async function POST(request) {
  if(!authorized(request))return denied()
  return chat(request)
}
