import { chat } from '../../../lib/chat.js'
export const runtime = 'nodejs'
export const maxDuration = 120
export function GET() {
  return Response.json(chat.status(), {headers:{'Cache-Control':'no-store'}})
}
export async function POST(request) {
  return chat(request)
}
