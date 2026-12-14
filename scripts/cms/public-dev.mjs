// Starts the public view against the isolated local Supabase project only.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const api = 'http://127.0.0.1:58421'
const env = Object.fromEntries(execFileSync('supabase', ['status', '-o', 'env'], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
}).split('\n').map(line => line.match(/^(\w+)="(.*)"$/)?.slice(1)).filter(Boolean))
if (env.API_URL !== api || !env.ANON_KEY || existsSync('supabase/.temp/project-ref') ||
    JSON.parse(readFileSync('supabase/config.jsonc', 'utf8')).project_id !== 'august-bistro-stage1') throw Error('Lokalt Supabase-projekt krävs.')

// Only the anonymous key reaches the web server.
spawn('npx', ['astro', 'dev', '--config', 'astro.live.config.mjs', '--host', '127.0.0.1', '--port', '58440'], {
  stdio: 'inherit', env: { ...process.env, SUPABASE_URL: api, SUPABASE_ANON_KEY: env.ANON_KEY },
}).on('exit', code => process.exit(code ?? 1))
