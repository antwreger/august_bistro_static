import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import healthRoutes from './routes/health.js'
import publicRoutes from './routes/public.js'
import { parseCorsOrigins } from './helpers/cors.js'

const app = express()
const port = Number(process.env.PORT || 3001)
const corsOptions = {
  origin: parseCorsOrigins(process.env.CORS_ORIGINS),
}

app.use(cors(corsOptions))
app.options('*', cors(corsOptions))
app.use(express.json())

app.use(healthRoutes)
app.use('/api/public', publicRoutes)

app.listen(port, () => {
  console.log(`platform-api listening on port ${port}`)
})
