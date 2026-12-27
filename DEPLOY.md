# Putting RonVick Gas online

## Read this first: replace your old code

Your computer and your GitHub repository still contain the OLD version of the project.
That is why `db:init` was missing, why `passwords:hash` crashed, and why nothing worked online.
This package is the complete, fixed version. Replace the old files with it (Step 5), then do the rest.

Three pieces, each hosted separately:

| Piece | Host | What it holds |
|---|---|---|
| Website (frontend folder) | Netlify (already there) | pages, CSS, JS, images |
| API (backend folder) | Render (Web Service) | the Node/Express server |
| Database | Neon (PostgreSQL) | users, products, orders... |

Free-plan limits change, so check each site's pricing page before you promise anything to the client.
Free API services usually "go to sleep" after some idle minutes and take about a minute to wake up.
Open the site once before a demo, or use a paid plan for the real launch.

---------------------------------------------------------------------

## Step 1. Create the online database (Neon)

1. Sign up at neon.tech, create a project, and copy the **connection string**.
   It looks like `postgresql://user:password@ep-xxxx.neon.tech/neondb?sslmode=require`
2. Keep it private. Treat it like a password.

## Step 2. Move your data into it

**A. Starting fresh** (no data you must keep). In the `backend` folder, using Git Bash:

    DATABASE_URL="PASTE_CONNECTION_STRING" npm run db:init
    DATABASE_URL="PASTE_CONNECTION_STRING" npm run db:seed
    DATABASE_URL="PASTE_CONNECTION_STRING" npm run admin:create -- --email you@example.com --name "Your Name" --password "at-least-8-chars"

**B. Keep your existing users and data.**

    pg_dump -U postgres -d YOUR_LOCAL_DATABASE_NAME --no-owner --no-acl -f ronvick_backup.sql
    psql "PASTE_CONNECTION_STRING" -f ronvick_backup.sql

Then add the tables/columns that are missing, and secure any plain-text passwords:

    DATABASE_URL="PASTE_CONNECTION_STRING" npm run db:init
    DATABASE_URL="PASTE_CONNECTION_STRING" npm run passwords:hash

(`pg_dump` and `psql` come with PostgreSQL; if Git Bash can't find them, add the PostgreSQL `bin` folder to PATH.)

## Step 3. Put the API online (Render)

1. render.com -> New -> **Web Service** -> connect your GitHub repo.
2. Settings:
   - Root Directory: `backend`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
3. Environment variables:

   | Name | Value |
   |---|---|
   | NODE_ENV | production |
   | SERVE_FRONTEND | false |
   | DATABASE_URL | your Neon connection string |
   | JWT_SECRET | a long random value (see below) |
   | CORS_ORIGIN | your Netlify address, e.g. https://ronvickgas.netlify.app (no slash at the end; separate several with commas) |

   Make a JWT_SECRET with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
4. Deploy. Open `https://YOUR-SERVICE.onrender.com/api/health`. You should see `{"status":"ok"}`.
   Then `https://YOUR-SERVICE.onrender.com/api/products` should list products.

## Step 4. Point the website at the API

Open `frontend/assets/js/config.js` and set:

    export const PRODUCTION_API_URL = "https://YOUR-SERVICE.onrender.com/api";

(it must end in `/api`). Local development is unaffected.

## Step 5. Replace the old code and push to GitHub (Netlify redeploys by itself)

In Git Bash, inside your project folder (the one with the `.git` folder):

    cp backend/.env ~/ronvick-env-backup      # keep your own local settings
    rm -rf backend frontend                   # remove the OLD code completely

Now copy the `backend` and `frontend` folders, `netlify.toml`, `.gitignore`, `DEPLOY.md` and `SETUP.md`
from this package into the project folder (Windows Explorer copy and paste is fine).
Put your `.env` back into `backend/` (copy it from `~/ronvick-env-backup`), then:

    cd backend && npm install && cd ..
    git add -A
    git commit -m "Production setup: working auth, cart, orders, admin, deploy config"
    git push

`netlify.toml` tells Netlify to publish the `frontend` folder with no build step.
NEVER commit `backend/.env`. The included `.gitignore` blocks it. Your repo is public, so anything committed is visible to everyone.

## Step 6. Check it live

1. Open your Netlify address: products appear.
2. Sign up and log in; add to cart; place a test order.
3. Log in as admin and open `/admin/`.

## If something fails

- **Products don't load:** open the browser console (F12). A message mentioning CORS means CORS_ORIGIN on Render doesn't exactly match your Netlify address. If requests go to your Netlify address instead of onrender.com, `config.js` wasn't updated or pushed.
- **First request is slow:** the free API is waking up.
- **Login says "Cannot reach the server":** the API is asleep, down, or `config.js` has the wrong address.
- **"self-signed certificate" in the Render logs:** your database host uses a self-signed certificate. Add `DB_SSL_INSECURE=true` on Render. (Neon does not need it.)
- **Health check:** `https://YOUR-SERVICE.onrender.com/api/health` should say `"database":"connected"`. If it says `unreachable`, the `DATABASE_URL` on Render is wrong or the database is asleep; reload once.
- **500 errors:** read the Render logs (Logs tab). A missing table means Step 2's `db:init` hasn't been run against the online database.
- **Images missing online only:** Netlify is case-sensitive (`Gas.jpg` is not `gas.jpg`). Make the image paths in the database match the file names exactly.
