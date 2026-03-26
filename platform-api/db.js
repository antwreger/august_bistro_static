import { Pool } from 'pg'

const pool = new Pool({
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT),
  database: process.env.PGDATABASE,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
})

export async function checkDbConnection() {
  const client = await pool.connect()

  try {
    await client.query('SELECT 1')
    return true
  } finally {
    client.release()
  }
}

export default pool
