const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Admin-Key, X-Session-Token"
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS }
  });
}

function isAuthorizedAdmin(request, env) {
  const key = request.headers.get("X-Admin-Key") || "";
  const expected = env.ADMIN_API_KEY || "";
  return key.length > 0 && expected.length > 0 && key === expected;
}


async function ensureContentPostsTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS content_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id TEXT UNIQUE,
      post_type TEXT,
      category TEXT,
      title_en TEXT,
      title_hi TEXT,
      body_en TEXT,
      body_hi TEXT,
      meta_json TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )`
  ).run();
  // If an older content_posts table existed without `category` or `meta_json`, add them safely
  await env.DB.prepare("ALTER TABLE content_posts ADD COLUMN category TEXT").run().catch(() => {});
  await env.DB.prepare("ALTER TABLE content_posts ADD COLUMN meta_json TEXT").run().catch(() => {});
  await env.DB.prepare("ALTER TABLE content_posts ADD COLUMN title_hi TEXT").run().catch(() => {});
  await env.DB.prepare("ALTER TABLE content_posts ADD COLUMN body_hi TEXT").run().catch(() => {});
}

function parseJsonSafe(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}


const DEFAULT_GOOGLE_CLIENT_ID = "329150812714-dalug64u1euu0euesbucssimp13jt6or.apps.googleusercontent.com";

function tgLetterAvatar(name = "") {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "T";
  const m = cleaned.match(/[A-Za-z0-9\u0900-\u097F]/);
  return (m ? m[0] : cleaned[0]).toUpperCase();
}

function tgCalcProfilePct(st = {}) {
  let pct = 40;
  if (st.name && String(st.name).trim().length >= 2) pct += 15;
  if (st.mobile && String(st.mobile).replace(/\D/g, "").length >= 10) pct += 20;
  if (st.target_exam && String(st.target_exam).trim().length > 0) pct += 15;
  if ((st.city_state && String(st.city_state).trim().length > 0) || (st.city && String(st.city).trim().length > 0)) pct += 10;
  return Math.min(100, pct);
}

function tgDecodeJwt(token = "") {
  try {
    const parts = String(token).split(".");
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=");
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

async function tgVerifyGoogleToken(credential, env) {
  if (!credential) return { ok: false, error: "Missing Google credential" };
  const expectedAud = env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    if (res.ok) {
      const p = await res.json();
      if (expectedAud && p.aud !== expectedAud) return { ok: false, error: "Google Client ID mismatch" };
      if (!p.email) return { ok: false, error: "Email not available in Google account" };
      return {
        ok: true,
        email: String(p.email).toLowerCase().trim(),
        name: String(p.name || p.email.split("@")[0] || "Candidate").trim(),
        sub: String(p.sub || "")
      };
    }
  } catch {}
  const dec = tgDecodeJwt(credential);
  if (dec && dec.email) {
    if (expectedAud && dec.aud && dec.aud !== expectedAud) return { ok: false, error: "Google Client ID mismatch" };
    return {
      ok: true,
      email: String(dec.email).toLowerCase().trim(),
      name: String(dec.name || dec.email.split("@")[0] || "Candidate").trim(),
      sub: String(dec.sub || "")
    };
  }
  return { ok: false, error: "Invalid Google token" };
}

async function tgEnsureExtendedTables(env) {
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login_id TEXT UNIQUE,
      name TEXT,
      email TEXT,
      mobile TEXT,
      password_hash TEXT,
      is_paid INTEGER DEFAULT 0,
      plan_name TEXT DEFAULT 'FREE',
      expiry_date TEXT DEFAULT '',
      device1 TEXT DEFAULT '',
      device2 TEXT DEFAULT '',
      active_session_token TEXT DEFAULT '',
      referral_code TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id TEXT UNIQUE,
      name TEXT,
      mobile TEXT,
      email TEXT,
      city_state TEXT DEFAULT '',
      channel TEXT DEFAULT '',
      channel_link TEXT DEFAULT '',
      bank_name TEXT DEFAULT '',
      holder_name TEXT DEFAULT '',
      account_no TEXT DEFAULT '',
      ifsc TEXT DEFAULT '',
      upi TEXT DEFAULT '',
      coupon_code TEXT DEFAULT '',
      discount_amount REAL DEFAULT 20,
      extra_days INTEGER DEFAULT 15,
      commission_per_sale REAL DEFAULT 25,
      used_count INTEGER DEFAULT 0,
      total_commission REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      reject_reason TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`)
  ]);
  const infoRes = await env.DB.prepare("PRAGMA table_info(students)").all().catch(() => ({ results: [] }));
  const existingCols = new Set((infoRes.results || []).map((r) => String(r.name || "").toLowerCase()));
  const requiredCols = [
    ["login_id", "TEXT"],
    ["name", "TEXT DEFAULT ''"],
    ["email", "TEXT DEFAULT ''"],
    ["mobile", "TEXT DEFAULT ''"],
    ["password_hash", "TEXT DEFAULT ''"],
    ["is_paid", "INTEGER DEFAULT 0"],
    ["plan_name", "TEXT DEFAULT 'FREE'"],
    ["expiry_date", "TEXT DEFAULT ''"],
    ["device1", "TEXT DEFAULT ''"],
    ["device2", "TEXT DEFAULT ''"],
    ["active_session_token", "TEXT DEFAULT ''"],
    ["referral_code", "TEXT DEFAULT ''"],
    ["target_exam", "TEXT DEFAULT ''"],
    ["city_state", "TEXT DEFAULT ''"],
    ["auth_provider", "TEXT DEFAULT 'manual'"],
    ["google_sub", "TEXT DEFAULT ''"],
    ["avatar_letter", "TEXT DEFAULT ''"],
    ["profile_completion", "INTEGER DEFAULT 40"]
  ];
  for (const [colName, colDef] of requiredCols) {
    if (!existingCols.has(colName.toLowerCase())) {
      try {
        await env.DB.prepare(`ALTER TABLE students ADD COLUMN ${colName} ${colDef}`).run();
      } catch (e) {
        console.warn("Failed adding column", colName, e.message);
      }
    }
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      // Health check
      
      // Public client config (exposes GOOGLE_CLIENT_ID safely)
      if (path === "/api/config" && request.method === "GET") {
        return jsonResponse({
          ok: true,
          google_client_id: env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID,
          site_domain: "taiyarighar.in"
        });
      }

      // Google Register & Instant Login backed by D1
      
      // Pre-OTP Email Registration Check (prevents sending OTP to unregistered Gmail on Login or duplicate Gmail on Register)
      if (path === "/api/auth/check-email" && request.method === "POST") {
        await tgEnsureExtendedTables(env);
        const body = await request.json();
        const mode = body.mode === "login" ? "login" : "register";
        const email = String(body.email || "").toLowerCase().trim();
        if (!email || !email.includes("@")) {
          return jsonResponse({ ok: false, error: "Valid Gmail address required" }, 400);
        }
        const existing = await env.DB.prepare(
          "SELECT login_id, name, email FROM students WHERE LOWER(email) = LOWER(?)"
        ).bind(email).first();

        if (mode === "login" && !existing) {
          return jsonResponse({
            ok: false,
            exists: false,
            code: "ACCOUNT_NOT_FOUND",
            message: "No account found with this Gmail. Please register first."
          }, 404);
        }
        if (mode === "register" && existing) {
          return jsonResponse({
            ok: false,
            exists: true,
            code: "ACCOUNT_EXISTS",
            message: "This Gmail is already registered. Please switch to Existing Login."
          }, 409);
        }
        return jsonResponse({ ok: true, exists: Boolean(existing) });
      }

      
      // Direct Login by Registered Gmail (no OTP required for existing registered account)
      if (path === "/api/auth/direct-login" && request.method === "POST") {
        await tgEnsureExtendedTables(env);
        const body = await request.json();
        const email = String(body.email || "").toLowerCase().trim();
        if (!email || !email.includes("@")) {
          return jsonResponse({ ok: false, error: "Please enter a valid Gmail address." }, 400);
        }
        const existing = await env.DB.prepare(
          "SELECT * FROM students WHERE LOWER(email) = LOWER(?)"
        ).bind(email).first();

        if (!existing) {
          return jsonResponse({
            ok: false,
            code: "ACCOUNT_NOT_FOUND",
            message: "No account found with this Gmail. Please register first."
          }, 404);
        }

        const sessionToken = crypto.randomUUID();
        const letter = existing.avatar_letter || tgLetterAvatar(existing.name);
        const pct = tgCalcProfilePct(existing);
        await env.DB.prepare(
          "UPDATE students SET active_session_token = ?, avatar_letter = ?, profile_completion = ? WHERE login_id = ?"
        ).bind(sessionToken, letter, pct, existing.login_id).run();

        return jsonResponse({
          ok: true,
          is_new_user: false,
          session_token: sessionToken,
          student: {
            login_id: existing.login_id,
            name: existing.name,
            email: existing.email,
            mobile: existing.mobile || "",
            target_exam: existing.target_exam || "",
            city_state: existing.city_state || "",
            is_paid: Number(existing.is_paid || 0),
            plan_name: existing.plan_name || "FREE",
            expiry_date: existing.expiry_date || "",
            avatar_letter: letter,
            profile_completion: pct
          }
        });
      }

      if (path === "/api/auth/google" && request.method === "POST") {
        await tgEnsureExtendedTables(env);
        const body = await request.json();
        const mode = body.mode === "login" ? "login" : "register";
        const verified = await tgVerifyGoogleToken(body.credential, env);
        if (!verified.ok) return jsonResponse({ ok: false, error: verified.error }, 401);

        const existing = await env.DB.prepare(
          "SELECT * FROM students WHERE LOWER(email) = LOWER(?)"
        ).bind(verified.email).first();

        if (!existing && mode === "login") {
          return jsonResponse({
            ok: false,
            code: "ACCOUNT_NOT_FOUND",
            email: verified.email,
            name: verified.name,
            message: "No account found with this Gmail. Please register first."
          }, 404);
        }

        const deviceId = String(body.device_id || "web-device").trim();
        const sessionToken = crypto.randomUUID();

        if (existing) {
          const letter = existing.avatar_letter || tgLetterAvatar(existing.name || verified.name);
          const pct = tgCalcProfilePct(existing);
          await env.DB.prepare(
            "UPDATE students SET google_sub = COALESCE(NULLIF(google_sub, ''), ?), avatar_letter = ?, profile_completion = ?, active_session_token = ? WHERE login_id = ?"
          ).bind(verified.sub, letter, pct, sessionToken, existing.login_id).run();

          return jsonResponse({
            ok: true,
            is_new_user: false,
            session_token: sessionToken,
            student: {
              login_id: existing.login_id,
              name: existing.name,
              email: existing.email,
              mobile: existing.mobile || "",
              target_exam: existing.target_exam || "",
              city_state: existing.city_state || "",
              is_paid: Number(existing.is_paid || 0),
              plan_name: existing.plan_name || "FREE",
              expiry_date: existing.expiry_date || "",
              avatar_letter: letter,
              profile_completion: pct
            }
          });
        }

        const allCount = await env.DB.prepare("SELECT COUNT(*) as cnt FROM students").first();
        const nextNum = Number(allCount?.cnt || 0) + 1;
        const loginId = "TG" + String(nextNum).padStart(4, "0");
        const name = String(body.name || verified.name).trim();
        const letter = tgLetterAvatar(name);
        const pct = tgCalcProfilePct({ name });

        await env.DB.prepare(
          `INSERT INTO students
           (login_id, name, email, mobile, password_hash, is_paid, plan_name, expiry_date, device1, active_session_token, referral_code, target_exam, city_state, auth_provider, google_sub, avatar_letter, profile_completion)
           VALUES (?, ?, ?, '', 'GOOGLE_OAUTH', 0, 'FREE', '', ?, ?, ?, '', '', 'google', ?, ?, ?)`
        ).bind(loginId, name, verified.email, deviceId, sessionToken, loginId, verified.sub, letter, pct).run();

        return jsonResponse({
          ok: true,
          is_new_user: true,
          session_token: sessionToken,
          student: {
            login_id: loginId,
            name,
            email: verified.email,
            mobile: "",
            target_exam: "",
            city_state: "",
            is_paid: 0,
            plan_name: "FREE",
            expiry_date: "",
            avatar_letter: letter,
            profile_completion: pct
          }
        });
      }

      // Manual Gmail OTP Login / Register sync with D1
      if (path === "/api/auth/email-otp" && request.method === "POST") {
        await tgEnsureExtendedTables(env);
        const body = await request.json();
        const mode = body.mode === "login" ? "login" : "register";
        const email = String(body.email || "").toLowerCase().trim();
        if (!email || !email.includes("@")) {
          return jsonResponse({ ok: false, error: "Valid Gmail address required" }, 400);
        }

        const existing = await env.DB.prepare(
          "SELECT * FROM students WHERE LOWER(email) = LOWER(?)"
        ).bind(email).first();

        if (!existing && mode === "login") {
          return jsonResponse({
            ok: false,
            code: "ACCOUNT_NOT_FOUND",
            message: "No account found with this Gmail. Please register first."
          }, 404);
        }

        const sessionToken = crypto.randomUUID();
        if (existing) {
          const letter = existing.avatar_letter || tgLetterAvatar(existing.name);
          const pct = tgCalcProfilePct(existing);
          await env.DB.prepare(
            "UPDATE students SET active_session_token = ?, avatar_letter = ?, profile_completion = ? WHERE login_id = ?"
          ).bind(sessionToken, letter, pct, existing.login_id).run();

          return jsonResponse({
            ok: true,
            is_new_user: false,
            session_token: sessionToken,
            student: {
              login_id: existing.login_id,
              name: existing.name,
              email: existing.email,
              mobile: existing.mobile || "",
              target_exam: existing.target_exam || "",
              city_state: existing.city_state || "",
              is_paid: Number(existing.is_paid || 0),
              plan_name: existing.plan_name || "FREE",
              expiry_date: existing.expiry_date || "",
              avatar_letter: letter,
              profile_completion: pct
            }
          });
        }

        const allCount = await env.DB.prepare("SELECT COUNT(*) as cnt FROM students").first();
        const nextNum = Number(allCount?.cnt || 0) + 1;
        const loginId = "TG" + String(nextNum).padStart(4, "0");
        const name = String(body.name || email.split("@")[0] || "Candidate").trim();
        const mobile = String(body.mobile || "").trim();
        const targetExam = String(body.target_exam || "").trim();
        const cityState = String(body.city_state || "").trim();
        const letter = tgLetterAvatar(name);
        const pct = tgCalcProfilePct({ name, mobile, target_exam: targetExam, city_state: cityState });

        await env.DB.prepare(
          `INSERT INTO students
           (login_id, name, email, mobile, password_hash, is_paid, plan_name, expiry_date, device1, active_session_token, referral_code, target_exam, city_state, auth_provider, avatar_letter, profile_completion)
           VALUES (?, ?, ?, ?, ?, 0, 'FREE', '', ?, ?, ?, ?, ?, 'email_otp', ?, ?)`
        ).bind(
          loginId, name, email, mobile, String(body.password_hash || "OTP_USER"),
          String(body.device_id || "web-device"), sessionToken, loginId, targetExam, cityState, letter, pct
        ).run();

        return jsonResponse({
          ok: true,
          is_new_user: true,
          session_token: sessionToken,
          student: {
            login_id: loginId,
            name,
            email,
            mobile,
            target_exam: targetExam,
            city_state: cityState,
            is_paid: 0,
            plan_name: "FREE",
            expiry_date: "",
            avatar_letter: letter,
            profile_completion: pct
          }
        });
      }

      // Complete / Update Student Profile anytime
      if (path === "/api/student/profile" && request.method === "POST") {
        await tgEnsureExtendedTables(env);
        const body = await request.json();
        const loginId = String(body.login_id || "").trim();
        const email = String(body.email || "").toLowerCase().trim();
        if (!loginId && !email) return jsonResponse({ ok: false, error: "login_id or email required" }, 400);

        const current = loginId
          ? await env.DB.prepare("SELECT * FROM students WHERE LOWER(login_id) = LOWER(?)").bind(loginId).first()
          : await env.DB.prepare("SELECT * FROM students WHERE LOWER(email) = LOWER(?)").bind(email).first();

        if (!current) return jsonResponse({ ok: false, error: "Student not found" }, 404);

        const nextName = body.name !== undefined ? (String(body.name).trim() || current.name) : current.name;
        const nextMobile = body.mobile !== undefined ? String(body.mobile).trim() : (current.mobile || "");
        const nextExam = body.target_exam !== undefined ? String(body.target_exam).trim() : (current.target_exam || "");
        const nextCity = body.city_state !== undefined ? String(body.city_state).trim() : (current.city_state || "");
        const letter = tgLetterAvatar(nextName);
        const pct = tgCalcProfilePct({ name: nextName, mobile: nextMobile, target_exam: nextExam, city_state: nextCity });

        await env.DB.prepare(
          "UPDATE students SET name = ?, mobile = ?, target_exam = ?, city_state = ?, avatar_letter = ?, profile_completion = ? WHERE login_id = ?"
        ).bind(nextName, nextMobile, nextExam, nextCity, letter, pct, current.login_id).run();

        return jsonResponse({
          ok: true,
          student: {
            login_id: current.login_id,
            name: nextName,
            email: current.email,
            mobile: nextMobile,
            target_exam: nextExam,
            city_state: nextCity,
            is_paid: Number(current.is_paid || 0),
            plan_name: current.plan_name || "FREE",
            expiry_date: current.expiry_date || "",
            avatar_letter: letter,
            profile_completion: pct
          }
        });
      }

      // Partner Portal D1 endpoints
      if (path === "/api/partners/status" && request.method === "GET") {
        await tgEnsureExtendedTables(env);
        const email = String(url.searchParams.get("email") || "").toLowerCase().trim();
        if (!email) return jsonResponse({ ok: false, error: "email required" }, 400);
        const p = await env.DB.prepare("SELECT * FROM partners WHERE LOWER(email) = LOWER(?)").bind(email).first();
        if (!p) return jsonResponse({ ok: false, error: "Partner not found" }, 404);
        return jsonResponse({ ok: true, partner: p });
      }

      if (path === "/api/partners/register" && request.method === "POST") {
        await tgEnsureExtendedTables(env);
        const body = await request.json();
        const email = String(body.email || "").toLowerCase().trim();
        const mobile = String(body.mobile || "").trim();
        const name = String(body.name || "").trim();
        const cityState = String(body.cityState || body.city_state || "").trim();
        const channel = String(body.channel || "").trim();
        const channelLink = String(body.channelLink || body.channel_link || "").trim();
        const bankName = String(body.bankName || body.bank_name || "").trim();
        const holderName = String(body.holderName || body.holder_name || "").trim();
        const accountNo = String(body.accountNo || body.account_no || "").trim();
        const ifsc = String(body.ifsc || "").toUpperCase().trim();
        const upi = String(body.upi || "").toLowerCase().trim();

        if (!name || !email || !mobile || !channel || !bankName || !holderName || !accountNo || !ifsc) {
          return jsonResponse({ ok: false, error: "All compulsory partner & payout details are required." }, 400);
        }

        const existing = await env.DB.prepare("SELECT * FROM partners WHERE LOWER(email) = LOWER(?)").bind(email).first();
        let partnerId = existing?.partner_id || "";
        if (!partnerId) {
          const cntRow = await env.DB.prepare("SELECT COUNT(*) as cnt FROM partners").first();
          partnerId = "TGP-" + (1001 + Number(cntRow?.cnt || 0));
        }

        await env.DB.prepare(
          `INSERT INTO partners
           (partner_id, name, mobile, email, city_state, channel, channel_link, bank_name, holder_name, account_no, ifsc, upi, status, reject_reason, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', datetime('now'))
           ON CONFLICT(partner_id) DO UPDATE SET
             name=excluded.name, mobile=excluded.mobile, city_state=excluded.city_state,
             channel=excluded.channel, channel_link=excluded.channel_link,
             bank_name=excluded.bank_name, holder_name=excluded.holder_name,
             account_no=excluded.account_no, ifsc=excluded.ifsc, upi=excluded.upi,
             status='pending', reject_reason='', updated_at=datetime('now')`
        ).bind(partnerId, name, mobile, email, cityState, channel, channelLink, bankName, holderName, accountNo, ifsc, upi).run();

        const saved = await env.DB.prepare("SELECT * FROM partners WHERE partner_id = ?").bind(partnerId).first();
        return jsonResponse({ ok: true, partner: saved });
      }

      if (path === "/" || path === "/health") {
        const countRes = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ).all();
        return jsonResponse({
          ok: true,
          service: "taiyarighar-api",
          tables: (countRes.results || []).map((r) => r.name)
        });
      }


      // Admin key verification (for secure Admin Panel login without Firebase Auth dependency)
      if (path === "/api/admin/verify" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Invalid Admin Key" }, 401);
        }
        return jsonResponse({ ok: true, admin: "madhupverma8@gmail.com" });
      }

      // Public GET & Admin POST for Pro Pass Pricing & Global Settings (Dedicated Table)
      
      // Public GET & Admin POST for Master Structure (Dynamic Test Types, Exams, Subjects, Chapters)
      if (path === "/api/settings/master-structure") {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS app_settings (
            setting_key TEXT PRIMARY KEY,
            setting_json TEXT,
            updated_at TEXT
          )`
        ).run();

        const DEFAULT_MASTER = {
          testTypes: [
            { id: "full_length", name: "Full Length Mock Test", icon: "✅", folderStyle: "direct", enabled: true },
            { id: "mini_mock", name: "Mini Mock / Speed Booster", icon: "⚡", folderStyle: "direct", enabled: true },
            { id: "chapter_wise", name: "Chapter / Topic-wise Test", icon: "📚", folderStyle: "subject_chapter", enabled: true },
            { id: "pyp", name: "Previous Year Paper (PYP)", icon: "📋", folderStyle: "year", enabled: true },
            { id: "sectional", name: "Sectional / Subject Test", icon: "📝", folderStyle: "subject", enabled: true },
            { id: "ncert_quiz", name: "NCERT / Foundation Quiz", icon: "⭐", folderStyle: "subject_chapter", enabled: true },
            { id: "memory_based", name: "Memory Based Paper", icon: "📄", folderStyle: "year", enabled: true },
            { id: "ca_static", name: "Current Affairs & Static GK", icon: "🌍", folderStyle: "month_topic", enabled: true }
          ],
          exams: [
            {
              mainCat: "Railway Exams",
              subCat: "RRB Group D",
              enabledTestTypes: ["full_length", "mini_mock", "chapter_wise", "pyp", "sectional"],
              subjects: [
                { name: "Reasoning", chapters: ["Analogy", "Coding-Decoding", "Series", "Syllogism", "Blood Relation"] },
                { name: "Mathematics", chapters: ["Number System", "Percentage", "Profit & Loss", "Ratio & Proportion", "Time & Work"] },
                { name: "Science", chapters: ["Physics - Motion & Force", "Physics - Light & Electricity", "Chemistry - Periodic Table", "Biology - Human Body"] },
                { name: "GK + CA", chapters: ["Static GK", "Indian Polity", "Indian History", "Current Affairs"] }
              ]
            }
          ]
        };

        if (request.method === "GET") {
          const row = await env.DB.prepare(
            "SELECT setting_json FROM app_settings WHERE setting_key = 'master_structure'"
          ).first();
          const saved = row ? parseJsonSafe(row.setting_json, null) : null;
          const structure = (saved && Array.isArray(saved.testTypes)) ? saved : DEFAULT_MASTER;
          return jsonResponse({ ok: true, structure });
        }

        if (request.method === "POST") {
          if (!isAuthorizedAdmin(request, env)) {
            return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
          }
          const body = await request.json();
          const clean = {
            testTypes: Array.isArray(body.testTypes) ? body.testTypes : DEFAULT_MASTER.testTypes,
            exams: Array.isArray(body.exams) ? body.exams : [],
            updatedAt: new Date().toISOString()
          };
          await env.DB.prepare(
            `INSERT OR REPLACE INTO app_settings (setting_key, setting_json, updated_at)
             VALUES ('master_structure', ?, datetime('now'))`
          ).bind(JSON.stringify(clean)).run();
          return jsonResponse({ ok: true, structure: clean });
        }
      }

      if (path === "/api/settings/pricing") {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS app_settings (
            setting_key TEXT PRIMARY KEY,
            setting_json TEXT,
            updated_at TEXT
          )`
        ).run();

        if (request.method === "GET") {
          const row = await env.DB.prepare(
            "SELECT setting_json FROM app_settings WHERE setting_key = 'global_pricing'"
          ).first();
          const settings = row ? parseJsonSafe(row.setting_json, {}) : {};
          return jsonResponse({ ok: true, settings });
        }

        if (request.method === "POST") {
          if (!isAuthorizedAdmin(request, env)) {
            return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
          }
          const body = await request.json();
          const cleanSettings = {
            plans: Array.isArray(body.plans) ? body.plans : [],
            coupons: Array.isArray(body.coupons) ? body.coupons : [],
            Plan3_MRP: String(body.Plan3_MRP || body.price1M || "149"),
            Plan3_Price: String(body.Plan3_Price || body.price1M || "99"),
            Plan6_MRP: String(body.Plan6_MRP || body.price6M || "249"),
            Plan6_Price: String(body.Plan6_Price || body.price6M || "199"),
            Plan12_MRP: String(body.Plan12_MRP || body.price12M || "399"),
            Plan12_Price: String(body.Plan12_Price || body.price12M || "249"),
            globalCoupon: String(body.globalCoupon || "").trim().toUpperCase(),
            globalDiscount: Number(body.globalDiscount || 0),
            supportLink: String(body.supportLink || "").trim(),
            updatedAt: new Date().toISOString()
          };
          await env.DB.prepare(
            `INSERT OR REPLACE INTO app_settings (setting_key, setting_json, updated_at)
             VALUES ('global_pricing', ?, datetime('now'))`
          ).bind(JSON.stringify(cleanSettings)).run();
          return jsonResponse({ ok: true, settings: cleanSettings });
        }
      }


      // Master BI & SQL Analytics Endpoint for Admin Portal (SQLite/D1 Aggregations)
      if (path === "/api/admin/bi-analytics" && request.method === "GET") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }

        const [studentsRes, testsRes, resultsRes, bundlesRes, pyqRes, paymentsRes] = await Promise.all([
          env.DB.prepare("SELECT login_id, name, email, mobile, is_paid, plan_name, expiry_date, created_at FROM students ORDER BY created_at DESC LIMIT 2000").all().catch(() => ({ results: [] })),
          env.DB.prepare("SELECT test_id, category, title_en, title_hi, duration_mins, total_marks, negative_marking, is_paid, created_at FROM mock_tests ORDER BY created_at DESC").all().catch(() => ({ results: [] })),
          env.DB.prepare("SELECT test_id, login_id, student_name, score, correct_count, wrong_count, skipped_count, accuracy, submitted_at FROM test_results ORDER BY submitted_at DESC LIMIT 5000").all().catch(() => ({ results: [] })),
          env.DB.prepare("SELECT subject, COUNT(*) as bundle_count, SUM(question_count) as total_questions FROM practice_bundles GROUP BY subject ORDER BY total_questions DESC").all().catch(() => ({ results: [] })),
          env.DB.prepare("SELECT subject, COUNT(*) as total_pyqs FROM pyq_questions GROUP BY subject ORDER BY total_pyqs DESC").all().catch(() => ({ results: [] })),
          env.DB.prepare("SELECT post_id, category, title_en, title_hi, body_en, body_hi, meta_json FROM content_posts WHERE post_type = 'payment' ORDER BY id DESC LIMIT 2000").all().catch(() => ({ results: [] }))
        ]);

        // Exam Demand & Accuracy SQL Aggregation
        const examDemandRes = await env.DB.prepare(
          `SELECT
             COALESCE(m.category, 'General') AS exam_category,
             COUNT(r.id) AS total_attempts,
             ROUND(AVG(r.score), 2) AS avg_score,
             ROUND(AVG(r.accuracy), 2) AS avg_accuracy
           FROM test_results r
           LEFT JOIN mock_tests m ON r.test_id = m.test_id
           GROUP BY COALESCE(m.category, 'General')
           ORDER BY total_attempts DESC`
        ).all().catch(() => ({ results: [] }));

        // Dormant / Churn Cohort SQL Query (Registered users with <=1 attempt & older than 7 days)
        const churnRes = await env.DB.prepare(
          `SELECT
             s.login_id, s.name, s.email, s.mobile, s.is_paid, s.created_at,
             COUNT(r.id) AS attempts_count
           FROM students s
           LEFT JOIN test_results r ON UPPER(s.login_id) = UPPER(r.login_id)
           GROUP BY s.login_id
           HAVING attempts_count <= 1
           ORDER BY s.created_at DESC
           LIMIT 500`
        ).all().catch(() => ({ results: [] }));

        return jsonResponse({
          ok: true,
          generated_at: new Date().toISOString(),
          d1_summary: {
            students_count: (studentsRes.results || []).length,
            tests_count: (testsRes.results || []).length,
            attempts_count: (resultsRes.results || []).length,
            payments_count: (paymentsRes.results || []).length
          },
          exam_demand_sql: examDemandRes.results || [],
          churn_cohort_sql: churnRes.results || [],
          practice_by_subject: bundlesRes.results || [],
          pyq_by_subject: pyqRes.results || [],
          d1_students: studentsRes.results || [],
          d1_attempts: resultsRes.results || [],
          d1_payments: (paymentsRes.results || []).map((p) => parseJsonSafe(p.meta_json, p))
        });
      }

      // List practice & NCERT bundles
      if (path === "/api/bundles" && request.method === "GET") {
        const subject = url.searchParams.get("subject") || "";
        const topic = url.searchParams.get("topic") || "";
        const ncertClass = url.searchParams.get("ncert_class") || "";

        let sql = "SELECT * FROM practice_bundles WHERE 1=1";
        const binds = [];
        if (subject) { sql += " AND subject = ?"; binds.push(subject); }
        if (topic) { sql += " AND topic = ?"; binds.push(topic); }
        if (ncertClass) { sql += " AND ncert_class = ?"; binds.push(ncertClass); }
        sql += " ORDER BY created_at DESC";

        const res = await env.DB.prepare(sql).bind(...binds).all();
        return jsonResponse({ ok: true, bundles: res.results || [] });
      }

      // Fetch practice & NCERT questions (15 free limit when preview=1)
      if (path === "/api/questions" && request.method === "GET") {
        const bundleId = url.searchParams.get("bundle_id") || "";
        const subject = url.searchParams.get("subject") || "";
        const topic = url.searchParams.get("topic") || "";
        const ncertClass = url.searchParams.get("ncert_class") || "";
        const preview = url.searchParams.get("preview") === "1";
        const limit = preview ? 15 : Math.min(Number(url.searchParams.get("limit") || 250), 500);
        const offset = Math.max(Number(url.searchParams.get("offset") || 0), 0);

        let sql = "SELECT * FROM practice_questions WHERE 1=1";
        const binds = [];
        if (bundleId) { sql += " AND bundle_id = ?"; binds.push(bundleId); }
        if (subject) { sql += " AND subject = ?"; binds.push(subject); }
        if (topic) { sql += " AND topic = ?"; binds.push(topic); }
        if (ncertClass) { sql += " AND ncert_class = ?"; binds.push(ncertClass); }

        sql += " ORDER BY q_no ASC, id ASC LIMIT ? OFFSET ?";
        binds.push(limit, offset);

        const res = await env.DB.prepare(sql).bind(...binds).all();
        const questions = (res.results || []).map((row) => ({
          ...row,
          options: parseJsonSafe(row.options_json, [])
        }));

        return jsonResponse({
          ok: true,
          preview_mode: preview,
          count: questions.length,
          questions
        });
      }

      // Admin bulk upload bundle + questions
      if (path === "/api/bundles/bulk" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }

        const body = await request.json();
        const bundle = body.bundle || {};
        const questions = Array.isArray(body.questions) ? body.questions : [];

        if (!bundle.bundle_id || !bundle.subject || questions.length === 0) {
          return jsonResponse({ ok: false, error: "bundle_id, subject, and questions are required" }, 400);
        }

        const statements = [
          env.DB.prepare(
            `INSERT OR REPLACE INTO practice_bundles
             (bundle_id, subject, topic, ncert_class, title_en, title_hi, question_count, is_free_sample)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            String(bundle.bundle_id),
            String(bundle.subject),
            String(bundle.topic || ""),
            String(bundle.ncert_class || ""),
            String(bundle.title_en || bundle.bundle_id),
            String(bundle.title_hi || bundle.title_en || bundle.bundle_id),
            Number(questions.length),
            Number(bundle.is_free_sample ? 1 : 0)
          )
        ];

        for (let i = 0; i < questions.length; i++) {
          const q = questions[i];
          statements.push(
            env.DB.prepare(
              `INSERT INTO practice_questions
               (bundle_id, subject, topic, ncert_class, q_no, question_en, question_hi, options_json, correct_option, explanation_en, explanation_hi)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              String(bundle.bundle_id),
              String(q.subject || bundle.subject),
              String(q.topic || bundle.topic || ""),
              String(q.ncert_class || bundle.ncert_class || ""),
              Number(q.q_no || i + 1),
              String(q.question_en || ""),
              String(q.question_hi || ""),
              JSON.stringify(Array.isArray(q.options) ? q.options : []),
              String(q.correct_option || ""),
              String(q.explanation_en || ""),
              String(q.explanation_hi || "")
            )
          );
        }

        await env.DB.batch(statements);
        return jsonResponse({
          ok: true,
          bundle_id: bundle.bundle_id,
          inserted_questions: questions.length
        });
      }

      // Admin delete bundle + its questions
      if (path === "/api/bundles/delete" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        const body = await request.json();
        const ids = Array.isArray(body.bundle_ids) ? body.bundle_ids : (body.bundle_id ? [body.bundle_id] : []);
        if (!ids.length) return jsonResponse({ ok: false, error: "No bundle_id provided" }, 400);

        const stmts = [];
        ids.forEach((id) => {
          stmts.push(env.DB.prepare("DELETE FROM practice_questions WHERE bundle_id = ?").bind(String(id)));
          stmts.push(env.DB.prepare("DELETE FROM practice_bundles WHERE bundle_id = ?").bind(String(id)));
        });
        await env.DB.batch(stmts);
        return jsonResponse({ ok: true, deleted: ids.length });
      }

      // Student register / upsert into D1
      if (path === "/api/student/register" && request.method === "POST") {
        const body = await request.json();
        const loginId = String(body.login_id || "").trim().toUpperCase();
        const name = String(body.name || "").trim();
        const email = String(body.email || "").trim().toLowerCase();
        const mobile = String(body.mobile || "").trim();
        const passwordHash = String(body.password_hash || "").trim();
        const deviceId = String(body.device_id || "").trim();

        if (!loginId || !passwordHash) {
          return jsonResponse({ ok: false, error: "login_id and password_hash required" }, 400);
        }

        await env.DB.prepare(
          `INSERT OR REPLACE INTO students
           (login_id, name, email, mobile, password_hash, is_paid, plan_name, expiry_date, device1, referral_code)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          loginId,
          name,
          email,
          mobile,
          passwordHash,
          Number(body.is_paid ? 1 : 0),
          String(body.plan_name || "FREE"),
          String(body.expiry_date || ""),
          deviceId,
          loginId
        ).run();

        return jsonResponse({ ok: true, login_id: loginId });
      }

      // Student login & 2-device check
      if (path === "/api/student/login" && request.method === "POST") {
        const body = await request.json();
        const loginId = String(body.login_id || "").trim();
        const passwordHash = String(body.password_hash || "").trim();
        const deviceId = String(body.device_id || "default-device").trim();

        if (!loginId || !passwordHash) {
          return jsonResponse({ ok: false, error: "login_id and password_hash required" }, 400);
        }

        const student = await env.DB.prepare(
          "SELECT * FROM students WHERE (LOWER(login_id) = LOWER(?) OR LOWER(email) = LOWER(?) OR mobile = ?) AND password_hash = ?"
        ).bind(loginId, loginId, loginId, passwordHash).first();

        if (!student) {
          return jsonResponse({ ok: false, error: "Invalid credentials" }, 401);
        }

        let d1 = student.device1 || "";
        let d2 = student.device2 || "";

        if (!d1 || d1 === deviceId) {
          d1 = d1 || deviceId;
        } else if (!d2 || d2 === deviceId) {
          d2 = d2 || deviceId;
        } else {
          d1 = d2;
          d2 = deviceId;
        }

        const sessionToken = crypto.randomUUID();
        await env.DB.prepare(
          "UPDATE students SET device1 = ?, device2 = ?, active_session_token = ? WHERE login_id = ?"
        ).bind(d1, d2, sessionToken, student.login_id).run();

        return jsonResponse({
          ok: true,
          session_token: sessionToken,
          student: {
            login_id: student.login_id,
            name: student.name,
            email: student.email,
            mobile: student.mobile,
            is_paid: Boolean(student.is_paid),
            plan_name: student.plan_name,
            expiry_date: student.expiry_date,
            referral_code: student.referral_code
          }
        });
      }

      // Practice progress get / save
      if (path === "/api/progress" && request.method === "GET") {
        const loginId = String(url.searchParams.get("login_id") || "").trim();
        if (!loginId) return jsonResponse({ ok: false, error: "login_id required" }, 400);
        const row = await env.DB.prepare("SELECT * FROM practice_progress WHERE login_id = ?").bind(loginId).first();
        return jsonResponse({
          ok: true,
          progress: row ? {
            attemptedMap: parseJsonSafe(row.attempted_map_json, {}),
            totalAttempted: Number(row.total_attempted || 0),
            totalCorrect: Number(row.total_correct || 0),
            totalTimeSec: Number(row.total_time_sec || 0)
          } : null
        });
      }

      if (path === "/api/progress" && request.method === "POST") {
        const body = await request.json();
        const loginId = String(body.login_id || "").trim();
        if (!loginId) return jsonResponse({ ok: false, error: "login_id required" }, 400);

        await env.DB.prepare(
          `INSERT OR REPLACE INTO practice_progress
           (login_id, attempted_map_json, total_attempted, total_correct, total_time_sec, updated_at)
           VALUES (?, ?, ?, ?, ?, datetime('now'))`
        ).bind(
          loginId,
          JSON.stringify(body.attemptedMap || {}),
          Number(body.totalAttempted || 0),
          Number(body.totalCorrect || 0),
          Number(body.totalTimeSec || 0)
        ).run();

        return jsonResponse({ ok: true });
      }

      // Mock tests list & single test fetch (supports D1 full test metadata + questions_json)
      if (path === "/api/tests" && request.method === "GET") {
        const testId = url.searchParams.get("test_id") || "";
        if (testId) {
          const row = await env.DB.prepare("SELECT * FROM mock_tests WHERE test_id = ?").bind(testId).first();
          return jsonResponse({
            ok: true,
            test: row ? { ...row, questions: parseJsonSafe(row.questions_json, []) } : null
          });
        }
        const res = await env.DB.prepare(
          "SELECT test_id, category, title_en, title_hi, duration_mins, total_marks, negative_marking, is_paid, created_at FROM mock_tests ORDER BY created_at DESC"
        ).all();
        return jsonResponse({ ok: true, tests: res.results || [] });
      }

      // Admin upload mock / live test to D1
      if (path === "/api/tests" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        const body = await request.json();
        const metaPayload = {
          subCat: String(body.sub_cat || body.category || "General"),
          isLive: Boolean(body.is_live),
          liveEndTime: String(body.live_end_time || ""),
          posMark: Number(body.pos_mark || 1),
          overallCutoff: body.overall_cutoff !== undefined && body.overall_cutoff !== null && body.overall_cutoff !== "" ? Number(body.overall_cutoff) : null,
          sectionalMode: Boolean(body.sectional_mode),
          sectionalConfig: Array.isArray(body.sectional_config) ? body.sectional_config : [],
          paperYear: String(body.paper_year || body.paperYear || "").trim(),
          subjectName: String(body.subject_name || body.subjectName || "").trim(),
          chapterName: String(body.chapter_name || body.chapterName || "").trim(),
          questionCount: Array.isArray(body.questions) ? body.questions.length : 0,
          questions: Array.isArray(body.questions) ? body.questions : []
        };
        await env.DB.prepare(
          `INSERT OR REPLACE INTO mock_tests
           (test_id, category, title_en, title_hi, duration_mins, total_marks, negative_marking, is_paid, questions_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          String(body.test_id),
          String(body.category || "General"),
          String(body.title_en || ""),
          String(body.title_hi || body.title_en || ""),
          Number(body.duration_mins || 60),
          Number(body.total_marks || 100),
          Number(body.negative_marking || 0),
          Number(body.is_paid ? 1 : 0),
          JSON.stringify(metaPayload)
        ).run();
        return jsonResponse({ ok: true, test_id: body.test_id });
      }

      // Admin delete mock / live test from D1
      if (path === "/api/tests/delete" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        const body = await request.json();
        const testId = String(body.test_id || "").trim();
        if (!testId) return jsonResponse({ ok: false, error: "test_id required" }, 400);
        await env.DB.prepare("DELETE FROM mock_tests WHERE test_id = ?").bind(testId).run();
        return jsonResponse({ ok: true, deleted: testId });
      }

      // Submit & fetch test results
      if (path === "/api/results" && request.method === "GET") {
        const loginId = url.searchParams.get("login_id") || "";
        const testId = url.searchParams.get("test_id") || "";
        let sql = "SELECT * FROM test_results WHERE 1=1";
        const binds = [];
        if (loginId) { sql += " AND login_id = ?"; binds.push(loginId); }
        if (testId) { sql += " AND test_id = ?"; binds.push(testId); }
        sql += " ORDER BY score DESC, submitted_at DESC LIMIT 200";
        const res = await env.DB.prepare(sql).bind(...binds).all();
        return jsonResponse({ ok: true, results: res.results || [] });
      }

      if (path === "/api/results" && request.method === "POST") {
        const body = await request.json();
        await env.DB.prepare(
          `INSERT INTO test_results
           (test_id, login_id, student_name, score, correct_count, wrong_count, skipped_count, accuracy)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          String(body.test_id || ""),
          String(body.login_id || ""),
          String(body.student_name || ""),
          Number(body.score || 0),
          Number(body.correct_count || 0),
          Number(body.wrong_count || 0),
          Number(body.skipped_count || 0),
          Number(body.accuracy || 0)
        ).run();

        return jsonResponse({ ok: true, message: "Result saved" });
      }

      // Content posts (current affairs, jobs, notes)
      if (path === "/api/content" && request.method === "GET") {
        await ensureContentPostsTable(env);
        const postType = url.searchParams.get("type") || "";
        let sql = "SELECT * FROM content_posts WHERE 1=1";
        const binds = [];
        if (postType) { sql += " AND post_type = ?"; binds.push(postType); }
        sql += " ORDER BY created_at DESC LIMIT 150";
        const res = await env.DB.prepare(sql).bind(...binds).all();
        return jsonResponse({ ok: true, posts: res.results || [] });
      }

      if (path === "/api/content" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        await ensureContentPostsTable(env);
        const body = await request.json();
        await env.DB.prepare(
          `INSERT OR REPLACE INTO content_posts
           (post_id, post_type, category, title_en, title_hi, body_en, body_hi, meta_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          String(body.post_id),
          String(body.post_type || "job"),
          String(body.category || ""),
          String(body.title_en || ""),
          String(body.title_hi || ""),
          String(body.body_en || ""),
          String(body.body_hi || ""),
          JSON.stringify(body.meta || {})
        ).run();
        return jsonResponse({ ok: true, post_id: body.post_id });
      }


      if (path === "/api/content/delete" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        await ensureContentPostsTable(env);
        const body = await request.json();
        const postId = String(body.post_id || "").trim();
        if (!postId) return jsonResponse({ ok: false, error: "post_id required" }, 400);
        await env.DB.prepare("DELETE FROM content_posts WHERE post_id = ?").bind(postId).run();
        return jsonResponse({ ok: true, deleted: postId });
      }

      // Subject-wise PYQs (public/free access, supports multi-exam & year metadata)
      if (path === "/api/pyqs" && request.method === "GET") {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS pyq_questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pyq_id TEXT UNIQUE,
            subject TEXT,
            topic TEXT,
            exam_year TEXT,
            question_en TEXT,
            question_hi TEXT,
            options_json TEXT,
            correct_option TEXT,
            explanation_en TEXT,
            explanation_hi TEXT,
            created_at TEXT DEFAULT (datetime('now'))
          )`
        ).run();

        const subject = url.searchParams.get("subject") || "";
        const topic = url.searchParams.get("topic") || "";
        const qText = (url.searchParams.get("q") || "").trim().toLowerCase();

        let sql = "SELECT * FROM pyq_questions WHERE 1=1";
        const binds = [];
        if (subject) { sql += " AND subject = ?"; binds.push(subject); }
        if (topic) { sql += " AND topic = ?"; binds.push(topic); }
        sql += " ORDER BY id DESC LIMIT 500";

        const res = await env.DB.prepare(sql).bind(...binds).all();
        let rows = (res.results || []).map((r) => ({
          ...r,
          options: parseJsonSafe(r.options_json, [])
        }));
        if (qText) {
          rows = rows.filter((r) =>
            String(r.question_en || "").toLowerCase().includes(qText) ||
            String(r.question_hi || "").toLowerCase().includes(qText) ||
            String(r.exam_year || "").toLowerCase().includes(qText) ||
            String(r.topic || "").toLowerCase().includes(qText)
          );
        }
        return jsonResponse({ ok: true, count: rows.length, pyqs: rows });
      }

      if (path === "/api/pyqs/bulk" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS pyq_questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pyq_id TEXT UNIQUE,
            subject TEXT,
            topic TEXT,
            exam_year TEXT,
            question_en TEXT,
            question_hi TEXT,
            options_json TEXT,
            correct_option TEXT,
            explanation_en TEXT,
            explanation_hi TEXT,
            created_at TEXT DEFAULT (datetime('now'))
          )`
        ).run();

        const body = await request.json();
        const items = Array.isArray(body.pyqs) ? body.pyqs : [];
        if (!items.length) return jsonResponse({ ok: false, error: "pyqs array required" }, 400);

        const stmts = items.map((item, idx) =>
          env.DB.prepare(
            `INSERT OR REPLACE INTO pyq_questions
             (pyq_id, subject, topic, exam_year, question_en, question_hi, options_json, correct_option, explanation_en, explanation_hi)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            String(item.pyq_id || `pyq_${Date.now()}_${idx}`),
            String(item.subject || "General"),
            String(item.topic || "General"),
            String(item.exam_year || ""),
            String(item.question_en || ""),
            String(item.question_hi || ""),
            JSON.stringify(Array.isArray(item.options) ? item.options : []),
            String(item.correct_option || "A"),
            String(item.explanation_en || ""),
            String(item.explanation_hi || "")
          )
        );
        await env.DB.batch(stmts);
        return jsonResponse({ ok: true, inserted: items.length });
      }

      if (path === "/api/pyqs/delete" && request.method === "POST") {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: "Unauthorized admin key" }, 401);
        }
        const body = await request.json();
        const ids = Array.isArray(body.pyq_ids) ? body.pyq_ids : (body.pyq_id ? [body.pyq_id] : []);
        if (!ids.length) return jsonResponse({ ok: false, error: "pyq_id required" }, 400);
        const stmts = ids.map((id) => env.DB.prepare("DELETE FROM pyq_questions WHERE pyq_id = ?").bind(String(id)));
        await env.DB.batch(stmts);
        return jsonResponse({ ok: true, deleted: ids.length });
      }


      // Server-side Razorpay payment verification & Pro Pass activation
      if (path === "/api/verify-payment" && request.method === "POST") {
        const body = await request.json();
        const paymentId = String(body.razorpay_payment_id || "").trim();
        const loginId = String(body.login_id || "").trim().toUpperCase();
        const planLabel = String(body.plan_label || "12 Months Pass").trim();
        const validityDays = Math.max(1, Number(body.validity_days || 365));
        const expectedAmountPaise = Math.max(100, Math.round(Number(body.expected_amount || 0) * 100));

        if (!paymentId || !loginId) {
          return jsonResponse({ ok: false, error: "payment_id and login_id are required" }, 400);
        }

        await ensureContentPostsTable(env);
        // Prevent duplicate replay of same paymentId
        const existingPay = await env.DB.prepare(
          "SELECT id FROM content_posts WHERE post_id = ?"
        ).bind("pay_" + paymentId).first();
        if (existingPay) {
          return jsonResponse({ ok: false, error: "Payment ID already processed" }, 409);
        }

        const rzpKeyId = env.RAZORPAY_KEY_ID || "";
        const rzpKeySecret = env.RAZORPAY_KEY_SECRET || "";
        let verifiedAmountRupees = Number(body.expected_amount || 0);

        if (rzpKeyId && rzpKeySecret) {
          const authHeader = "Basic " + btoa(`${rzpKeyId}:${rzpKeySecret}`);
          const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
            method: "GET",
            headers: { "Authorization": authHeader }
          });
          if (!rzpRes.ok) {
            return jsonResponse({ ok: false, error: "Razorpay payment verification failed" }, 402);
          }
          const rzpData = await rzpRes.json();
          const validStatus = rzpData.status === "captured" || rzpData.status === "authorized";
          if (!validStatus || Number(rzpData.amount || 0) < expectedAmountPaise) {
            return jsonResponse({ ok: false, error: "Payment status or amount mismatch" }, 402);
          }
          verifiedAmountRupees = Number(rzpData.amount || 0) / 100;
        }

        const expDate = new Date(Date.now() + validityDays * 86400000).toISOString().split("T")[0];
        await env.DB.prepare(
          `UPDATE students SET is_paid = 1, plan_name = ?, expiry_date = ? WHERE UPPER(login_id) = ?`
        ).bind(planLabel, expDate, loginId).run();

        await env.DB.prepare(
          `INSERT OR REPLACE INTO content_posts (post_id, post_type, category, title_en, title_hi, body_en, body_hi, meta_json)
           VALUES (?, 'payment', ?, ?, ?, ?, ?, ?)`
        ).bind(
          "pay_" + paymentId,
          planLabel,
          paymentId,
          loginId,
          String(verifiedAmountRupees),
          expDate,
          JSON.stringify({ loginId, paymentId, planLabel, validityDays, amount: verifiedAmountRupees, verifiedAt: new Date().toISOString() })
        ).run();

        return jsonResponse({
          ok: true,
          verified: true,
          login_id: loginId,
          expiry_date: expDate,
          amount: verifiedAmountRupees
        });
      }

      return jsonResponse({ ok: false, error: "Route not found" }, 404);
    } catch (err) {
      return jsonResponse({ ok: false, error: err.message || "Server error" }, 500);
    }
  }
};
