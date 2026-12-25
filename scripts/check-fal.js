import {createFalClient} from '@fal-ai/client'
import {unpack} from '../lib/chat.js'

const brief = 'one minimalist coastal poster with a red sun'
const options = {timeoutMs: 10000}

function matchesPoster(input) {
  const text = typeof input === 'string' ? input : Array.isArray(input)
    ? input.flatMap(message => message.content ?? [])
      .filter(part => part.type === 'input_text').map(part => part.text).join(' ')
    : ''
  return text.toLowerCase().replace(/[^a-z]+/g, ' ').trim().includes(brief)
}

async function* pages(list, limit, maxPages, stats) {
  let cursor
  for (let i = 0; i < maxPages; i++) {
    const page = await list({...options, limit, cursor})
    yield page.data
    if (!page.next_cursor) return
    cursor = page.next_cursor
  }
  stats.truncated = true
}

export function summary(response) {
  const result = unpack(response)
  const operations = response.output.filter(item => item.type === 'fal.operation')
  const code = response.error?.code ?? response.fal.pending_submission?.error?.code ??
    operations.find(op => op.error)?.error.code
  return {
    status: response.status, phase: response.fal.phase,
    errorCode: /^[a-z0-9_.-]{1,64}$/i.test(code ?? '') ? code : null,
    pending: response.pending_inputs.map(item => item.kind),
    operations: operations.map(op => op.status),
    artifacts: response.artifacts.length, finalArtifacts: response.final_artifacts.length,
    imageFiles: result.images.length, hasText: Boolean(response.output_text),
    settledUSD: response.usage?.cost?.settled ?? null
  }
}

function inspect(response, key) {
  const report = summary(response)
  const parts = response.output.filter(item => item.type === 'message').flatMap(item => item.content)
  const plans = parts.filter(part => part.type === 'fal.block' && part.kind === 'plan')
  const reply = (response.output_text || plans.map(plan => plan.fallback_text).join(' '))
    .replaceAll(key, '[redacted]')
    .replace(/(?:https?:\/\/|data:)\S+/gi, '[link]')
    .replace(/\S+@\S+\.\S+/g, '[email]')
    .replace(/\b(?:bearer\s+|(?:fal_key|api[_ -]?key|password|token)\s*[:=]\s*)\S+/gi, '[redacted]')
    .replace(/[a-z0-9_+-]{24,}/gi, '[redacted]')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .trim().slice(0, 1000)
  return {...report, planCount: plans.length, reply}
}

export async function check(key, {showReply = false} = {}) {
  if (!key) throw Error('Missing key')
  const {agent} = createFalClient({credentials: key, retry: {maxRetries: 0}})
  async function report(id) {
    const response = await agent.responses.retrieve(id, options)
    return showReply ? inspect(response, key) : summary(response)
  }
  const stats = {conversations: 0, inputs: 0, structured: 0, matchesWithoutId: 0, truncated: false}
  const conversations = agent.conversations
  for await (const chats of pages(opts => conversations.list(opts), 10, 3, stats)) {
    for (const chat of chats) {
      stats.conversations++
      const list = opts => conversations.items.list(chat.id, opts)
      const items = []
      const local = {truncated: false}
      for await (const batch of pages(list, 50, 3, local)) {
        items.push(...batch)
        for (const item of batch) {
          if (item.type !== 'input') continue
          stats.inputs++
          if (Array.isArray(item.input)) stats.structured++
          if (!matchesPoster(item.input)) continue
          if (item.response_id) return report(item.response_id)
          stats.matchesWithoutId++
        }
      }
      stats.truncated ||= local.truncated
      // Associate an unlinked input only when the entire thread has one unambiguous turn.
      const inputs = items.filter(item => item.type === 'input')
      if (!local.truncated && inputs.length === 1 && matchesPoster(inputs[0].input)) {
        const ids = new Set(items.map(item => item.response_id).filter(Boolean))
        if (ids.size === 1) return report([...ids][0])
      }
    }
  }
  return {...stats, message: !stats.conversations ? 'No conversations visible to this key.'
    : stats.matchesWithoutId ? 'Poster found without a unique response ID.'
    : 'Poster prompt not found in the visible inputs checked.'}
}

if (import.meta.main) {
  try {
    console.log(await check(process.env.FAL_KEY, {showReply: process.argv.includes('--reply')}))
  } catch (error) {
    console.error('Read-only lookup failed.', !process.env.FAL_KEY ? 'Missing FAL_KEY' :
      error.status ?? error.cause?.cause?.code ?? 'Check network and key permissions.')
    process.exitCode = 1
  }
}
