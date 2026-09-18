import 'dotenv/config'
import compression from 'compression'
import cors from 'cors'
import express from 'express'
import adminRoutes from './routes/admin.js'
import healthRoutes from './routes/health.js'
import publicRoutes from './routes/public.js'
import { parseCorsOrigins } from './helpers/cors.js'

const app = express()
const port = Number(process.env.PORT || 3001)
const jsonBodyLimit = process.env.JSON_BODY_LIMIT || '5mb'
const allowedCorsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS)
const corsOptions = {
  origin(origin, callback) {
    if (!origin) {
      return callback(null, false)
    }

    if (allowedCorsOrigins.includes(origin)) {
      return callback(null, origin)
    }

    return callback(null, false)
  },
  credentials: true,
}

// Configure the actual proxy IPs/subnets; never trust arbitrary forwarding headers.
app.set('trust proxy', process.env.TRUST_PROXY?.split(',').map(value => value.trim()).filter(Boolean) || false)
app.use(compression())
app.use(cors(corsOptions))
app.options('*', cors(corsOptions))
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Referrer-Policy', 'no-referrer')
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  return next()
})
app.use(express.json({ limit: jsonBodyLimit }))

app.use(healthRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/public', publicRoutes)

app.listen(port, () => {
  console.log(`platform-api listening on port ${port}`)
})
