// TaiyariGhar Clean Auth Client (Google Sign-In, Register via Gmail OTP, Direct Gmail Login & Password Login)
(function () {
  const WORKER_BASE = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
  const DEFAULT_CLIENT_ID = "329150812714-dalug64u1euu0euesbucssimp13jt6or.apps.googleusercontent.com";
  const APPS_SCRIPT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxvoU_mH8BjfE7QdC_UOQyzDfmJsUoVcIvq9Kp3VtXutzYTFRFY0vXpzw6Uv2XAjnng5Q/exec";

  let pendingRegOtp = "";
  let pendingRegEmail = "";
  let pendingRegExp = 0;

  function injectClientStyles() {
    if (document.getElementById("tg-google-d1-styles")) return;
    const st = document.createElement("style");
    st.id = "tg-google-d1-styles";
    st.textContent = `
      .tg-gauth-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;z-index:10050;padding:16px}
      .tg-gauth-card{background:#fff;color:#0f172a;width:100%;max-width:420px;border-radius:14px;padding:24px;box-shadow:0 20px 45px rgba(15,23,42,.24);position:relative;max-height:92vh;overflow-y:auto}
      body.tg-dark .tg-gauth-card{background:#1e293b;color:#f1f5f9;border:1px solid #334155}
      .tg-gauth-close{position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:50%;border:none;background:#f1f5f9;color:#334155;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center}
      .tg-gauth-tabs{display:flex;gap:8px;margin-bottom:14px}
      .tg-gauth-tab{flex:1;padding:9px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:600;font-size:13.5px;cursor:pointer;color:#334155}
      .tg-gauth-tab.active{background:#2563eb;color:#fff;border-color:#2563eb}
      .tg-gauth-divider{display:flex;align-items:center;gap:10px;margin:12px 0;font-size:12px;color:#64748b}
      .tg-gauth-divider::before,.tg-gauth-divider::after{content:"";flex:1;height:1px;background:#e2e8f0}
      .tg-gauth-group{margin-bottom:10px}
      .tg-gauth-group label{display:block;font-size:12px;font-weight:600;margin-bottom:4px;color:#334155}
      body.tg-dark .tg-gauth-group label{color:#cbd5e1}
      .tg-gauth-group input,.tg-gauth-group select{width:100%;padding:9px 11px;border:1px solid #cbd5e1;border-radius:8px;font-size:13.5px;box-sizing:border-box}
      .tg-gauth-msg{font-size:12.5px;margin-top:8px;color:#dc2626;font-weight:500}
      .tg-gauth-msg.ok{color:#15803d}
      .tg-prof-bar-wrap{margin:8px 0 10px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px}
      .tg-prof-bar-track{height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:5px 0 7px}
      .tg-prof-bar-fill{height:100%;background:#2563eb;border-radius:999px;transition:width .25s ease}
    `;
    document.head.appendChild(st);
  }

  function getLetterAvatar(name = "") {
    const clean = String(name || "").trim();
    if (!clean) return "T";
    const m = clean.match(/[A-Za-z0-9\u0900-\u097F]/);
    return (m ? m[0] : clean[0]).toUpperCase();
  }

  function calcProfilePct(st = {}) {
    if (typeof st.profile_completion === "number" && st.profile_completion >= 40) return Math.min(100, st.profile_completion);
    let pct = 40;
    if (st.name && String(st.name).trim().length >= 2) pct += 15;
    if (st.mobile && String(st.mobile).replace(/\D/g, "").length >= 10) pct += 20;
    if ((st.targetExam || st.target_exam) && String(st.targetExam || st.target_exam).trim().length > 0) pct += 15;
    if ((st.cityState || st.city_state) && String(st.cityState || st.city_state).trim().length > 0) pct += 10;
    return Math.min(100, pct);
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem("tg_user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function applyStudentSession(studentObj, isNewUser = false) {
    const normalized = {
      docId: studentObj.login_id || studentObj.loginId || "",
      loginId: studentObj.login_id || studentObj.loginId || "",
      name: studentObj.name || "Candidate",
      email: studentObj.email || "",
      mobile: studentObj.mobile || "",
      targetExam: studentObj.target_exam || studentObj.targetExam || "",
      cityState: studentObj.city_state || studentObj.cityState || "",
      isPaid: Boolean(Number(studentObj.is_paid || 0) === 1 || studentObj.isPaid),
      expiry: studentObj.expiry_date || studentObj.expiry || "",
      avatarLetter: studentObj.avatar_letter || getLetterAvatar(studentObj.name),
      profileCompletion: calcProfilePct(studentObj)
    };
    localStorage.setItem("tg_user", JSON.stringify(normalized));

    const headerAuth = document.getElementById("headerAuth");
    const headerProfile = document.getElementById("headerProfile");
    if (headerAuth) headerAuth.classList.add("hide");
    if (headerProfile) headerProfile.classList.remove("hide");

    const navName = document.getElementById("navStudentName");
    const navAvatar = document.getElementById("navAvatarCircle");
    const popAvatar = document.getElementById("popAvatarLg");
    const popName = document.getElementById("popStudentName");
    const popId = document.getElementById("popStudentId");
    const popEmail = document.getElementById("popStudentEmail");
    const popMobile = document.getElementById("popStudentMobile");

    if (navName) navName.innerText = normalized.name.split(" ")[0];
    if (navAvatar) navAvatar.innerText = normalized.avatarLetter;
    if (popAvatar) popAvatar.innerText = normalized.avatarLetter;
    if (popName) popName.innerText = normalized.name;
    if (popId) popId.innerText = "ID: " + normalized.loginId + " • Profile " + normalized.profileCompletion + "%";
    if (popEmail) popEmail.innerText = normalized.email || "Not Set";
    if (popMobile) popMobile.innerText = normalized.mobile || "Not Set";

    injectProfileCompletionWidget(normalized);
    window.dispatchEvent(new CustomEvent("tg:d1-auth-success", { detail: { student: normalized, isNewUser } }));
    return normalized;
  }

  function injectProfileCompletionWidget(student) {
    const popCard = document.getElementById("profilePopoverCard");
    if (!popCard || !student) return;
    let box = document.getElementById("tgProfileCompletionBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "tgProfileCompletionBox";
      box.className = "tg-prof-bar-wrap";
      const header = popCard.querySelector(".popover-header");
      if (header && header.nextSibling) {
        popCard.insertBefore(box, header.nextSibling);
      } else {
        popCard.prepend(box);
      }
    }
    const pct = calcProfilePct(student);
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:700;color:#1e293b;">
        <span>Profile Completion</span>
        <span style="color:#2563eb;">${pct}%</span>
      </div>
      <div class="tg-prof-bar-track"><div class="tg-prof-bar-fill" style="width:${pct}%;"></div></div>
      <button type="button" class="btn btn-outline" style="width:100%;font-size:12px;padding:6px 10px;" onclick="window.TaiyariGharAuth.openCompleteProfileModal(); closeProfilePopover();">
        ${pct < 100 ? "Complete Profile" : "Edit Profile"}
      </button>
    `;
  }

  function loadGoogleIdentitySdk() {
    if (window.google?.accounts?.id) return Promise.resolve(true);
    return new Promise((resolve) => {
      const existing = document.getElementById("tg-gsi-sdk");
      if (existing) {
        let tries = 0;
        const iv = setInterval(() => {
          tries++;
          if (window.google?.accounts?.id) { clearInterval(iv); resolve(true); }
          else if (tries > 15) { clearInterval(iv); resolve(false); }
        }, 200);
        return;
      }
      const sc = document.createElement("script");
      sc.id = "tg-gsi-sdk";
      sc.src = "https://accounts.google.com/gsi/client";
      sc.async = true;
      sc.defer = true;
      sc.onload = () => resolve(Boolean(window.google?.accounts?.id));
      sc.onerror = () => resolve(false);
      document.head.appendChild(sc);
    });
  }

  async function verifyGoogleCredentialWithWorker(credential, mode) {
    const res = await fetch(`${WORKER_BASE}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential, mode })
    });
    return res.json();
  }

  async function sendRegOtpToGmail(email) {
    pendingRegEmail = email.toLowerCase().trim();
    pendingRegOtp = String(Math.floor(100000 + Math.random() * 900000));
    pendingRegExp = Date.now() + 10 * 60 * 1000;
    await fetch(APPS_SCRIPT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "send_otp",
        email: pendingRegEmail,
        otp: pendingRegOtp,
        purpose: "Registration Verification"
      })
    });
  }

  function openGoogleFirstModal(initialMode = "register", bannerMsg = "") {
    injectClientStyles();
    let mode = initialMode === "login" ? "login" : "register";

    const existing = document.getElementById("tgGoogleAuthModal");
    if (existing) existing.remove();

    const backdrop = document.createElement("div");
    backdrop.id = "tgGoogleAuthModal";
    backdrop.className = "tg-gauth-backdrop";
    backdrop.innerHTML = `
      <div class="tg-gauth-card" role="dialog" aria-modal="true">
        <button type="button" class="tg-gauth-close" aria-label="Close">✕</button>
        <div id="tgModalHeading" style="font-size:18px;font-weight:700;margin-bottom:4px;">${mode === "register" ? "Register" : "Login"}</div>
        <div style="font-size:12.5px;color:#64748b;margin-bottom:12px;">${mode === "register" ? "Create your account with Google or Gmail." : "Sign in with Google, Gmail, or Password."}</div>

        <div class="tg-gauth-tabs">
          <button type="button" class="tg-gauth-tab ${mode === "register" ? "active" : ""}" data-mode="register">Register</button>
          <button type="button" class="tg-gauth-tab ${mode === "login" ? "active" : ""}" data-mode="login">Login</button>
        </div>

        <div id="tgGsiButtonRender" style="display:flex;justify-content:center;align-items:center;min-height:44px;"></div>

        <!-- REGISTER VIEW: Full Name + Mobile (optional now) + Gmail OTP -->
        <div id="tgRegisterPane" style="display:${mode === "register" ? "block" : "none"};">
          <div class="tg-gauth-divider">or register with Gmail</div>
          <div class="tg-gauth-group">
            <label>Full Name *</label>
            <input type="text" id="tgRegName" placeholder="Enter your full name" />
          </div>
          <div class="tg-gauth-group">
            <label>Mobile Number (Optional now)</label>
            <input type="tel" id="tgRegMobile" maxlength="10" placeholder="10-digit mobile number" />
          </div>
          <div class="tg-gauth-group">
            <label>Gmail Address *</label>
            <div style="display:flex;gap:8px;">
              <input type="email" id="tgRegEmail" placeholder="yourname@gmail.com" style="flex:1;" />
              <button type="button" class="btn btn-primary" id="tgRegSendOtpBtn" style="white-space:nowrap;">Send OTP</button>
            </div>
          </div>
          <div class="tg-gauth-group" id="tgRegOtpRow" style="display:none;">
            <label>6-Digit OTP *</label>
            <div style="display:flex;gap:8px;">
              <input type="text" id="tgRegOtpInput" maxlength="6" placeholder="6-digit OTP" style="flex:1;letter-spacing:2px;font-weight:700;" />
              <button type="button" class="btn btn-accent" id="tgRegVerifyBtn">Create Account</button>
            </div>
          </div>
        </div>

        <!-- LOGIN VIEW: Direct Gmail Login OR Password Login (NO OTP login option) -->
        <div id="tgLoginPane" style="display:${mode === "login" ? "block" : "none"};">
          <div class="tg-gauth-divider">or login with Gmail</div>
          <div class="tg-gauth-group">
            <label>Registered Gmail Address</label>
            <div style="display:flex;gap:8px;">
              <input type="email" id="tgDirectLoginEmail" placeholder="yourname@gmail.com" style="flex:1;" />
              <button type="button" class="btn btn-primary" id="tgDirectLoginBtn" style="white-space:nowrap;">Login with Gmail</button>
            </div>
          </div>

          <div class="tg-gauth-divider">or login with password</div>
          <div class="tg-gauth-group">
            <label>Email, Mobile, or Student ID</label>
            <input type="text" id="tgPassLoginId" placeholder="Enter Email, Mobile, or Student ID" />
          </div>
          <div class="tg-gauth-group">
            <label>Password</label>
            <input type="password" id="tgPassLoginPwd" placeholder="Enter your password" />
          </div>
          <button type="button" class="btn btn-outline" id="tgPassLoginBtn" style="width:100%;padding:9px 12px;">Login with Password</button>
        </div>

        <div class="tg-gauth-msg" id="tgGauthStatusMsg">${bannerMsg}</div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const statusEl = backdrop.querySelector("#tgGauthStatusMsg");
    const headingEl = backdrop.querySelector("#tgModalHeading");
    backdrop.querySelector(".tg-gauth-close").onclick = () => backdrop.remove();
    backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };

    const renderGoogleBtn = (gsiOk, clientId) => {
      const slot = backdrop.querySelector("#tgGsiButtonRender");
      if (!slot) return;
      if (!gsiOk || !window.google?.accounts?.id) {
        slot.innerHTML = "";
        return;
      }
      slot.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp) => {
          statusEl.className = "tg-gauth-msg ok";
          statusEl.textContent = "Signing in with Google...";
          try {
            const data = await verifyGoogleCredentialWithWorker(resp.credential, mode);
            if (data.ok && data.student) {
              applyStudentSession(data.student, Boolean(data.is_new_user));
              backdrop.remove();
            } else {
              statusEl.className = "tg-gauth-msg";
              statusEl.textContent = data.message || data.error || "Sign-in could not be completed.";
            }
          } catch {
            statusEl.className = "tg-gauth-msg";
            statusEl.textContent = "Network error during Google sign-in.";
          }
        }
      });
      window.google.accounts.id.renderButton(slot, {
        theme: "outline",
        size: "large",
        width: 350,
        text: mode === "register" ? "signup_with" : "signin_with"
      });
    };

    const setActiveTab = (nextMode) => {
      mode = nextMode === "login" ? "login" : "register";
      headingEl.textContent = mode === "register" ? "Register" : "Login";
      backdrop.querySelectorAll(".tg-gauth-tab").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
      backdrop.querySelector("#tgRegisterPane").style.display = mode === "register" ? "block" : "none";
      backdrop.querySelector("#tgLoginPane").style.display = mode === "login" ? "block" : "none";
      statusEl.textContent = "";
      if (window.google?.accounts?.id) {
        renderGoogleBtn(true, DEFAULT_CLIENT_ID);
      }
    };

    backdrop.querySelectorAll(".tg-gauth-tab").forEach((btn) => {
      btn.onclick = () => setActiveTab(btn.dataset.mode);
    });

    Promise.all([
      loadGoogleIdentitySdk(),
      fetch(`${WORKER_BASE}/api/config`).then(r => r.json()).catch(() => ({}))
    ]).then(([gsiOk, cfg]) => {
      renderGoogleBtn(gsiOk, cfg.google_client_id || DEFAULT_CLIENT_ID);
    });

    // Register -> Send 6-digit OTP to Gmail
    backdrop.querySelector("#tgRegSendOtpBtn").onclick = async () => {
      const name = backdrop.querySelector("#tgRegName").value.trim();
      const email = backdrop.querySelector("#tgRegEmail").value.trim().toLowerCase();
      if (!name) {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = "Please enter your Full Name.";
        return;
      }
      if (!email || !email.includes("@")) {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = "Please enter a valid Gmail address.";
        return;
      }
      statusEl.className = "tg-gauth-msg ok";
      statusEl.textContent = "Sending OTP...";
      try {
        const chk = await fetch(`${WORKER_BASE}/api/auth/check-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "register", email })
        }).then(r => r.json());
        if (!chk.ok && chk.code === "ACCOUNT_EXISTS") {
          statusEl.className = "tg-gauth-msg";
          statusEl.textContent = "This Gmail is already registered. Please login.";
          return;
        }
        await sendRegOtpToGmail(email);
        backdrop.querySelector("#tgRegOtpRow").style.display = "block";
        statusEl.textContent = "OTP sent to " + email + ".";
      } catch (err) {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = "Could not send OTP: " + err.message;
      }
    };

    // Register -> Verify OTP & Create Account
    backdrop.querySelector("#tgRegVerifyBtn").onclick = async () => {
      const name = backdrop.querySelector("#tgRegName").value.trim();
      const mobile = backdrop.querySelector("#tgRegMobile").value.trim();
      const email = backdrop.querySelector("#tgRegEmail").value.trim().toLowerCase();
      const code = backdrop.querySelector("#tgRegOtpInput").value.trim();
      if (!pendingRegOtp || email !== pendingRegEmail || code !== pendingRegOtp || Date.now() > pendingRegExp) {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = "Invalid or expired OTP.";
        return;
      }
      statusEl.className = "tg-gauth-msg ok";
      statusEl.textContent = "Creating account...";
      const res = await fetch(`${WORKER_BASE}/api/auth/email-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "register", email, name, mobile })
      }).then(r => r.json());
      if (res.ok && res.student) {
        applyStudentSession(res.student, true);
        backdrop.remove();
      } else {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = res.message || res.error || "Registration failed.";
      }
    };

    // Login -> Direct Login with Registered Gmail (No OTP)
    backdrop.querySelector("#tgDirectLoginBtn").onclick = async () => {
      const email = backdrop.querySelector("#tgDirectLoginEmail").value.trim().toLowerCase();
      if (!email || !email.includes("@")) {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = "Please enter your registered Gmail address.";
        return;
      }
      statusEl.className = "tg-gauth-msg ok";
      statusEl.textContent = "Logging in...";
      const res = await fetch(`${WORKER_BASE}/api/auth/direct-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      }).then(r => r.json());
      if (res.ok && res.student) {
        applyStudentSession(res.student, false);
        backdrop.remove();
      } else {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = res.message || res.error || "No account found with this Gmail. Please register first.";
      }
    };

    // Login -> Login with Password
    backdrop.querySelector("#tgPassLoginBtn").onclick = async () => {
      const idVal = backdrop.querySelector("#tgPassLoginId").value.trim();
      const pwdVal = backdrop.querySelector("#tgPassLoginPwd").value;
      if (!idVal || !pwdVal) {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = "Please enter your login ID and password.";
        return;
      }
      const loginIdField = document.getElementById("loginId");
      const loginPassField = document.getElementById("loginPass");
      if (loginIdField) loginIdField.value = idVal;
      if (loginPassField) loginPassField.value = pwdVal;
      backdrop.remove();
      if (typeof window.doLogin === "function") {
        window.doLogin();
      }
    };
  }

  function openCompleteProfileModal() {
    injectClientStyles();
    const st = getStoredUser();
    if (!st) return openGoogleFirstModal("register");

    const old = document.getElementById("tgCompleteProfileModal");
    if (old) old.remove();

    const pct = calcProfilePct(st);
    const modal = document.createElement("div");
    modal.id = "tgCompleteProfileModal";
    modal.className = "tg-gauth-backdrop";
    modal.innerHTML = `
      <div class="tg-gauth-card" role="dialog" aria-modal="true">
        <button type="button" class="tg-gauth-close" aria-label="Close">✕</button>
        <div style="font-size:17px;font-weight:700;margin-bottom:4px;">Complete Your Profile (${pct}%)</div>
        <div style="font-size:12.5px;color:#64748b;margin-bottom:12px;">Add your target exam and contact details now, or skip and complete later.</div>
        <div class="tg-gauth-group"><label>Full Name</label><input type="text" id="tgCpName" value="${st.name || ""}" /></div>
        <div class="tg-gauth-group"><label>Mobile Number</label><input type="tel" id="tgCpMobile" maxlength="10" value="${st.mobile || ""}" placeholder="10-digit mobile number" /></div>
        <div class="tg-gauth-group"><label>Target Exam</label><input type="text" id="tgCpExam" value="${st.targetExam || ""}" placeholder="e.g. RRB Group D, SSC CGL, UP Police" /></div>
        <div class="tg-gauth-group"><label>City &amp; State</label><input type="text" id="tgCpCity" value="${st.cityState || ""}" placeholder="e.g. Lakhimpur Kheri, Uttar Pradesh" /></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button type="button" class="btn btn-primary" id="tgCpSaveBtn" style="flex:1;">Save Profile</button>
          <button type="button" class="btn btn-outline" id="tgCpLaterBtn" style="flex:1;">Complete Later</button>
        </div>
        <div class="tg-gauth-msg" id="tgCpStatus"></div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector(".tg-gauth-close").onclick = () => modal.remove();
    modal.querySelector("#tgCpLaterBtn").onclick = () => modal.remove();
    modal.querySelector("#tgCpSaveBtn").onclick = async () => {
      const statusEl = modal.querySelector("#tgCpStatus");
      const res = await fetch(`${WORKER_BASE}/api/student/profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login_id: st.loginId,
          email: st.email,
          name: modal.querySelector("#tgCpName").value.trim(),
          mobile: modal.querySelector("#tgCpMobile").value.trim(),
          target_exam: modal.querySelector("#tgCpExam").value.trim(),
          city_state: modal.querySelector("#tgCpCity").value.trim()
        })
      }).then(r => r.json());

      if (res.ok && res.student) {
        applyStudentSession(res.student, false);
        statusEl.className = "tg-gauth-msg ok";
        statusEl.textContent = "Saved! Profile completion is now " + res.student.profile_completion + "%.";
        setTimeout(() => modal.remove(), 650);
      } else {
        statusEl.className = "tg-gauth-msg";
        statusEl.textContent = res.error || "Could not save profile.";
      }
    };
  }

  window.TaiyariGharAuth = {
    openGoogleFirstModal,
    openCompleteProfileModal,
    applyStudentSession,
    getStoredUser,
    calcProfilePct,
    getLetterAvatar
  };

  window.showLogin = function () {
    openGoogleFirstModal("login");
  };
  window.showRegister = function () {
    openGoogleFirstModal("register");
  };

  window.addEventListener("DOMContentLoaded", () => {
    const existing = getStoredUser();
    if (existing && existing.loginId) {
      applyStudentSession(existing, false);
    }
  });
})();
