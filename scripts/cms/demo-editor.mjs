// Run by the account owner, in a terminal: connects an authenticator app to a demo editor account.
// The password is typed here and sent only to the demo project. Nothing is written to disk.
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

const ref = 'rufidueifigbjgqwladh'
const base = process.env.DEMO_AUTH_URL?.startsWith('http://127.0.0.1:') ? process.env.DEMO_AUTH_URL : `https://${ref}.supabase.co`
const listed = () => JSON.parse(execFileSync('supabase', ['projects', 'api-keys', '--project-ref', ref, '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
// The CLI prints a plain array in a terminal and { keys } when run by an agent.
const keys = value => Array.isArray(value) ? value : value.keys
const anon = process.env.DEMO_AUTH_URL ? 'test' : keys(listed()).find(key => key.name === 'anon').api_key

let hidden = false
const output = new Writable({ write(chunk, encoding, done) { if (!hidden) process.stdout.write(chunk, encoding); done() } })
const terminal = createInterface({ input: process.stdin, output, terminal: true })
async function ask(question, secret) {
  // Readline clears the line before its own prompt, so give it the question to show.
  if (secret) process.stdout.write(question)
  hidden = !!secret
  const answer = await terminal.question(secret ? '' : question)
  hidden = false
  if (secret) process.stdout.write('\n')
  return answer.trim()
}

async function call(path, token, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + '/auth/v1' + path, { method, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { apikey: anon, authorization: 'Bearer ' + (token || anon), 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const value = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(value.msg || value.error_description || 'Anropet misslyckades (' + response.status + ').')
  return value
}

try {
  const email = await ask('E-post: ')
  const password = await ask('Lösenord (syns inte): ', true)
  const session = await call('/token?grant_type=password', null, { email, password })
  const factors = session.user.factors || []
  if (factors.some(factor => factor.status === 'verified')) {
    console.log('\nKontot har redan en autentiseringsapp. Inget att göra.')
  } else {
    for (const factor of factors) await call('/factors/' + factor.id, session.access_token, undefined, 'DELETE')
    const factor = await call('/factors', session.access_token, { factor_type: 'totp', friendly_name: 'August demo' })
    console.log('\nLägg till ett konto i autentiseringsappen med denna nyckel (tidsbaserad):\n\n  ' + factor.totp.secret + '\n')
    const code = await ask('Sexsiffrig kod från appen: ')
    const challenge = await call('/factors/' + factor.id + '/challenge', session.access_token, {})
    await call('/factors/' + factor.id + '/verify', session.access_token, { challenge_id: challenge.id, code })
    console.log('\nKlart. Autentiseringsappen är kopplad.')
  }
} catch (error) {
  console.error('\nDet gick inte: ' + error.message)
  process.exitCode = 1
} finally {
  terminal.close()
}
