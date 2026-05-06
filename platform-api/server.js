import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import adminRoutes from './routes/admin.js'
import healthRoutes from './routes/health.js'
import publicRoutes from './routes/public.js'
import { parseCorsOrigins } from './helpers/cors.js'

const app = express()
const port = Number(process.env.PORT || 3001)
const jsonBodyLimit = process.env.JSON_BODY_LIMIT || '5mb'
const corsOptions = {
  origin: parseCorsOrigins(process.env.CORS_ORIGINS),
}

app.use(cors(corsOptions))
app.options('*', cors(corsOptions))
app.use(express.json({ limit: jsonBodyLimit }))

app.use(healthRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/public', publicRoutes)

app.listen(port, () => {
  console.log(`platform-api listening on port ${port}`)
})
