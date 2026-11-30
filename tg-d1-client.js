// TaiyariGhar Frontend D1 & Google Auth Client (tg-d1-client.js)
(function () {
  const WORKER_BASE = window.TG_WORKER_URL || "https://taiyarighar-api.taiyarighar.workers.dev";
  const DEFAULT_CLIENT_ID = "329150812714-dalug64u1euu0euesbucssimp13jt6or.apps.googleusercontent.com";
  const SESSION_KEY = "tg_d1_session_v1";

  const FALLBACK_GROUP_D_PYPS = [
    {
      id: 101,
      exam_key: "rrb_group_d",
      exam_name: "RRB Group D",
      year_label: "2025",
      shift_label: "All Shifts",
      title: "RRB Group D Previous Year Paper 2025 Set",
      resource_url: "https://drive.google.com/drive/folders/rrb-group-d-pyp-2025",
      source_type: "drive",
    },
    {
      id: 102,
      exam_key: "rrb_group_d",
      exam_name: "RRB Group D",
      year_label: "2024",
      shift_label: "All Shifts",
      title: "RRB Group D Previous Year Paper 2024 Set",
      resource_url: "https://drive.google.com/drive/folders/rrb-group-d-pyp-2024",
      source_type: "drive",
    },
    {
      id: 103,
      exam_key: "rrb_group_d",
      exam_name: "RRB Group D",
      year_label: "2022",
      shift_label: "CBT Shifts",
      title: "RRB Group D Previous Year Paper 2022 Set",
      resource_url: "https://drive.google.com/drive/folders/rrb-group-d-pyp-2022",
      source_type: "drive",
    },
    {
      id: 104,
      exam_key: "rrb_group_d",
      exam_name: "RRB Group D",
      year_label: "2018",
      shift_label: "CBT Shifts",
      title: "RRB Group D Previous Year Paper 2018 Set",
      resource_url: "https://drive.google.com/drive/folders/rrb-group-d-pyp-2018",
      source_type: "drive",
    },
  ];

  function getLetterAvatar(name = "") {
    const cleaned = String(name || "").trim();
    if (!cleaned) return "T";
    const match = cleaned.match(/[A-Za-z0-9\u0900-\u097F]/);
    return (match ? match[0] : cleaned[0]).toUpperCase();
  }

  function calcCompletion(student = {}) {
    let pct = 40;
    if (student.name && String(student.name).trim().length >= 2) pct += 15;
    if (student.mobile && String(student.mobile).replace(/\D/g, "").length >= 10) pct += 20;
    if (student.target_exam && String(student.target_exam).trim().length > 0) pct += 15;
    if ((student.city && String(student.city).trim().length > 0) || (student.state && String(student.state).trim().length > 0)) pct += 10;
    return Math.min(100, pct);
  }

  function saveSession(student) {
    const normalized = {
      ...student,
      avatar_letter: student.avatar_letter || getLetterAvatar(student.name),
      profile_completion: Number(student.profile_completion || calcCompletion(student)),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent("tg:session-updated", { detail: normalized }));
    return normalized;
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new CustomEvent("tg:session-updated", { detail: null }));
  }

  async function apiPost(path, payload) {
    const res = await fetch(`${WORKER_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
    });
    return res.json();
  }

  async function apiGet(path) {
    const res = await fetch(`${WORKER_BASE}${path}`);
    return res.json();
  }

  async function loadGoogleSdk() {
    if (window.google && window.google.accounts && window.google.accounts.id) return true;
    return new Promise((resolve) => {
      if (document.getElementById("tg-gsi-script")) {
        setTimeout(() => resolve(Boolean(window.google && window.google.accounts)), 500);
        return;
      }
      const s = document.createElement("script");
      s.id = "tg-gsi-script";
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function triggerGoogleSignIn(mode = "register") {
    const cfg = await apiGet("/api/config").catch(() => ({}));
    const clientId = cfg.google_client_id || DEFAULT_CLIENT_ID;
    const loaded = await loadGoogleSdk();

    return new Promise((resolve) => {
      if (!loaded || !window.google?.accounts?.id) {
        resolve({ ok: false, dismissed: true, reason: "Google sign-in unavailable" });
        return;
      }

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response || !response.credential) {
            resolve({ ok: false, dismissed: true });
            return;
          }
          const authRes = await apiPost("/api/auth/google", {
            mode,
            credential: response.credential,
          });
          if (authRes.ok && authRes.student) {
            const student = saveSession(authRes.student);
            resolve({ ok: true, student, isNewUser: Boolean(authRes.is_new_user) });
          } else {
            resolve({
              ok: false,
              code: authRes.code || "AUTH_ERROR",
              error: authRes.message || authRes.error || "Sign-in could not be completed",
            });
          }
        },
      });

      // Render a temporary hidden/modal trigger or prompt
      window.google.accounts.id.prompt((notification) => {
        if (notification.isDismissedMoment() || notification.isNotDisplayed()) {
          resolve({ ok: false, dismissed: true });
        }
      });
    });
  }

  async function sendManualOtp(email, appsScriptUrl) {
    const targetUrl = appsScriptUrl || window.TG_APPS_SCRIPT_URL;
    if (!targetUrl) return { ok: false, error: "OTP service endpoint not configured" };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    sessionStorage.setItem("tg_pending_otp", JSON.stringify({ email: email.toLowerCase().trim(), code, exp: Date.now() + 5 * 60 * 1000 }));
    try {
      await fetch(targetUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_otp", email, otp: code }),
      });
      return { ok: true, sent: true };
    } catch {
      return { ok: false, error: "Could not send OTP right now" };
    }
  }

  function verifyManualOtp(email, enteredOtp) {
    try {
      const raw = sessionStorage.getItem("tg_pending_otp");
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (Date.now() > parsed.exp) return false;
      return parsed.email === String(email || "").toLowerCase().trim() && String(enteredOtp || "").trim() === parsed.code;
    } catch {
      return false;
    }
  }

  async function updateStudentProfile(fields = {}) {
    const current = getSession() || {};
    const payload = {
      tg_id: current.tg_id,
      email: current.email,
      ...fields,
    };
    const res = await apiPost("/api/profile/update", payload);
    if (res.ok && res.student) {
      return { ok: true, student: saveSession(res.student) };
    }
    return { ok: false, error: res.error || "Profile update failed" };
  }

  async function fetchPyps(examKey = "rrb_group_d") {
    try {
      const data = await apiGet(`/api/pyps?exam=${encodeURIComponent(examKey)}`);
      if (data.ok && Array.isArray(data.pyps) && data.pyps.length > 0) {
        return data.pyps;
      }
    } catch {
      // Fallback below keeps RRB Group D PYP cards visible even during transient network issues
    }
    if (examKey === "rrb_group_d") return FALLBACK_GROUP_D_PYPS;
    return [];
  }

  function renderProfileBadge(container) {
    if (!container) return;
    const student = getSession();
    if (!student) {
      container.innerHTML = `<button type="button" class="tg-auth-trigger" data-tg-auth="register">Register / Login</button>`;
      return;
    }
    const letter = getLetterAvatar(student.name);
    const pct = calcCompletion(student);
    container.innerHTML = `
      <div class="tg-user-pill">
        <span class="tg-letter-avatar" aria-hidden="true">${letter}</span>
        <span class="tg-user-meta">
          <strong>${student.name || student.tg_id}</strong>
          <small>Profile ${pct}% complete</small>
        </span>
        <button type="button" class="tg-complete-profile-btn" data-tg-open-profile="true">Complete Profile</button>
      </div>
    `;
  }

  window.TaiyariGharD1 = {
    workerBase: WORKER_BASE,
    getLetterAvatar,
    calcCompletion,
    saveSession,
    getSession,
    clearSession,
    triggerGoogleSignIn,
    sendManualOtp,
    verifyManualOtp,
    apiPost,
    apiGet,
    updateStudentProfile,
    fetchPyps,
    renderProfileBadge,
  };
})();
