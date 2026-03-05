import { Router } from 'express'
import { checkDbConnection } from '../db.js'

const router = Router()

router.get('/health', async (_req, res) => {
  try {
    const db = await checkDbConnection()
    res.json({ ok: true, db })
  } catch (err) {
    console.error('Health check failed', err)
    res.status(500).json({ ok: true, db: false })
  }
})

export default router
