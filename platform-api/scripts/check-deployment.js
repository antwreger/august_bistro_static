import 'dotenv/config'
import { Pool } from 'pg'

// Read-only preflight. Never import auth helpers: some bootstrap account rows.
const failures = []
const fail = message => { failures.push(message); console.error(`FAIL ${message}`) }
const placeholder = value => !value || /replace-with|your[_-]|example\.com/i.test(value)
const required = ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'ADMIN_USER', 'ADMIN_PASS', 'ADMIN_EMAIL', 'ADMIN_SESSION_SECRET', 'CORS_ORIGINS', 'RESEND_API_KEY', 'BOOKING_FROM_EMAIL', 'BOOKING_ADMIN_EMAIL', 'ADMIN_RESET_LINK_BASE_URL', 'DIRECTADMIN_API_URL', 'DIRECTADMIN_USERNAME', 'DIRECTADMIN_LOGIN_KEY', 'DIRECTADMIN_UPLOAD_ROOT_DIR', 'DIRECTADMIN_PUBLIC_BASE_URL']
for (const name of required) if (placeholder(process.env[name])) fail(`${name} is missing or a placeholder`)
if ((process.env.ADMIN_SESSION_SECRET || '').length < 32) fail('ADMIN_SESSION_SECRET must be at least 32 characters')
const origins = (process.env.CORS_ORIGINS || '').split(',').map(value => value.trim())
for (const origin of ['https://augustbistro.se', 'https://www.augustbistro.se']) {
  if (!origins.includes(origin)) fail(`CORS_ORIGINS must include ${origin}`)
}
for (const name of ['DIRECTADMIN_API_URL', 'DIRECTADMIN_PUBLIC_BASE_URL', 'ADMIN_RESET_LINK_BASE_URL']) {
  try { if (new URL(process.env[name]).protocol !== 'https:') fail(`${name} must use HTTPS`) } catch { fail(`${name} must be a valid URL`) }
}
if (!process.env.TRUST_PROXY) console.warn('REVIEW TRUST_PROXY is unset: verify proxy topology before release')
const tenant = process.argv.find(value => value.startsWith('--tenant='))?.slice(9)
if (!tenant) fail('Pass --tenant=a3d_dev (or the intended production tenant)')
const columns = {
  tenants: ['id', 'slug', 'name', 'active'],
  categories: ['tenant_id', 'id', 'name', 'slug', 'sort_order', 'created_at', 'updated_at'],
  items: ['tenant_id', 'id', 'category_id', 'name', 'description', 'price_text', 'is_active', 'sort_order', 'metadata', 'created_at', 'updated_at'],
  tenant_content: ['tenant_id', 'key', 'value', 'created_at', 'updated_at'],
  admin_auth: ['id', 'username', 'password_hash', 'token_version', 'tenant_id', 'account_type', 'admin_email', 'reset_token_hash', 'reset_token_expires_at', 'reset_token_used_at', 'created_at', 'updated_at'],
}
// Fail before attempting network access if configuration is incomplete.
if (failures.length) process.exitCode = 1
else {
  const pool = new Pool({ connectionTimeoutMillis: 8000, query_timeout: 8000, max: 1 })
  let client
  try {
    client = await pool.connect()
    await client.query('BEGIN READ ONLY')
    await client.query("SET LOCAL statement_timeout = '8s'")
    const schema = await client.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'")
    for (const [table, names] of Object.entries(columns)) {
      const present = schema.rows.filter(row => row.table_name === table).map(row => row.column_name)
      for (const name of names) if (!present.includes(name)) fail(`Missing public.${table}.${name}: review migrations`)
      if (present.length) {
        for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
          const result = await client.query('SELECT has_table_privilege(current_user, $1, $2) AS allowed', [`public.${table}`, privilege])
          if (!result.rows[0].allowed) fail(`Database role lacks ${privilege} on public.${table}`)
        }
      }
    }
    if (!failures.length) {
      const result = await client.query('SELECT id, active FROM public.tenants WHERE slug = $1', [tenant])
      const row = result.rows[0]
      if (!row?.active) fail('Expected production tenant is missing or inactive')
      else {
        const admins = await client.query("SELECT count(*)::int AS count FROM public.admin_auth WHERE tenant_id = $1 AND account_type = 'tenant'", [row.id])
        if (!admins.rows[0].count) fail('No DB-backed tenant admin exists for the production tenant')
        const content = await client.query('SELECT key, jsonb_typeof(value) AS type FROM public.tenant_content WHERE tenant_id = $1', [row.id])
        for (const key of ['menu', 'news', 'tastings']) {
          if (!content.rows.some(item => item.key === key && item.type === 'array')) fail(`Production ${key} content is missing or not an array`)
        }
        if (!content.rows.some(item => item.key === 'hours' && item.type === 'object')) fail('Production hours content is missing or not an object')
      }
    }
    await client.query('ROLLBACK')
    console.log('Database inspection completed in a read-only transaction; no data changed.')
  } catch (error) {
    // Avoid exposing connection strings, usernames or provider messages.
    fail(`Database inspection failed (${error.code || 'connection/query error'})`)
  } finally {
    client?.release()
    await pool.end()
  }
  process.exitCode = failures.length ? 1 : 0
  if (!failures.length) console.log('PASS configuration/schema preflight. Staging auth, email and upload tests remain required.')
}
