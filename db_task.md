Goal
Move the current DigitalOcean backend into the repository so development can happen locally, while the droplet simply runs the repo version.

Current situation

- Backend exists on droplet at: /opt/platform-api
- Stack: Node.js + Express + pg
- DB: PostgreSQL running on droplet
- API managed by PM2
- Nginx reverse proxy forwards traffic to port 3001
- Environment variables currently live in /opt/platform-api/.env

We want
Local development first → push → deploy on droplet.

Tasks

1. Create backend folder in repo
   Create a new folder in the repo root:

/platform-api

Structure should become:

repo-root
/platform-api
server.js
db.js
package.json
package-lock.json
routes/
helpers/
.env.example

Do NOT refactor logic. Just move the backend into the repo.

2. Extract environment variables
   Create:

platform-api/.env.example

Contents should include placeholders for:

PORT=3001

PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=platform
PGUSER=platform_app
PGPASSWORD=changeme

CORS_ORIGINS=http://localhost:5174,http://localhost:5173

Remove any real credentials.

3. Ensure dotenv loads correctly
   server.js must load dotenv at startup:

import 'dotenv/config'

Do not change module system or package.json type.

4. Verify DB connection code
   db.js should read env vars like:

const pool = new Pool({
host: process.env.PGHOST,
port: Number(process.env.PGPORT),
database: process.env.PGDATABASE,
user: process.env.PGUSER,
password: process.env.PGPASSWORD
})

No hardcoded credentials.

5. Local development script
   Ensure package.json contains:

"scripts": {
"start": "node server.js",
"dev": "node server.js"
}

No nodemon required unless explicitly added.

6. Verify health route
   The API must expose:

GET /health

Expected response:

{
"ok": true,
"db": true
}

7. Confirm item endpoint
   Endpoint must exist:

GET /api/public/:tenant/items

Should return tenant-scoped rows from public.items joined to categories.

8. Do NOT modify nginx
   Nginx config stays on droplet only.

9. Do NOT modify PM2 setup yet
   Droplet continues running current service.

10. Output
    Codex should return:

- the final folder structure
- any files created or modified
- confirmation that the API can run locally with:

npm install
npm run start
