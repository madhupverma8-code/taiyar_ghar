TaiyariGhar Unified D1 Update Package
====================================

Files included in this ZIP:
1. d1-schema.sql          - Creates D1 tables & indexes for students, partners, PYPs, results, content, payments, and events.
2. d1-seed-group-d.sql     - Seeds RRB Group D PYP year cards and exam/notes/current affairs/job entries so cards stay visible.
3. worker.js               - Cloudflare Worker API backed by D1 (env.DB) + GOOGLE_CLIENT_ID verification + profile completion logic.
4. tg-d1-client.js         - Frontend helper for Google popup sign-in, manual OTP fallback, instant login, letter avatars,
                             profile % completion ("Complete Profile" anytime), and RRB Group D PYP card loading.
5. about-features-block.html - Clean About & Student Features block (Sunday Maha-Muqabla, Per-Question Time Heatmap,
                             Mistake Notebook & Weak Topics, Share Quiz Challenge Link, BI Performance Dashboard).
6. seo-search-guide.md     - Practical checklist for exam, PYP, mock test, current affairs, job, and notes search visibility.

Setup Notes:
- D1 binding: DB -> taiyarighar-db
- GOOGLE_CLIENT_ID: already configured in Cloudflare Worker & Google Cloud Console origins
- R2: not used (PDFs/files linked via Google Drive / GitHub)
- Google Apps Script (Code.gs): untouched
