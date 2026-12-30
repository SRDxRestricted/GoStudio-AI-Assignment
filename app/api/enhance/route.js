import {enhance} from '../../../lib/enhance.js'
import {authorized,denied} from '../../../lib/reviewer.js'

export const runtime = 'nodejs'
export async function POST(req){
  if(!authorized(req))return denied()
  return enhance(req)
}
