# Rabbit — Reading Habit Activity

A reading journal web app built for **Labschool Cibubur · Friday Book Club**.

Students create their own accounts using a Friday Book Club join code, scan ISBNs or snap book cover photos, track pages, write reflections, and encourage friends in the shared **Club Feed**. Librarians monitor club-wide and individual progress, leave feedback notes, export CSV reports, and manage club settings.

---

## Deploying Online with Supabase + Vercel (Free Tier)

Rabbit automatically uses **PostgreSQL (Supabase)** when `DATABASE_URL` is set, and falls back to **local SQLite** (`data/rabbit.db`) when running offline on your PC.

### Step 1: Create your Supabase Database
1. Go to [supabase.com](https://supabase.com) and sign in (free account).
2. Click **New Project**, choose a name (e.g. `rabbit-labschool`), set a strong database password (**save this password!**), choose the **Singapore (`ap-southeast-1`)** region (fastest for Cibubur/Indonesia), and click **Create new project**.
3. Once ready, click **Connect** at the top of your Supabase dashboard:
   - Choose **Transaction pooler** (or **Session pooler** — do **not** use Direct connection, as Vercel needs IPv4).
   - Copy the **URI** connection string (it starts with `postgresql://postgres....`).
   - Replace `[YOUR-PASSWORD]` in that string with the database password you chose in step 2.
4. *(Optional)* Tables and initial demo accounts are created automatically on first launch, or you can paste `supabase/schema.sql` into **Supabase -> SQL Editor -> Run**.

### Step 2: Upload Code to GitHub
Create a new repository on [github.com](https://github.com) and upload everything in this folder **except** `node_modules/` and `data/` (`.gitignore` already excludes them):
- `api/`
- `public/`
- `src/`
- `supabase/`
- `tests/`
- `package.json`, `package-lock.json`, `server.js`, `vercel.json`, `README.md`

### Step 3: Deploy on Vercel
1. Go to [vercel.com](https://vercel.com) and click **Add New... -> Project**.
2. Import your GitHub repository (`rabbit-reading-journal`).
3. Leave Framework Preset as **Other** (and Output Directory empty — `vercel.json` handles routing).
4. Open **Environment Variables** and add these two variables:
   - **`DATABASE_URL`**: Paste your Supabase Transaction Pooler URI (`postgresql://...`)
   - **`SESSION_SECRET`**: Any long random text (32+ characters, e.g. `labschool-cibubur-rabbit-club-secret-2026`)
5. Click **Deploy**.
6. Open your live `https://....vercel.app` link!

> **Important Security Step After Deploying:** Sign in as `librarian` (`rabbit-lib-2026`), change the librarian password (top-right **Password** button), and update the **Student Join Code** (`FRIDAYBOOK2026`) in **Club & Account Settings** before sharing the link with students.

---

## Quick Start Locally (Windows PC)

1. Double-click **`START_RABBIT.bat`** in this folder, **or** open a terminal here and run:
   ```bat
   npm start
   ```
2. Open **http://localhost:3000** in your browser.
3. Students on the **same school Wi-Fi** can open the `School WiFi: http://...` address printed in the terminal window.

---

## Default Demo Accounts & Club Code

- **Librarian Login:** `librarian` / `rabbit-lib-2026`
- **Sample Student Logins:** `nadia.putri`, `rafi.pratama`, `alya.kurnia`, `bima.santoso` / `student123`
- **Student Join Code:** `FRIDAYBOOK2026`
