import { chat } from '../../../lib/chat.js'
export const runtime = 'nodejs'
export const maxDuration = 120
export async function GET() {
  return Response.json(await chat.publicStatus(), {headers:{'Cache-Control':'no-store'}})
}
export async function POST(request) {
  return chat(request)
}
