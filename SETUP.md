# GharBhada — Setup Guide

GharBhada runs completely in the browser as a static site on Netlify and reads/writes directly to your private **Google Sheet** using **Sign in with Google** (no backend server, no hosting bills).

---

## 1. Enable Google Sheets API & Create OAuth 2.0 Web Client ID

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a new project (e.g., `gharbhada-rent`).
2. Open **APIs & Services → Library**, search for **Google Sheets API**, and click **Enable**.
3. Open **APIs & Services → OAuth consent screen**:
   - Choose **External** (works with personal `@gmail.com` accounts) and click **Create**.
   - Fill in **App name** (`GharBhada`), **User support email**, and **Developer contact email**.
   - On **Scopes**, add:
     - `https://www.googleapis.com/auth/spreadsheets`
     - `https://www.googleapis.com/auth/userinfo.email`
     - `https://www.googleapis.com/auth/userinfo.profile`
   - Keep **Publishing status** in **Testing** mode (you do **not** need Google verification!).
   - Under **Test users**, click **+ Add Users** and add **your Gmail and your parents'/family members' Gmail addresses** so they can sign in cleanly.
4. Open **APIs & Services → Credentials → + Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Name: `GharBhada Web`
   - **Authorized JavaScript origins** (add both — no trailing slash!):
     - `http://localhost:5173`
     - `https://YOUR-SITE-NAME.netlify.app`
   - Click **Create** and copy the **Client ID** (`xxxxx.apps.googleusercontent.com`).

> **Tip:** In Testing mode, Google OAuth access tokens expire after 1 hour. Whenever one expires, the app shows a **One-Tap Reconnect** popup without clearing any form you were filling out.

---

## 2. Create & Share Your Google Sheet

1. Create a new blank Google Sheet at [sheets.google.com](https://sheets.google.com) (e.g., `Family Rent Ledger`).
2. Copy the **Sheet ID** from its URL:
   ```
   https://docs.google.com/spreadsheets/d/THIS_LONG_STRING_IS_YOUR_SHEET_ID/edit
   ```
3. Click **Share** (top right) and add your parents' / family members' Gmail addresses with **Editor** permission.
   - *(Anyone who signs in without Sheet access will see a clear message asking the admin to share the Sheet with their Gmail.)*
4. **No manual tab setup required!** Once you sign in to GharBhada, open **Settings** and tap **"Setup Sheet Tabs"**. It automatically creates all 5 tabs (`Properties`, `Contracts`, `Bills`, `Payments`, `Settings`) and writes their header rows (including `business_name` & `tenant_notes` on `Contracts`) and default settings.

---

## 3. Run Locally

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in your values:
   ```env
   VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   VITE_GOOGLE_SHEET_ID=your-sheet-id
   ```
3. Install & start:
   ```bash
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173` and click **Sign in with Google** (or **Try Demo Mode** to explore sample data first).

---

## 4. Deploy to Netlify

1. Push this repo to GitHub/GitLab and import it into [Netlify](https://app.netlify.com/).
   - `netlify.toml` already configures `npm run build`, publish directory `dist`, and the SPA redirect (`/* → /index.html 200`).
2. In Netlify go to **Site configuration → Environment variables** and add:
   - `VITE_GOOGLE_CLIENT_ID` = your OAuth Web Client ID
   - `VITE_GOOGLE_SHEET_ID` = your Google Sheet ID *(optional — users can also paste it inside Settings)*
3. Trigger a redeploy so Vite bakes the environment variables into the build.
4. Go back to **Google Cloud Console → Credentials → your OAuth Client ID** and confirm your live Netlify URL (`https://YOUR-SITE-NAME.netlify.app`) is listed under **Authorized JavaScript origins** (exact match, no trailing slash).

---

## 5. Installing on Parents' Phones (Easy Access)

- **Android (Chrome):** Open your Netlify URL → tap **⋮ → Add to Home screen**.
- **iPhone (Safari):** Open your Netlify URL → tap **Share → Add to Home Screen**.

This places a big **GharBhada** icon right on their phone home screen like a regular app!
