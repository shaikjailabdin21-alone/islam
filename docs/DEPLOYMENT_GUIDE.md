# Development and deployment

1. Install Node.js and MongoDB.
2. Copy `backend/.env.example` to `backend/.env` and set a long random JWT secret.
3. Run `npm install` at the root, then `npm install --prefix backend` and `npm install --prefix frontend`.
4. Run `npm run dev` to start API (5000) and web (5173).
5. API health is `http://localhost:5000/api/health`.

For deployment, use HTTPS, set exact `CLIENT_URL`, set `COOKIE_SECURE=true`, select an appropriate SameSite mode, and keep secrets server-side. No production import or AI job should be run until source license/provenance and review policy are configured.
