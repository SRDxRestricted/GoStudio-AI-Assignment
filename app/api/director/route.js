import {director} from '../../../lib/director.js'

export const runtime='nodejs'
export const maxDuration=45
export async function POST(request){
  return director(request)
}
