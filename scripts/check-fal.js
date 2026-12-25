import {createFalClient} from '@fal-ai/client'
import {unpack} from '../lib/chat.js'

const brief = 'One minimalist coastal poster with a red sun.'
const options = {timeoutMs: 10000}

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

export async function check(key) {
  if (!key) throw Error('Missing key')
  const {agent} = createFalClient({credentials: key, retry: {maxRetries: 0}})
  const chats = await agent.conversations.list({...options, limit: 5})
  for (const chat of chats.data) {
    const items = await agent.conversations.items.list(chat.id, {...options, limit: 20})
    const match = items.data.find(item => item.type === 'input' &&
      typeof item.input === 'string' && item.input.endsWith('User brief: ' + brief))
    if (match) return summary(await agent.responses.retrieve(match.response_id, options))
  }
  return {message: 'No matching poster request found in the five conversations checked.'}
}

if (import.meta.main) {
  try {
    console.log(await check(process.env.FAL_KEY))
  } catch (error) {
    console.error('Read-only lookup failed.', !process.env.FAL_KEY ? 'Missing FAL_KEY' :
      error.status ?? error.cause?.cause?.code ?? 'Check network and key permissions.')
    process.exitCode = 1
  }
}
