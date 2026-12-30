import {director} from '../../../lib/director.js'
import {authorized,denied} from '../../../lib/reviewer.js'

export const runtime='nodejs'
export const maxDuration=45
export async function POST(request){
  if(!authorized(request))return denied()
  return director(request)
}
