import {enhance} from '../../../lib/enhance.js'

export const runtime = 'nodejs'
export async function POST(req){
  return enhance(req)
}
