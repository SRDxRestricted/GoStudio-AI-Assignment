import {createFalClient} from '@fal-ai/client'
import {unpack} from '../lib/chat.js'

const options = {timeoutMs: 10000}

async function* history(list) {
  let cursor
  for (let page = 0; page < 3; page++) {
    const result = await list({...options, limit: 20, cursor})
    yield* result.data
    cursor = result.next_cursor
    if (!cursor) return
  }
}

function brief(item) {
  const text = typeof item.input === 'string' ? item.input :
    (item.input ?? []).flatMap(m => m.content ?? [])
      .filter(p => p.type === 'input_text').map(p => p.text).join(' ')
  return text.toLowerCase().replace(/[^a-z]+/g, ' ').trim()
}

const approved = new Set(['fal-ai/flux/schnell', 'fal-ai/flux/dev',
  'google/nano-banana-2.1', 'openai/gpt-image-2',
  'google/nano-banana-2.1/edit', 'openai/gpt-image-2/edit'])

export async function posterModels(agent) {
  const id = await findPoster(agent, true)
  if (!id) return {verified:false, message:'No matching two-turn poster conversation.'}
  const summary = await agent.conversations.generationSummary(id, options)
  const models = summary.models.map(({endpointId, count}) =>
    ({endpointId, count, listed:approved.has(endpointId)}))
  const complete = summary.totalCount === 2 && summary.counts.image === 2 &&
    models.reduce((n,m) => n + m.count, 0) === 2
  return {models, total:summary.totalCount, complete,
    expectedPair:complete && models.length === 2 &&
      ['fal-ai/flux/schnell','google/nano-banana-2.1/edit'].every(
        id => models.some(m => m.endpointId === id && m.count === 1))}
}

export function posterLinks(agent) {
  return findPoster(agent, false)
}

async function findPoster(agent, modelsOnly) {
  const chats = agent.conversations
  for await (const chat of history(opts => chats.list(opts))) {
    const items = []
    for await (const item of history(opts => chats.items.list(chat.id, opts))) items.push(item)
    items.sort((a,b) => a.sequence_number - b.sequence_number)
    const inputs = items.filter(i => i.type === 'input')
    if (inputs.length !== 2 ||
        !brief(inputs[0]).endsWith('one minimalist coastal poster with a red sun') ||
        !brief(inputs[1]).endsWith('change only the sun to gold')) continue
    if (modelsOnly) return chat.id
    const urls = []
    for (const input of inputs) {
      const index = items.indexOf(input)
      const end = input === inputs[0] ? items.indexOf(inputs[1]) : items.length
      const outputs = items.slice(index + 1, end).filter(i => i.type === 'output')
      const id = input.response_id ?? outputs.find(i => i.response_id)?.response_id
      const result = id ? await agent.responses.retrieve(id, options) :
        {fal: {}, artifacts: outputs.map(i => i.item).filter(i => i.type === 'fal.artifact')}
      const [url] = unpack(result).images
      if (url) urls.push(url)
    }
    if (urls.length === 2 && urls[0] !== urls[1]) return urls
  }
  return modelsOnly ? null : []
}

if (import.meta.main) {
  try {
    if (!process.env.FAL_KEY) throw Error()
    const {agent} = createFalClient({credentials: process.env.FAL_KEY, retry: {maxRetries: 0}})
    if (process.argv.includes('--models')) {
      console.log(JSON.stringify(await posterModels(agent), null, 2))
    } else {
      const [original, edit] = await posterLinks(agent)
      if (original) console.log('Original poster\n' + original + '\n\nEdited poster\n' + edit)
      else console.log('No matching pair of poster links found in recent fal history.')
    }
  } catch (error) {
    console.error('Could not read fal history.', error.status ?? error.cause?.cause?.code ?? 'Check key and network.')
    process.exitCode = 1
  }
}
