# Salem Daily Admin: one-time setup

After this setup you never need GitHub to change the app's content. Books, Bibles, plans, games, announcements and cover pictures are all managed from the admin app, and every phone shows the changes the next time the app opens.

## 1. Create a free Supabase project
1. Go to https://supabase.com and sign in (the same account as VANGELUX is fine).
2. Click **New project**. Name: `salem-daily`. Choose a strong database password (save it somewhere). Region: **Singapore** (closest to Sri Lanka). Click **Create**.
3. Wait about 2 minutes until the project is ready.

## 2. Run the setup script
1. In the project, open **SQL Editor** → **New query**.
2. Open `supabase-setup.sql` from this repository, copy all of it and paste it in.
3. Change `YOUR-EMAIL@gmail.com` to the email you will sign in with.
4. Click **Run**. It should say *Success*.

## 3. Create your admin login
1. Open **Authentication** → **Users** → **Add user** → **Create new user**.
2. Enter the **same email** as in step 2 and a password. Tick **Auto Confirm User**. Click **Create user**.
3. Recommended: **Authentication** → **Sign In / Providers** → turn off **Allow new users to sign up**.

## 4. Connect the app to Supabase
1. Open **Project Settings** → **API** (or **Data API** / **API Keys**).
2. Copy the **Project URL** and the **anon public** key. (The anon key is meant to be public, so it is safe in the app.)
3. On GitHub, open `public/data/supabase.json`, click the ✏️ pencil, and fill it in:
   ```json
   { "url": "https://xxxx.supabase.co", "anonKey": "eyJ..." }
   ```
4. Click **Commit changes**. Wait about 2 minutes for the app to publish.

## 5. Open the admin
- Address: **https://ashanemanuel1-code.github.io/Salem-Daily/admin.html**
- Sign in with the email and password from step 3.
- On your phone: open that address in Chrome → ⋮ menu → **Add to Home screen**. It installs as its own "Salem Admin" app.

## What you can do in the admin
| Tab | What it does |
|---|---|
| 🏠 Home | App name, welcome line, cover pictures on the Home page, main colour, Christmas look, church WhatsApp and email |
| 📢 News | Announcements at the top of the Home page, with a picture, a link and an end date |
| 📚 Books | Upload a PDF: it is split into chapters (using the PDF's bookmarks when it has them), a category is suggested, a cover is made from page 1. You check, then publish. Edit, reorder or remove books |
| 📖 Bibles | Upload a Bible (USFX/XML from ebible.org, or JSON). It is checked and added to the Bible picker. Rename, reorder or remove |
| 📅 Plans | Reading plans and devotional series |
| 🎮 Games | Game topics: words with clues, and quiz questions |

Each tab has a **Publish changes** bar at the bottom. Nothing reaches readers until you publish.

## Good to know
- Free Supabase limits: 1 GB of files and 50 MB per file. A Bible is about 4–14 MB; most book PDFs are under 5 MB.
- A free Supabase project pauses after 7 days with no activity. Readers still see the built-in content, but new content won't load until you open the Supabase dashboard and click **Restore**. Opening the admin regularly prevents this.
- To add another admin: add their user in step 3, then run `insert into public.admins (email) values ('their@email.com');` in the SQL Editor.
- Only publish books and Bibles you have the right to share.
