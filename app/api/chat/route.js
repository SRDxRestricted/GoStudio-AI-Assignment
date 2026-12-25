import { chat } from '../../../lib/chat.js'
export const runtime = 'nodejs'
export const maxDuration = 120
export async function POST(request) {
  return chat(request)
}
