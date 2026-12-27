# RonVick Gas - setup

1. In `backend/`, copy `.env.example` to `.env` (or open your existing `.env`) and make sure it has your DB_* values and a line:
   `JWT_SECRET=<long random text>`
   Generate one with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   (A missing JWT_SECRET is why login and sign-up were failing.)
2. `cd backend && npm install`
3. `npm run db:init`     (creates/updates the tables, safe to repeat)
4. `npm run db:seed`     (adds the 19 products, safe to repeat)
5. `npm run admin:create -- --email you@example.com --name "Your Name" --password "at-least-8-chars"`
6. `npm start`, then open http://localhost:5000

Admin area: http://localhost:5000/admin/ (log in with the admin account).
