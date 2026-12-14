# UmmahSpendings — Ummah University Expense Tracker

A simple, fast, mobile-first Next.js + MongoDB expense tracking web application built for tracking daily expenses at **Ummah University of Nigeria (UMUN)** (`https://ummahuniversity.edu.ng/`).

## Features

- **Static Admin Login:** Sign in with username `admin` and password `UMMAHCBT` (configurable via environment variables). Protected with an `HttpOnly` JWT session cookie that stays signed in for 30 days on your phone.
- **Total Spent Today at the Top:** Instantly see today's total spending (`₦`), item count, and quick week/month snapshots as soon as you open the app.
- **Super-Fast Expense Entry:** Just enter **Name**, **Amount (`₦`)**, and an optional **Note**, then tap **Record Expense**. The date and time are automatically recorded when you submit (using `Africa/Lagos` WAT time).
- **History & Totals Page (`/history`):** Switch between **This Week**, **This Month**, and **All Time** totals, search past records, edit or delete entries, and view daily subtotals.
- **One-Click PDF Report:** Click **Generate PDF Report** on the History page to download a clean, printable Ummah University expense report PDF for the selected period.

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env.local` file in the project root (you can copy `.env.example`):
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/ummah_spendings?retryWrites=true&w=majority
   JWT_SECRET=replace-with-a-random-secret-key-at-least-32-characters
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=UMMAHCBT
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and log in with `admin` / `UMMAHCBT`.

---

## Deploy to Vercel + MongoDB Atlas

1. **Create a free MongoDB Atlas database:**
   - Go to [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a free **M0** cluster.
   - Create a Database User with a username and password.
   - Under **Network Access**, add IP address `0.0.0.0/0` (Allow Access from Anywhere) so Vercel serverless functions can connect.
   - Click **Connect → Drivers** and copy your connection string (`MONGODB_URI`).

2. **Deploy on Vercel:**
   - Push this folder to a GitHub repository.
   - Go to [vercel.com](https://vercel.com), click **Add New Project**, and import your repository.
   - Under **Environment Variables**, add:
     - `MONGODB_URI` = your MongoDB Atlas connection string
     - `JWT_SECRET` = any long random string (32+ characters)
     - *(Optional)* `ADMIN_USERNAME` (defaults to `admin`)
     - *(Optional)* `ADMIN_PASSWORD` (defaults to `UMMAHCBT`)
   - Click **Deploy**.

3. **Use like an app on your phone:**
   - Open your deployed Vercel URL in Chrome (Android) or Safari (iPhone).
   - Tap **Share / Menu → Add to Home Screen** for one-tap access anytime.
