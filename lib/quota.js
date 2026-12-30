import {createHash} from 'node:crypto'

export function hosted(env) {
  return env.NODE_ENV === 'production' || Boolean(env.VERCEL)
}

// Pin the credential whose endpoint restrictions the operator verified at fal.
export function configured(env) {
  return Boolean(env.FAL_KEY && env.UPSTASH_REDIS_REST_TOKEN &&
    /^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(env.UPSTASH_REDIS_REST_URL) &&
    createHash('sha256').update(env.FAL_KEY).digest('hex') === env.FAL_RESTRICTED_KEY_SHA256)
}

// Initialize externally. A missing or evicted counter must never replenish credit.
const script = `
local used = tonumber(redis.call('GET', KEYS[1]))
if not used or used < 0 or used ~= math.floor(used) then return -1 end
if ARGV[2] == '1' then
  if used >= tonumber(ARGV[1]) then return -2 end
  used = redis.call('INCR', KEYS[1])
end
return used`

export async function usage(env, limit, reserve) {
  const response = await fetch(env.UPSTASH_REDIS_REST_URL, {
    method:'POST', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(4000),
    headers:{Authorization:'Bearer '+env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify(['EVAL',script,'1','frame:live:used',String(limit),reserve?'1':'0'])
  })
  if (!response.ok) throw Error('Quota unavailable')
  const {result,error} = await response.json()
  if (!error && reserve && result === -2) return null
  if (error || !Number.isSafeInteger(result) || result < (reserve?1:0))
    throw Error('Invalid quota')
  return result
}
