import test from 'node:test'
import assert from 'node:assert/strict'
import {authorized,issue,validLogin,user} from '../lib/reviewer.js'
import {GET,POST} from '../app/api/chat/route.js'
import {POST as director} from '../app/api/director/route.js'
import {POST as enhance} from '../app/api/enhance/route.js'

const request=value=>({cookies:{get:()=>({value})}})
test('guest calls stop before reaching any provider',async()=>{
  for(const route of [GET,POST,director,enhance]){
    assert.equal((await route(request(undefined))).status,401)
  }
})
test('reviewer sessions require a signing key and reject modified tokens',async()=>{
  const env={FRAME_SESSION_SECRET:'test only'}
  assert.equal(issue({}),null)
  const token=issue(env)
  assert.ok(authorized(request(token),env))
  assert.equal(authorized(request(token),{FRAME_SESSION_SECRET:'changed'}),false)
  assert.equal(authorized(request(token.slice(0,-1)+(token.endsWith('a')?'b':'a')),env),false)
  assert.equal(await validLogin(user,'wrong'),false)
})
