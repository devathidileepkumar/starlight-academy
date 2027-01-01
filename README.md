# IIITDM Kurnool — Smart Support Triage & Auto-Reply Hub

A zero-backend, GitHub Pages-ready web app built for college offices and small tech teams to stop drowning in repetitive support messages.

## Exact Triage Workflow
Every incoming message is checked using **two parameters in order**:

1. **Category Priority First (#1 → #5)**
   1. **Mess Food Safety & Hygiene** *(photo upload enabled)*
   2. **Exam Hall Tickets**
   3. **Lost and Found Issues** *(photo upload enabled)*
   4. **Fee Receipts** *(photo upload enabled)*
   5. **Hostel Wi-Fi Issues**
2. **Urgency Inside the Message**
   - **Critical** → Pinned at top in **red**, escalated immediately to the senior staff owner with a pre-drafted reply.
   - **High** → Sent to **staff queue** in **orange** with a ready-to-edit draft reply and missing-info detection.
   - **Normal** → **Instant auto-reply** sent automatically (zero staff clicks needed).
   - **Spam** → Flagged and auto-closed before reaching staff.

## Bonus Features
- **Incident Clustering:** Automatically detects multiple students reporting the same outage (e.g., Block B Wi-Fi) and lets staff send one **Broadcast Reply to All** in a single click.
- **Photo Evidence Upload & Lightbox:** Students can attach real photos (e.g., Mess food hygiene reports or found ID cards).
- **Missing-Info Detector:** Flags missing Roll Numbers, Transaction IDs, or Hostel Blocks with a 1-click *"Insert Missing-Info Request"* button.
- **Simulate Rush (+8 Messages) & CSV Bulk Import:** Drop a realistic wave of emails during a live demo.
- **Editable Rules & Knowledge Base:** Reorder category priorities, change owners, edit reply templates, export CSV, or optionally add a browser-only Gemini API key for live AI triage (falls back cleanly to the built-in rule engine).

## How to Host on GitHub Pages (2 Minutes)
1. Create a new public repository on GitHub (e.g., `iiitdm-kurnool-helpdesk`).
2. Upload these 6 files into the root of the repo:
   - `index.html`
   - `styles.css`
   - `data.js`
   - `triage.js`
   - `app.js`
   - `README.md`
3. Go to **Settings → Pages → Build and deployment**.
4. Under **Source**, choose **Deploy from a branch**, select **`main`** and **`/ (root)`**, and click **Save**.
5. Wait ~60 seconds and open your live URL: `https://<your-username>.github.io/iiitdm-kurnool-helpdesk/`.

> **Note:** No Node.js, npm, backend server, or API key is required. All changes persist in browser `localStorage`.

## 90-Second Hackathon Pitch Script
- **Problem (15s):** *"At IIITDM Kurnool and similar colleges, offices get flooded with hundreds of repetitive emails every day—Wi-Fi issues, fee receipts, hall tickets, lost & found, and urgent mess food hygiene reports."*
- **Solution (20s):** *"We built a smart triage hub that sorts by two rules: Category Priority first—putting Mess Food Safety #1—and then Urgency inside each email."*
- **Live Demo (40s):**
  1. Show the **Staff Triage Queue** sorted #1 → #5 with Critical items pinned in red and attached photo evidence.
  2. Click **Simulate Rush (+8)** to show instant triage, auto-replies, and spam filtering.
  3. Click **Broadcast Reply to All** on the active Block B Wi-Fi outage banner.
  4. Show **Student Portal** photo upload & **Analytics** hands-free automation %.
- **Impact (15s):** *"Zero cost, deployable tomorrow on GitHub Pages, keeps humans in control of critical issues while automating routine replies and spam."*
