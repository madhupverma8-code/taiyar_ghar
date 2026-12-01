// TaiyariGhar Admin Control Panel Script (admin-app.js v33.0)
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxvoU_mH8BjfE7QdC_UOQyzDfmJsUoVcIvq9Kp3VtXutzYTFRFY0vXpzw6Uv2XAjnng5Q/exec";

const firebaseConfig = {
  apiKey: "AIzaSyA7x6gQziPYlxrXnyVJJ80mvJkh3VCm24",
  authDomain: "taiyarighar.firebaseapp.com",
  projectId: "taiyarighar",
  storageBucket: "taiyarighar.firebasestorage.app",
  messagingSenderId: "329150812714",
  appId: "1:329150812714:web:1f292d05aaba0cb918e953"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.firestore();

let currentAdminTab = "overview";
let loadedTabs = {};

let cacheCategories = [];
let cacheTests = [];
let cacheBundles = [];
let allPartnersList = [];
let cacheStudents = [];
let cachePayments = [];
let cacheResults = [];
let cacheReports = [];
let cacheJobs = [];
let cacheCaArticles = [];
let cacheStudyNotes = [];

let partnerSubFilter = "pending";
let approvingPartnerDoc = null;
let partnerRegOpen = true;
let editingStudentDocId = null;

const safeGet = (colName) => db.collection(colName).get().catch(() => ({ size: 0, docs: [], forEach: () => {} }));

function showAdminWorkspaceUI() {
  document.getElementById("adminLoginGate").classList.add("hidden");
  document.getElementById("adminWorkspace").classList.remove("hidden");
  loadOverviewStats();
}

function showAdminLoginUI() {
  document.getElementById("adminLoginGate").classList.remove("hidden");
  document.getElementById("adminWorkspace").classList.add("hidden");
}

auth.onAuthStateChanged(user => {
  if (user || sessionStorage.getItem("tg_admin_fs_auth") === "1") {
    showAdminWorkspaceUI();
  } else {
    showAdminLoginUI();
  }
});

window.loginAdmin = async function () {
  const email = document.getElementById("admEmail").value.trim().toLowerCase();
  const pass = document.getElementById("admPass").value;
  const err = document.getElementById("admLoginErr");
  err.innerText = "";

  if (!email || !pass) {
    err.innerText = "Please enter Admin Email and Password.";
    return;
  }

  try {
    await auth.signInWithEmailAndPassword(email, pass);
  } catch (e) {
    const code = e && e.code ? String(e.code) : "";
    const msg = e && e.message ? String(e.message) : "";
    if (code.includes("api-key") || msg.toLowerCase().includes("api-key") || msg.toLowerCase().includes("api key")) {
      try {
        const snap = await db.collection("settings").doc("admin_auth").get();
        if (snap.exists) {
          const cfg = snap.data();
          const allowedEmail = String(cfg.email || "madhupverma8@gmail.com").trim().toLowerCase();
          const allowedPass = String(cfg.password || "");
          if (allowedPass && email === allowedEmail && pass === allowedPass) {
            sessionStorage.setItem("tg_admin_fs_auth", "1");
            showAdminWorkspaceUI();
            return;
          }
        }
      } catch (fsErr) {
        console.error("Firestore admin fallback check failed:", fsErr);
      }
    }
    err.innerText = "Login failed: " + msg;
  }
};

window.logoutAdmin = function () {
  sessionStorage.removeItem("tg_admin_fs_auth");
  auth.signOut().catch(() => {});
  showAdminLoginUI();
};

const TAB_TITLES = {
  overview: "1. Overview & Platform Summary",
  categories: "2. Exam Categories & Sub-Categories Manager",
  tests: "3. Mock & All-India Live Tests Uploader",
  practice: "4. Unlimited Smart Practice Bank (100-Q Bundles)",
  partners: "5. Partners, Coupons & Payouts",
  students: "6. Students & Pro Pass Management",
  payments: "7. Subscription Payments & Invoices",
  results: "8. Test Results & Leaderboard",
  reports: "9. Reported Questions / Error Reports",
  updates: "10. Current Affairs, Jobs, Results & Study Notes",
  banners: "11. Self-Promotion & Sponsor Banners",
  settings: "12. Pro Pass Pricing & Global Settings"
};

window.switchAdminTab = function (tabKey) {
  currentAdminTab = tabKey;
  document.querySelectorAll(".nav-item").forEach(el => el.classList.remove("active"));
  const nav = document.getElementById("nav-" + tabKey);
  if (nav) nav.classList.add("active");
  document.getElementById("topbarTitle").innerText = TAB_TITLES[tabKey] || "Admin Control Panel";

  Object.keys(TAB_TITLES).forEach(k => {
    const el = document.getElementById("tab-" + k);
    if (el) el.classList.toggle("hidden", k !== tabKey);
  });

  if (!loadedTabs[tabKey]) {
    loadTabOnDemand(tabKey);
  }
};

window.refreshCurrentTab = function () {
  loadedTabs[currentAdminTab] = false;
  loadTabOnDemand(currentAdminTab);
};

async function loadTabOnDemand(tabKey) {
  loadedTabs[tabKey] = true;
  if (tabKey === "overview") return loadOverviewStats();
  if (tabKey === "categories") return loadCategoriesData();
  if (tabKey === "tests") return loadTestsData();
  if (tabKey === "practice") return loadPracticeBundlesData();
  if (tabKey === "partners") return loadPartnersData();
  if (tabKey === "students") return loadStudentsData();
  if (tabKey === "payments") return loadPaymentsData();
  if (tabKey === "results") return loadResultsData();
  if (tabKey === "reports") return loadReportsData();
  if (tabKey === "updates") return loadUpdatesData();
  if (tabKey === "settings") return loadPricingSettings();
}

// 1. OVERVIEW
async function loadOverviewStats() {
  const [stSnap, tSnap, pbSnap, pSnap, repSnap] = await Promise.all([
    safeGet("students"),
    safeGet("tests"),
    safeGet("practice_bank_bundles"),
    safeGet("partners"),
    safeGet("reported_questions")
  ]);
  cacheStudents = stSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  loadedTabs["students"] = true;

  document.getElementById("kpiStudents").innerText = cacheStudents.length;
  document.getElementById("kpiPro").innerText = cacheStudents.filter(s => s.isPaid).length;
  document.getElementById("kpiTests").innerText = tSnap.size;

  let totalPbQs = 0;
  pbSnap.forEach(doc => {
    const b = doc.data();
    totalPbQs += Number(b.questionCount || (Array.isArray(b.questions) ? b.questions.length : 0));
  });
  document.getElementById("kpiPracticeQs").innerText = totalPbQs;

  allPartnersList = pSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
  loadedTabs["partners"] = true;
  document.getElementById("kpiPartners").innerText = allPartnersList.filter(p => p.status === "approved").length;

  cacheReports = repSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
  loadedTabs["reports"] = true;
  document.getElementById("kpiReports").innerText = cacheReports.filter(r => r.status !== "resolved").length;
}

// 2. EXAM CATEGORIES
async function loadCategoriesData() {
  const snap = await safeGet("exam_categories");
  cacheCategories = snap.docs.map(d => ({ docId: d.id, ...d.data() })).sort((a, b) => (a.order || 99) - (b.order || 99));
  renderCategoriesTable();
}

window.saveExamCategory = async function () {
  const mainName = document.getElementById("catMainName").value.trim();
  const subRaw = document.getElementById("catSubList").value.trim();
  const order = Number(document.getElementById("catOrder").value) || 1;
  const msg = document.getElementById("catSaveMsg");

  if (!mainName) { alert("Please enter Main Category Name."); return; }
  const subCategories = subRaw ? subRaw.split(",").map(s => s.trim()).filter(Boolean) : [];
  const docId = mainName.toLowerCase().replace(/[^a-z0-9]+/g, "_");

  msg.innerText = "Saving...";
  await db.collection("exam_categories").doc(docId).set({
    name: mainName,
    subCategories,
    order,
    updatedAt: new Date().toISOString()
  }, { merge: true });

  msg.style.color = "#166534";
  msg.innerText = "Category Saved!";
  document.getElementById("catMainName").value = "";
  document.getElementById("catSubList").value = "";
  loadCategoriesData();
};

window.renderCategoriesTable = function () {
  const q = (document.getElementById("catSearchBox")?.value || "").toLowerCase();
  const body = document.getElementById("categoriesTableBody");
  if (!body) return;
  const list = cacheCategories.filter(c => !q || (c.name || "").toLowerCase().includes(q) || (c.subCategories || []).join(",").toLowerCase().includes(q));
  body.innerHTML = list.map(c => `<tr>
    <td>${c.order || "-"}</td>
    <td><strong>${c.name || c.docId}</strong></td>
    <td>${(c.subCategories || []).join(", ") || "-"}</td>
    <td><button class="btn btn-danger btn-sm" onclick="deleteDocAndReload('exam_categories','${c.docId}','categories')">Delete</button></td>
  </tr>`).join("") || `<tr><td colspan="4" style="color:#64748b;">No categories found.</td></tr>`;
};

// 3. MOCK & LIVE TESTS
async function loadTestsData() {
  const snap = await safeGet("tests");
  cacheTests = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
  renderTestsTable();
}

window.renderTestsTable = function (showAll = false) {
  const q = (document.getElementById("testSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("testsTableBody");
  if (!body) return;
  if (!q && !showAll) {
    body.innerHTML = `<tr><td colspan="6" style="color:#64748b;">Total ${cacheTests.length} tests in database. Type in the search box above or click "Show All Tests" to view.</td></tr>`;
    return;
  }
  const list = showAll && !q
    ? cacheTests
    : cacheTests.filter(t => (t.title || "").toLowerCase().includes(q) || (t.mainCat || "").toLowerCase().includes(q) || (t.subCat || "").toLowerCase().includes(q));
  body.innerHTML = list.slice(0, 60).map(t => `<tr>
    <td><strong>${t.title || t.docId}</strong></td>
    <td>${t.mainCat || "-"} / ${t.subCat || "-"}</td>
    <td>${t.isLive ? "All-India Live" : "Standard Mock"}</td>
    <td>${Array.isArray(t.questions) ? t.questions.length : 0} Qs</td>
    <td><span class="tag ${t.isFree ? 'tag-ok' : ''}">${t.isFree ? 'Free' : 'Pro Pass'}</span></td>
    <td><button class="btn btn-danger btn-sm" onclick="deleteDocAndReload('tests','${t.docId}','tests')">Delete</button></td>
  </tr>`).join("") || `<tr><td colspan="6" style="color:#64748b;">No tests matching search.</td></tr>`;
};

window.downloadSampleTestTemplate = function () {
  const ws = XLSX.utils.json_to_sheet([{
    Question: "What is the capital of India?",
    QuestionHi: "भारत की राजधानी क्या है?",
    OptionA: "Mumbai", OptionB: "New Delhi", OptionC: "Kolkata", OptionD: "Chennai",
    OptionAHi: "मुंबई", OptionBHi: "नई दिल्ली", OptionCHi: "कोलकाता", OptionDHi: "चेन्नई",
    CorrectOption: "B",
    Explanation: "New Delhi is the capital of India.",
    ExplanationHi: "नई दिल्ली भारत की राजधानी है।"
  }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "MockTestQuestions");
  XLSX.writeFile(wb, "TaiyariGhar_MockTest_Bilingual_Template.xlsx");
};

window.createTestFromExcel = async function () {
  const title = document.getElementById("tTitle").value.trim();
  const cat = document.getElementById("tCat").value.trim();
  const subCat = document.getElementById("tSubCat").value.trim() || cat;
  const isLive = document.getElementById("tType").value === "live";
  const isFree = document.getElementById("tFree").value === "true";
  const duration = Number(document.getElementById("tDuration").value) || 60;
  const posMark = Number(document.getElementById("tPos").value) || 1;
  const negMark = Number(document.getElementById("tNeg").value) || 0;
  const liveEndTime = document.getElementById("tLiveEnd").value || "";
  const fileInput = document.getElementById("tFile");
  const msg = document.getElementById("tUploadMsg");

  if (!title || !cat || !fileInput.files.length) { alert("Title, Category, and Excel file are required."); return; }
  msg.innerText = "Uploading...";
  const data = await fileInput.files[0].arrayBuffer();
  const wb = XLSX.read(data);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
  const questions = rows.map((r, i) => ({
    qId: "Q" + (i + 1),
    question: r.Question || "",
    questionHi: r.QuestionHi || r.Question || "",
    options: [r.OptionA || "", r.OptionB || "", r.OptionC || "", r.OptionD || ""],
    optionsHi: [r.OptionAHi || r.OptionA || "", r.OptionBHi || r.OptionB || "", r.OptionCHi || r.OptionC || "", r.OptionDHi || r.OptionD || ""],
    correctAnswer: ({ A: 0, B: 1, C: 2, D: 3 }[String(r.CorrectOption || "A").trim().toUpperCase()]) ?? 0,
    explanation: r.Explanation || "",
    explanationHi: r.ExplanationHi || r.Explanation || ""
  }));

  await db.collection("tests").add({
    title, mainCat: cat, subCat, examName: title,
    isLive, isFree, duration, posMark, negMark, liveEndTime,
    questions, createdAt: new Date().toISOString()
  });
  msg.style.color = "#166534";
  msg.innerText = `Test Published (${questions.length} Qs)!`;
  loadTestsData();
};

// 4. SMART PRACTICE BANK & NCERT BASE (LIGHTWEIGHT METADATA + SEPARATE QUESTION PAYLOADS FOR 10 LAKH+ Qs)
async function rebuildFastCatalogIndex(existingBundles = null) {
  const bundles = existingBundles || cacheBundles;
  const slimRecords = bundles.map(b => ({
    id: b.docId,
    sec: b.section || "practice",
    s: b.subject || "General",
    t: b.topic || "Mixed",
    p: b.packNumber || 1,
    c: Number(b.questionCount || (Array.isArray(b.questions) ? b.questions.length : 0))
  }));

  const SHARD_SIZE = 2500;
  const shardCount = Math.max(1, Math.ceil(slimRecords.length / SHARD_SIZE));
  const batch = db.batch();

  batch.set(db.collection("settings").doc("practice_catalog_meta"), {
    shardCount,
    totalBundles: slimRecords.length,
    totalQuestions: slimRecords.reduce((acc, x) => acc + x.c, 0),
    updatedAt: new Date().toISOString()
  });

  for (let i = 0; i < shardCount; i++) {
    const slice = slimRecords.slice(i * SHARD_SIZE, (i + 1) * SHARD_SIZE);
    batch.set(db.collection("settings").doc(`practice_catalog_shard_${i}`), {
      shardIndex: i,
      bundles: slice
    });
  }
  await batch.commit();
}

window.rebuildFastCatalogIndex = async function () {
  const statusEl = document.getElementById("pbUploadStatus");
  try {
    if (statusEl) { statusEl.style.color = "#1d4ed8"; statusEl.innerText = "Fetching bundles from database..."; }
    const snap = await Promise.race([
      db.collection("practice_bank_bundles").get(),
      new Promise((_, rej) => setTimeout(() => rej(new Error("Request timed out. Check network or Firestore rules.")), 15000))
    ]);
    let migratedCount = 0;
    const slimList = [];

    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      const qCount = Number(d.questionCount || (Array.isArray(d.questions) ? d.questions.length : 0));
      // If an older bundle still stores heavy `questions` array directly on metadata doc, move it to `practice_bundle_data`!
      if (Array.isArray(d.questions) && d.questions.length > 0) {
        if (statusEl) statusEl.innerText = `Optimizing heavy bundle ${migratedCount + 1}...`;
        await db.collection("practice_bundle_data").doc(docSnap.id).set({
          questions: d.questions,
          updatedAt: new Date().toISOString()
        });
        await db.collection("practice_bank_bundles").doc(docSnap.id).set({
          section: d.section || "practice",
          subject: d.subject || "General",
          topic: d.topic || "Mixed",
          packNumber: d.packNumber || 1,
          questionCount: d.questions.length,
          updatedAt: new Date().toISOString()
        });
        migratedCount++;
      }
      slimList.push({
        docId: docSnap.id,
        section: d.section || "practice",
        subject: d.subject || "General",
        topic: d.topic || "Mixed",
        packNumber: d.packNumber || 1,
        questionCount: qCount
      });
    }

    cacheBundles = slimList;
    if (statusEl) statusEl.innerText = `Writing fast index for ${cacheBundles.length} bundle(s)...`;
    await rebuildFastCatalogIndex(cacheBundles);
    if (statusEl) {
      statusEl.style.color = "#166534";
      statusEl.innerText = `Fast Index Synced (${cacheBundles.length} bundles${migratedCount ? `, ${migratedCount} optimized` : ""})!`;
    }
    renderPracticeBundlesTable();
  } catch (err) {
    console.error("Sync Fast Index Error:", err);
    if (statusEl) {
      statusEl.style.color = "#dc2626";
      statusEl.innerText = "Sync Error: " + (err && err.message ? err.message : err);
    }
  }
};

async function loadPracticeBundlesData() {
  const body = document.getElementById("pbBundlesBody");
  if (body) body.innerHTML = `<tr><td colspan="7" style="color:#1d4ed8;">Loading bundle index...</td></tr>`;
  try {
    // Try fast sharded catalog first so Admin loads instantly even with 10,000+ bundles
    const metaSnap = await db.collection("settings").doc("practice_catalog_meta").get();
    if (metaSnap.exists && Number(metaSnap.data().shardCount || 0) > 0) {
      const count = Number(metaSnap.data().shardCount);
      const shardPromises = [];
      for (let i = 0; i < count; i++) {
        shardPromises.push(db.collection("settings").doc(`practice_catalog_shard_${i}`).get());
      }
      const shardSnaps = await Promise.all(shardPromises);
      const combined = [];
      shardSnaps.forEach(s => {
        if (s.exists && Array.isArray(s.data().bundles)) {
          s.data().bundles.forEach(b => {
            combined.push({
              docId: b.id,
              section: b.sec || "practice",
              subject: b.s || "General",
              topic: b.t || "Mixed",
              packNumber: b.p || 1,
              questionCount: Number(b.c || 0)
            });
          });
        }
      });
      if (combined.length > 0) {
        cacheBundles = combined;
        renderPracticeBundlesTable();
        return;
      }
    }
  } catch (e) {
    console.warn("Sharded admin index fallback:", e);
  }

  const snap = await safeGet("practice_bank_bundles");
  cacheBundles = snap.docs.map(d => {
    const data = d.data();
    return {
      docId: d.id,
      section: data.section || "practice",
      subject: data.subject || "General",
      topic: data.topic || "Mixed",
      packNumber: data.packNumber || 1,
      questionCount: Number(data.questionCount || (Array.isArray(data.questions) ? data.questions.length : 0))
    };
  });
  renderPracticeBundlesTable();
}

let lastRenderedPbList = [];

window.updatePbSelectedCount = function () {
  const cnt = document.querySelectorAll(".pb-row-chk:checked").length;
  const el = document.getElementById("pbSelCount");
  if (el) el.innerText = cnt;
};

window.toggleAllPbBundles = function (checked) {
  document.querySelectorAll(".pb-row-chk").forEach(cb => { cb.checked = checked; });
  updatePbSelectedCount();
};

window.bulkDeleteSelectedBundles = async function () {
  const ids = Array.from(document.querySelectorAll(".pb-row-chk:checked")).map(cb => cb.value);
  if (!ids.length) { alert("Pehle checkboxes select karein jin bundles ko delete karna hai."); return; }
  if (!confirm(`Kya aap selected ${ids.length} bundle(s) ko permanently delete karna chahte hain?`)) return;
  const statusEl = document.getElementById("pbUploadStatus");
  if (statusEl) statusEl.innerText = `Deleting ${ids.length} bundles...`;
  for (let i = 0; i < ids.length; i += 200) {
    const batch = db.batch();
    ids.slice(i, i + 200).forEach(id => {
      batch.delete(db.collection("practice_bank_bundles").doc(id));
      batch.delete(db.collection("practice_bundle_data").doc(id));
    });
    await batch.commit();
  }
  cacheBundles = cacheBundles.filter(b => !ids.includes(b.docId));
  await rebuildFastCatalogIndex(cacheBundles);
  if (statusEl) { statusEl.style.color = "#166534"; statusEl.innerText = `Deleted ${ids.length} bundle(s) successfully!`; }
  renderPracticeBundlesTable();
};

window.bulkDeleteFilteredBundles = async function () {
  const secFilter = document.getElementById("pbFilterSection")?.value || "all";
  const q = (document.getElementById("pbSearchBox")?.value || "").trim().toLowerCase();
  const targetList = (q || secFilter !== "all")
    ? cacheBundles.filter(b => {
        const matchSec = secFilter === "all" || (b.section || "practice") === secFilter;
        const matchQ = !q || (b.subject || "").toLowerCase().includes(q) || (b.topic || "").toLowerCase().includes(q) || (b.docId || "").toLowerCase().includes(q);
        return matchSec && matchQ;
      })
    : lastRenderedPbList;
  if (!targetList.length) { alert("Delete karne ke liye koi bundle list mein nahi hai."); return; }
  if (!confirm(`Kya aap in sabhi ${targetList.length} matching bundle(s) ko ek saath delete karna chahte hain?`)) return;
  const statusEl = document.getElementById("pbUploadStatus");
  if (statusEl) statusEl.innerText = `Bulk deleting ${targetList.length} bundles...`;
  const delIds = new Set(targetList.map(b => b.docId));
  for (let i = 0; i < targetList.length; i += 200) {
    const batch = db.batch();
    targetList.slice(i, i + 200).forEach(b => {
      batch.delete(db.collection("practice_bank_bundles").doc(b.docId));
      batch.delete(db.collection("practice_bundle_data").doc(b.docId));
    });
    await batch.commit();
  }
  cacheBundles = cacheBundles.filter(b => !delIds.has(b.docId));
  await rebuildFastCatalogIndex(cacheBundles);
  if (statusEl) { statusEl.style.color = "#166534"; statusEl.innerText = `Deleted ${targetList.length} bundle(s) successfully!`; }
  renderPracticeBundlesTable();
};

window.renderPracticeBundlesTable = function (showAll = false) {
  const secFilter = document.getElementById("pbFilterSection")?.value || "all";
  const q = (document.getElementById("pbSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("pbBundlesBody");
  if (!body) return;
  if (document.getElementById("pbSelectAllChk")) document.getElementById("pbSelectAllChk").checked = false;
  if (!q && secFilter === "all" && !showAll) {
    lastRenderedPbList = [];
    updatePbSelectedCount();
    const totalQs = cacheBundles.reduce((s, b) => s + Number(b.questionCount || (Array.isArray(b.questions) ? b.questions.length : 0)), 0);
    body.innerHTML = `<tr><td colspan="7" style="color:#64748b;">Total <strong>${cacheBundles.length}</strong> bundle(s) (${totalQs.toLocaleString()} Questions) in database. Filter by Section/Subject or click "Show Bundles".</td></tr>`;
    return;
  }
  const list = cacheBundles.filter(b => {
    const matchSec = secFilter === "all" || (b.section || "practice") === secFilter;
    const matchQ = !q || (b.subject || "").toLowerCase().includes(q) || (b.topic || "").toLowerCase().includes(q) || (b.docId || "").toLowerCase().includes(q);
    return matchSec && matchQ;
  });
  lastRenderedPbList = list;
  updatePbSelectedCount();
  body.innerHTML = list.slice(0, 250).map(b => {
    const isNcert = (b.section || "practice") === "ncert";
    const qCnt = Number(b.questionCount || (Array.isArray(b.questions) ? b.questions.length : 0));
    return `<tr>
      <td><input type="checkbox" class="pb-row-chk" value="${b.docId}" onchange="updatePbSelectedCount()" /></td>
      <td><span class="tag ${isNcert ? 'tag-ok' : ''}">${isNcert ? 'NCERT' : 'Practice'}</span></td>
      <td><strong>${b.subject || "-"}</strong></td>
      <td>${b.topic || "-"}</td>
      <td>Pack ${b.packNumber || 1}</td>
      <td>${qCnt} Qs</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteDocAndReload('practice_bank_bundles','${b.docId}','practice')">Delete</button></td>
    </tr>`;
  }).join("") || `<tr><td colspan="7" style="color:#64748b;">No bundles found.</td></tr>`;
};

window.uploadPracticeBankExcel = async function () {
  const fileInput = document.getElementById("pbExcelFile");
  const sectionType = document.getElementById("pbSectionType")?.value || "practice";
  const defSub = document.getElementById("pbDefSubject").value.trim();
  const defTop = document.getElementById("pbDefTopic").value.trim();
  const statusEl = document.getElementById("pbUploadStatus");
  const btn = document.getElementById("btnUploadPb");

  if (!fileInput.files.length) { alert("Please select an Excel or CSV file."); return; }
  if (btn) btn.disabled = true;
  statusEl.style.color = "#1d4ed8";
  statusEl.innerText = "Reading Excel file...";

  try {
    const data = await fileInput.files[0].arrayBuffer();
    const wb = XLSX.read(data);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    if (!rows.length) { statusEl.innerText = "File is empty."; return; }

    const grouped = {};
    rows.forEach(r => {
      const clsPrefix = r.ClassLevel ? `${String(r.ClassLevel).trim()} - ` : "";
      const rawSub = (r.Subject || defSub || (sectionType === "ncert" ? "NCERT General" : "General")).trim();
      const subj = clsPrefix && !rawSub.startsWith(clsPrefix) ? `${clsPrefix}${rawSub}` : rawSub;
      const top = (r.Topic || r.Chapter || defTop || "Mixed").trim();
      const key = `${sectionType}___${subj}___${top}`;
      if (!grouped[key]) grouped[key] = { section: sectionType, subject: subj, topic: top, items: [] };
      const ansChar = String(r.CorrectOption || r.Answer || "A").trim().toUpperCase();
      const ansIdx = { A: 0, B: 1, C: 2, D: 3 }[ansChar] ?? 0;
      const qIdx = grouped[key].items.length + 1;
      const qEnVal = r.Question || r["Question En"] || r["Question_En"] || "";
      const qHiVal = r.QuestionHi || r["Question Hi"] || r["Question_Hi"] || "";
      const expEnVal = r.Explanation || r["Explanation En"] || r["Explanation_En"] || "";
      const expHiVal = r.ExplanationHi || r["Explanation Hi"] || r["Explanation_Hi"] || "";
      grouped[key].items.push({
        id: `${sectionType}_${subj}_${top}_q${qIdx}_${Math.random().toString(36).slice(2, 6)}`.replace(/[^a-zA-Z0-9_]/g, "_"),
        topic: top,
        q: qEnVal || qHiVal || "",
        qHi: qHiVal || qEnVal || "",
        options: [r.OptionA || r.OptionAHi || "", r.OptionB || r.OptionBHi || "", r.OptionC || r.OptionCHi || "", r.OptionD || r.OptionDHi || ""],
        optionsHi: [r.OptionAHi || r.OptionA || "", r.OptionBHi || r.OptionB || "", r.OptionCHi || r.OptionC || "", r.OptionDHi || r.OptionD || ""],
        ans: ansIdx,
        exp: expEnVal || expHiVal || "",
        expHi: expHiVal || expEnVal || ""
      });
    });

    const BUNDLE_SIZE = 250;
    const docsToWrite = [];
    const ts = Date.now();
    for (const key in grouped) {
      const grp = grouped[key];
      for (let i = 0; i < grp.items.length; i += BUNDLE_SIZE) {
        const chunk = grp.items.slice(i, i + BUNDLE_SIZE);
        const packNum = Math.floor(i / BUNDLE_SIZE) + 1;
        const docId = `${grp.section}_${grp.subject}_${grp.topic}_p${packNum}_${ts}_${docsToWrite.length}`.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 120);
        docsToWrite.push({
          docId,
          metaPayload: {
            section: grp.section,
            subject: grp.subject,
            topic: grp.topic,
            packNumber: packNum,
            questionCount: chunk.length,
            updatedAt: new Date().toISOString()
          },
          dataPayload: {
            questions: chunk,
            updatedAt: new Date().toISOString()
          }
        });
      }
    }

    // Write slim metadata to `practice_bank_bundles` and heavy questions to `practice_bundle_data`
    for (let i = 0; i < docsToWrite.length; i += 50) {
      statusEl.innerText = `Uploading bundles ${i + 1} to ${Math.min(i + 50, docsToWrite.length)} of ${docsToWrite.length}...`;
      const batch = db.batch();
      docsToWrite.slice(i, i + 50).forEach(d => {
        batch.set(db.collection("practice_bank_bundles").doc(d.docId), d.metaPayload);
        batch.set(db.collection("practice_bundle_data").doc(d.docId), d.dataPayload);
        cacheBundles.push({ docId: d.docId, ...d.metaPayload });
      });
      await batch.commit();
    }

    statusEl.innerText = "Updating fast search catalog...";
    await rebuildFastCatalogIndex(cacheBundles);

    statusEl.style.color = "#166534";
    statusEl.innerText = `Uploaded ${rows.length} ${sectionType === "ncert" ? "NCERT" : "Practice"} questions into ${docsToWrite.length} bundle(s)!`;
    renderPracticeBundlesTable();
  } catch (err) {
    statusEl.style.color = "#dc2626";
    statusEl.innerText = "Upload error: " + err.message;
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.downloadSampleNcertTemplate = function () {
  const ws = XLSX.utils.json_to_sheet([
    {
      ClassLevel: "Class 10",
      Subject: "Science",
      Topic: "Ch 1: Chemical Reactions and Equations",
      Question: "Which gas is produced when dilute hydrochloric acid reacts with zinc granules?",
      QuestionHi: "तनु हाइड्रोक्लोरिक अम्ल की जस्ता (ज़िंक) के दानों से अभिक्रिया होने पर कौन सी गैस निकलती है?",
      OptionA: "Oxygen", OptionB: "Hydrogen", OptionC: "Nitrogen", OptionD: "Carbon Dioxide",
      OptionAHi: "ऑक्सीजन", OptionBHi: "हाइड्रोजन", OptionCHi: "नाइट्रोजन", OptionDHi: "कार्बन डाइऑक्साइड",
      CorrectOption: "B",
      Explanation: "NCERT Class 10 Science Ch-1: Zn + 2HCl → ZnCl2 + H2 (Hydrogen gas is evolved).",
      ExplanationHi: "NCERT कक्षा 10 विज्ञान अध्याय-1: जस्ता तनु HCl से क्रिया करके हाइड्रोजन (H2) गैस मुक्त करता है।"
    }
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "NCERT_Questions");
  XLSX.writeFile(wb, "TaiyariGhar_NCERT_Base_Template.xlsx");
};

window.downloadSamplePracticeTemplate = function () {
  const ws = XLSX.utils.json_to_sheet([
    {
      Subject: "General Science", Topic: "Physics",
      Question: "What is the SI unit of electric current?",
      QuestionHi: "विद्युत धारा का SI मात्रक क्या है?",
      OptionA: "Volt", OptionB: "Ampere", OptionC: "Ohm", OptionD: "Watt",
      OptionAHi: "वोल्ट", OptionBHi: "एम्पियर", OptionCHi: "ओम", OptionDHi: "वाट",
      CorrectOption: "B",
      Explanation: "Ampere (A) is the SI unit of electric current.",
      ExplanationHi: "एम्पियर (A) विद्युत धारा का SI मात्रक है।"
    }
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "PracticeBankBilingual");
  XLSX.writeFile(wb, "TaiyariGhar_PracticeBank_Bilingual_Template.xlsx");
};

// 5. PARTNERS & COUPONS
async function loadPartnersData() {
  const snap = await safeGet("partners");
  allPartnersList = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
  renderPartnersTable();
}

window.filterPartnersTab = function (status) {
  partnerSubFilter = status;
  ["pending", "approved", "rejected"].forEach(s => {
    const b = document.getElementById("pSub-" + s);
    if (b) b.className = s === status ? "btn btn-primary" : "btn btn-outline";
  });
  renderPartnersTable();
};

window.renderPartnersTable = function () {
  const q = (document.getElementById("partnerSearchBox")?.value || "").toLowerCase();
  const body = document.getElementById("partnersTableBody");
  if (!body) return;

  const list = allPartnersList.filter(p => (p.status || "pending") === partnerSubFilter && (
    !q || (p.partnerId || "").toLowerCase().includes(q) || (p.name || "").toLowerCase().includes(q) ||
    (p.couponCode || "").toLowerCase().includes(q) || (p.mobile || "").includes(q)
  ));

  body.innerHTML = list.map(p => `<tr>
    <td><strong>${p.partnerId || p.docId}</strong></td>
    <td>${p.name || "-"}<br><small>${p.channelName || ""}</small></td>
    <td>${p.mobile || "-"}<br><small>${p.email || ""}</small></td>
    <td>${p.bankAccount || "-"}<br><small>${p.ifsc || ""} / ${p.upi || ""}</small></td>
    <td><strong>${p.couponCode || "-"}</strong><br><small>₹${p.discount || 0} off + ${p.extraDays || 0}d</small></td>
    <td>${p.totalSales || 0} Sales<br><strong>₹${p.totalEarned || 0}</strong></td>
    <td style="display:flex; gap:4px; flex-wrap:wrap;">
      ${partnerSubFilter === "pending" ? `
        <button class="btn btn-primary btn-sm" onclick="openApproveModal('${p.docId}')">Approve</button>
        <button class="btn btn-danger btn-sm" onclick="rejectPartner('${p.docId}')">Reject</button>
      ` : ""}
      ${partnerSubFilter === "approved" ? `
        <button class="btn btn-outline btn-sm" onclick="openApproveModal('${p.docId}')">Edit</button>
        <button class="btn btn-primary btn-sm" onclick="markPartnerPaid('${p.docId}')">Mark Paid</button>
      ` : ""}
    </td>
  </tr>`).join("") || `<tr><td colspan="7" style="color:#64748b;">No partners in this view.</td></tr>`;
};

window.openApproveModal = function (docId) {
  approvingPartnerDoc = allPartnersList.find(p => p.docId === docId);
  if (!approvingPartnerDoc) return;
  document.getElementById("apModalPid").innerText = approvingPartnerDoc.partnerId || docId;
  document.getElementById("apCouponCode").value = approvingPartnerDoc.couponCode || "";
  document.getElementById("apDiscount").value = approvingPartnerDoc.discount || 20;
  document.getElementById("apExtraDays").value = approvingPartnerDoc.extraDays || 15;
  document.getElementById("apCommission").value = approvingPartnerDoc.commission || 25;
  document.getElementById("approvePartnerModal").classList.remove("hidden");
};

window.confirmApprovePartner = async function () {
  if (!approvingPartnerDoc) return;
  const couponCode = document.getElementById("apCouponCode").value.trim().toUpperCase();
  const discount = Number(document.getElementById("apDiscount").value) || 20;
  const extraDays = Number(document.getElementById("apExtraDays").value) || 15;
  const commission = Number(document.getElementById("apCommission").value) || 25;

  await db.collection("partners").doc(approvingPartnerDoc.docId).update({
    status: "approved", couponCode, discount, extraDays, commission
  });
  document.getElementById("approvePartnerModal").classList.add("hidden");
  loadPartnersData();
};

window.rejectPartner = async function (docId) {
  if (!confirm("Reject this partner application?")) return;
  await db.collection("partners").doc(docId).update({ status: "rejected" });
  loadPartnersData();
};

window.markPartnerPaid = async function (docId) {
  if (!confirm("Reset payable balance to ₹0 after payout transfer?")) return;
  await db.collection("partners").doc(docId).update({ totalEarned: 0, lastPaidAt: new Date().toISOString() });
  loadPartnersData();
};

window.togglePartnerRegSetting = async function () {
  partnerRegOpen = !partnerRegOpen;
  await db.collection("settings").doc("partner_program").set({ isOpen: partnerRegOpen }, { merge: true });
  document.getElementById("partnerRegStatusText").innerText = partnerRegOpen ? "OPEN" : "CLOSED";
};

window.exportPartnersCsv = function (mode) {
  const rows = allPartnersList.filter(p => p.status === "approved").map(p => mode === "payout"
    ? { PartnerID: p.partnerId, Name: p.name, AccountNo: p.bankAccount, IFSC: p.ifsc, UPI: p.upi, PayableAmount: p.totalEarned || 0 }
    : { PartnerID: p.partnerId, Name: p.name, Mobile: p.mobile, Email: p.email, Coupon: p.couponCode, Sales: p.totalSales || 0, Earned: p.totalEarned || 0 }
  );
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Partners");
  XLSX.writeFile(wb, `TaiyariGhar_Partners_${mode}.csv`);
};

// 6. STUDENTS & PASSES (SEARCH-FIRST)
async function loadStudentsData() {
  const snap = await safeGet("students");
  cacheStudents = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderStudentsTable();
}

window.renderStudentsTable = function () {
  const q = (document.getElementById("studentSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("studentsTableBody");
  const note = document.getElementById("studentCountNote");
  if (!body) return;

  const filtered = q
    ? cacheStudents.filter(s =>
        (s.loginId || s.id || "").toLowerCase().includes(q) ||
        (s.name || "").toLowerCase().includes(q) ||
        (s.email || "").toLowerCase().includes(q) ||
        (s.mobile || "").includes(q)
      )
    : cacheStudents.slice(0, 25);

  if (note) {
    note.innerText = q
      ? `Showing ${filtered.length} matching student(s) out of ${cacheStudents.length}`
      : `Showing latest 25 of ${cacheStudents.length} students (use search box to find any student)`;
  }

  body.innerHTML = filtered.slice(0, 60).map(s => `<tr>
    <td><strong>${s.loginId || s.id}</strong></td>
    <td>${s.name || "-"}</td>
    <td>${s.email || "-"}<br><small>${s.mobile || ""}</small></td>
    <td>${s.targetExam || "-"}</td>
    <td><span class="tag ${s.isPaid ? 'tag-ok' : ''}">${s.isPaid ? 'PRO (' + (s.expiry || '') + ')' : 'FREE'}</span></td>
    <td style="display:flex; gap:4px; flex-wrap:wrap;">
      <button class="btn btn-primary btn-sm" onclick="openStudentPassModal('${s.id}')">Give Pro</button>
      ${s.isPaid ? `<button class="btn btn-outline btn-sm" onclick="removeStudentPass('${s.id}')">Remove Pass</button>` : ""}
      <button class="btn btn-danger btn-sm" onclick="deleteDocAndReload('students','${s.id}','students')">Delete</button>
    </td>
  </tr>`).join("") || `<tr><td colspan="6" style="color:#64748b;">No matching students found.</td></tr>`;
};

window.openStudentPassModal = function (docId) {
  const st = cacheStudents.find(s => s.id === docId);
  if (!st) return;
  editingStudentDocId = docId;
  document.getElementById("spModalStudentInfo").innerText = `${st.name || "Student"} (${st.email || st.id})`;
  document.getElementById("studentPassModal").classList.remove("hidden");
};

window.confirmStudentProPass = async function () {
  if (!editingStudentDocId) return;
  const days = Number(document.getElementById("spValidityDays").value) || 365;
  const expDate = new Date();
  expDate.setDate(expDate.getDate() + days);
  const expiryStr = expDate.toISOString().split("T")[0];

  await db.collection("students").doc(editingStudentDocId).update({
    isPaid: true,
    expiry: expiryStr,
    planName: `Admin Granted (${days} Days)`
  });
  document.getElementById("studentPassModal").classList.add("hidden");
  loadStudentsData();
};

window.removeStudentPass = async function (docId) {
  if (!confirm("Remove Pro Pass from this student?")) return;
  await db.collection("students").doc(docId).update({ isPaid: false, expiry: "" });
  loadStudentsData();
};

// 7. PAYMENTS & INVOICES
async function loadPaymentsData() {
  const snap = await safeGet("payments");
  cachePayments = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
  renderPaymentsTable();
}

window.renderPaymentsTable = function () {
  const q = (document.getElementById("paymentSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("paymentsTableBody");
  if (!body) return;
  const list = q
    ? cachePayments.filter(p =>
        (p.invoiceNo || p.docId || "").toLowerCase().includes(q) ||
        (p.studentName || p.studentId || "").toLowerCase().includes(q) ||
        (p.paymentId || "").toLowerCase().includes(q) ||
        (p.coupon || "").toLowerCase().includes(q)
      )
    : cachePayments.slice(0, 30);

  body.innerHTML = list.slice(0, 60).map(p => `<tr>
    <td><strong>${p.invoiceNo || p.docId}</strong></td>
    <td>${p.studentName || p.studentId || "-"}</td>
    <td>${p.plan || "-"}</td>
    <td>₹${p.amount || 0}</td>
    <td>${p.coupon || "-"}</td>
    <td>${p.paymentId || "-"}</td>
    <td>${(p.createdAt || "").slice(0, 10)}</td>
  </tr>`).join("") || `<tr><td colspan="7" style="color:#64748b;">No payment records found.</td></tr>`;
};

// 8. TEST RESULTS & LEADERBOARD
async function loadResultsData() {
  const snap = await safeGet("results");
  cacheResults = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
  renderResultsTable();
}

window.renderResultsTable = function () {
  const q = (document.getElementById("resultSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("resultsTableBody");
  if (!body) return;
  const list = q
    ? cacheResults.filter(r =>
        (r.testTitle || "").toLowerCase().includes(q) ||
        (r.studentName || "").toLowerCase().includes(q) ||
        (r.studentId || "").toLowerCase().includes(q)
      )
    : cacheResults.slice(0, 30);

  body.innerHTML = list.slice(0, 60).map(r => `<tr>
    <td><strong>${r.testTitle || "-"}</strong></td>
    <td>${r.studentName || r.studentId || "-"}</td>
    <td><strong>${r.score ?? 0}</strong> / ${r.totalMarks ?? "-"}</td>
    <td>${r.correct ?? 0} ✔ / ${r.wrong ?? 0} ✘</td>
    <td>${r.accuracy || "-"}</td>
    <td>${(r.submittedAt || r.createdAt || "").slice(0, 10)}</td>
  </tr>`).join("") || `<tr><td colspan="6" style="color:#64748b;">No test attempts found.</td></tr>`;
};

// 9. REPORTED QUESTIONS
async function loadReportsData() {
  const snap = await safeGet("reported_questions");
  cacheReports = snap.docs.map(d => ({ docId: d.id, ...d.data() }));
  renderReportsTable();
}

window.renderReportsTable = function () {
  const q = (document.getElementById("reportSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("reportsTableBody");
  if (!body) return;
  const list = cacheReports.filter(r => !q || (r.testTitle || "").toLowerCase().includes(q) || (r.questionText || "").toLowerCase().includes(q));
  body.innerHTML = list.map(r => `<tr>
    <td>${r.testTitle || r.subject || "-"}</td>
    <td>${(r.questionText || "").slice(0, 120)}</td>
    <td>${r.reason || r.comment || "-"}</td>
    <td><span class="tag ${r.status === 'resolved' ? 'tag-ok' : 'tag-warn'}">${r.status || 'pending'}</span></td>
    <td style="display:flex; gap:4px;">
      ${r.status !== "resolved" ? `<button class="btn btn-primary btn-sm" onclick="resolveQuestionReport('${r.docId}')">Resolve</button>` : ""}
      <button class="btn btn-danger btn-sm" onclick="deleteDocAndReload('reported_questions','${r.docId}','reports')">Delete</button>
    </td>
  </tr>`).join("") || `<tr><td colspan="5" style="color:#64748b;">No reported questions.</td></tr>`;
};

window.resolveQuestionReport = async function (docId) {
  await db.collection("reported_questions").doc(docId).update({ status: "resolved" });
  loadReportsData();
};

// 10. CURRENT AFFAIRS, JOBS & STUDY NOTES (With Edit, Hindi/English, Formatting & Attached Questions)
let editingCaDocId = null;
let editingJobDocId = null;

window.formatTargetField = function (fieldId, mode) {
  const el = document.getElementById(fieldId);
  if (!el) return;
  const start = el.selectionStart || 0;
  const end = el.selectionEnd || 0;
  const selected = el.value.slice(start, end) || "Selected Text";
  let wrapped = selected;
  if (mode === "bold") wrapped = `<strong>${selected}</strong>`;
  else if (mode === "red") wrapped = `<span style="color:#dc2626; font-weight:600;">${selected}</span>`;
  else if (mode === "blue") wrapped = `<span style="color:#1d4ed8; font-weight:600;">${selected}</span>`;
  else if (mode === "green") wrapped = `<span style="color:#059669; font-weight:600;">${selected}</span>`;
  el.value = el.value.slice(0, start) + wrapped + el.value.slice(end);
  el.focus();
};

window.addCaAttachedQuestion = function (existingQ = null) {
  const wrap = document.getElementById("caAttachedQuestionsContainer");
  if (!wrap) return;
  const idx = wrap.children.length + 1;
  const qData = existingQ || {};
  const opts = qData.options || ["", "", "", ""];
  const optsHi = qData.optionsHi || ["", "", "", ""];
  const card = document.createElement("div");
  card.className = "ca-q-editor-card";
  card.style = "background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; padding:10px; margin-bottom:10px;";
  card.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
      <strong>Question ${idx}</strong>
      <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.ca-q-editor-card').remove()">Remove Q</button>
    </div>
    <div class="form-row">
      <div><label>Question (English)</label><input type="text" class="caq-en" value="${(qData.q || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Question (Hindi)</label><input type="text" class="caq-hi" value="${(qData.qHi || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Correct Option</label>
        <select class="caq-ans">
          <option value="0" ${Number(qData.ans) === 0 ? 'selected' : ''}>A</option>
          <option value="1" ${Number(qData.ans) === 1 ? 'selected' : ''}>B</option>
          <option value="2" ${Number(qData.ans) === 2 ? 'selected' : ''}>C</option>
          <option value="3" ${Number(qData.ans) === 3 ? 'selected' : ''}>D</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div><label>Opt A (EN)</label><input type="text" class="caq-oa" value="${(opts[0] || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Opt B (EN)</label><input type="text" class="caq-ob" value="${(opts[1] || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Opt C (EN)</label><input type="text" class="caq-oc" value="${(opts[2] || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Opt D (EN)</label><input type="text" class="caq-od" value="${(opts[3] || '').replace(/"/g, '&quot;')}" /></div>
    </div>
    <div class="form-row">
      <div><label>Opt A (HI)</label><input type="text" class="caq-oahi" value="${(optsHi[0] || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Opt B (HI)</label><input type="text" class="caq-obhi" value="${(optsHi[1] || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Opt C (HI)</label><input type="text" class="caq-ochi" value="${(optsHi[2] || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Opt D (HI)</label><input type="text" class="caq-odhi" value="${(optsHi[3] || '').replace(/"/g, '&quot;')}" /></div>
    </div>
    <div class="form-row">
      <div><label>Explanation (EN)</label><input type="text" class="caq-exp" value="${(qData.exp || '').replace(/"/g, '&quot;')}" /></div>
      <div><label>Explanation (HI)</label><input type="text" class="caq-exphi" value="${(qData.expHi || '').replace(/"/g, '&quot;')}" /></div>
    </div>
  `;
  wrap.appendChild(card);
};

async function loadUpdatesData() {
  const [jSnap, caSnap, snSnap] = await Promise.all([
    safeGet("job_updates"),
    safeGet("ca_articles"),
    safeGet("study_notes")
  ]);
  cacheJobs = jSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
  cacheCaArticles = caSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
  cacheStudyNotes = snSnap.docs.map(d => ({ docId: d.id, ...d.data() }));
  renderPublishedContentTable(false);
}

window.renderPublishedContentTable = function (showAll = false) {
  const type = document.getElementById("pubContentTypeFilter")?.value || "jobs";
  const q = (document.getElementById("pubContentSearchBox")?.value || "").trim().toLowerCase();
  const body = document.getElementById("publishedContentAdminBody");
  if (!body) return;

  if (!q && !showAll) {
    body.innerHTML = `<tr><td colspan="4" style="color:#64748b;">Type in the search box above or click "Show All" to view &amp; edit published posts.</td></tr>`;
    return;
  }

  let items = [];
  let colName = "job_updates";
  if (type === "jobs") { items = cacheJobs; colName = "job_updates"; }
  else if (type === "ca") { items = cacheCaArticles; colName = "ca_articles"; }
  else { items = cacheStudyNotes; colName = "study_notes"; }

  const filtered = showAll && !q
    ? items
    : items.filter(it => (it.title || "").toLowerCase().includes(q) || (it.titleHi || "").toLowerCase().includes(q) || (it.category || "").toLowerCase().includes(q));

  body.innerHTML = filtered.slice(0, 50).map(it => {
    const editFn = colName === "ca_articles"
      ? `startEditCaArticle('${it.docId}')`
      : (colName === "job_updates" ? `startEditJobUpdate('${it.docId}')` : "");
    return `<tr>
      <td><span class="tag">${it.category || "-"}</span></td>
      <td>${it.title || "-"}</td>
      <td>${it.date || "-"}</td>
      <td style="display:flex; gap:6px;">
        ${editFn ? `<button class="btn btn-outline btn-sm" onclick="${editFn}">Edit</button>` : ""}
        <button class="btn btn-danger btn-sm" onclick="deleteDocAndReload('${colName}','${it.docId}','updates')">Delete</button>
      </td>
    </tr>`;
  }).join("") || `<tr><td colspan="4" style="color:#64748b;">No matching items found.</td></tr>`;
};

window.startEditCaArticle = function (docId) {
  const art = cacheCaArticles.find(a => a.docId === docId);
  if (!art) return;
  editingCaDocId = docId;
  document.getElementById("caArtTitle").value = art.title || "";
  document.getElementById("caArtTitleHi").value = art.titleHi || "";
  document.getElementById("caArtCat").value = art.category || "Daily Current Affairs";
  document.getElementById("caArtDate").value = art.date || "";
  document.getElementById("caArtPdf").value = art.pdfLink || "";
  document.getElementById("caArtBody").value = art.content || "";
  document.getElementById("caArtBodyHi").value = art.contentHi || "";
  const qWrap = document.getElementById("caAttachedQuestionsContainer");
  qWrap.innerHTML = "";
  (art.questions || []).forEach(q => addCaAttachedQuestion(q));
  document.getElementById("btnSaveCaArt").innerText = "Update Current Affairs Article";
  document.getElementById("btnCancelEditCa").classList.remove("hidden");
  document.getElementById("caArtTitle").scrollIntoView({ behavior: "smooth" });
};

window.cancelEditCaArticle = function () {
  editingCaDocId = null;
  document.getElementById("caArtTitle").value = "";
  document.getElementById("caArtTitleHi").value = "";
  document.getElementById("caArtBody").value = "";
  document.getElementById("caArtBodyHi").value = "";
  document.getElementById("caAttachedQuestionsContainer").innerHTML = "";
  document.getElementById("btnSaveCaArt").innerText = "Publish Current Affairs Article";
  document.getElementById("btnCancelEditCa").classList.add("hidden");
};

window.startEditJobUpdate = function (docId) {
  const job = cacheJobs.find(j => j.docId === docId);
  if (!job) return;
  editingJobDocId = docId;
  document.getElementById("jobCat").value = job.category || "Latest Job";
  document.getElementById("jobTitle").value = job.title || "";
  document.getElementById("jobTitleHi").value = job.titleHi || "";
  document.getElementById("jobDate").value = job.date || "";
  document.getElementById("jobDesc").value = job.description || "";
  document.getElementById("jobDescHi").value = job.descriptionHi || "";

  const linksWrap = document.getElementById("dynamicJobLinksContainer");
  linksWrap.innerHTML = "";
  const links = Array.isArray(job.links) && job.links.length ? job.links : [{ label: "Apply Online", url: job.link || "" }];
  links.forEach(l => {
    const row = document.createElement("div");
    row.className = "form-row job-link-row";
    row.style.marginBottom = "6px";
    row.innerHTML = `
      <div><input type="text" class="jl-label" value="${(l.label || '').replace(/"/g, '&quot;')}" /></div>
      <div><input type="url" class="jl-url" value="${(l.url || '').replace(/"/g, '&quot;')}" /></div>
    `;
    linksWrap.appendChild(row);
  });

  document.getElementById("btnSaveJob").innerText = "Update Post";
  document.getElementById("btnCancelEditJob").classList.remove("hidden");
  document.getElementById("jobTitle").scrollIntoView({ behavior: "smooth" });
};

window.cancelEditJob = function () {
  editingJobDocId = null;
  document.getElementById("jobTitle").value = "";
  document.getElementById("jobTitleHi").value = "";
  document.getElementById("jobDesc").value = "";
  document.getElementById("jobDescHi").value = "";
  document.getElementById("btnSaveJob").innerText = "Publish Update";
  document.getElementById("btnCancelEditJob").classList.add("hidden");
};

window.addJobLinkRow = function () {
  const wrap = document.getElementById("dynamicJobLinksContainer");
  const row = document.createElement("div");
  row.className = "form-row job-link-row";
  row.style.marginBottom = "6px";
  row.innerHTML = `
    <div><input type="text" class="jl-label" placeholder="Link Name (e.g., Admit Card / Result)" /></div>
    <div style="display:flex; gap:6px;">
      <input type="url" class="jl-url" placeholder="https://..." />
      <button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.job-link-row').remove()">✕</button>
    </div>
  `;
  wrap.appendChild(row);
};

window.publishCaArticle = async function () {
  const title = document.getElementById("caArtTitle").value.trim();
  const titleHi = document.getElementById("caArtTitleHi").value.trim();
  const category = document.getElementById("caArtCat").value.trim() || "Daily Current Affairs";
  const date = document.getElementById("caArtDate").value.trim();
  const pdfLink = document.getElementById("caArtPdf").value.trim();
  const content = document.getElementById("caArtBody").value.trim();
  const contentHi = document.getElementById("caArtBodyHi").value.trim();
  const msg = document.getElementById("caArtMsg");

  if (!title || (!content && !contentHi)) { alert("Please enter headline and article content."); return; }

  const questions = [];
  document.querySelectorAll(".ca-q-editor-card").forEach(card => {
    const q = card.querySelector(".caq-en").value.trim();
    const qHi = card.querySelector(".caq-hi").value.trim();
    const ans = Number(card.querySelector(".caq-ans").value) || 0;
    const options = [
      card.querySelector(".caq-oa").value.trim(),
      card.querySelector(".caq-ob").value.trim(),
      card.querySelector(".caq-oc").value.trim(),
      card.querySelector(".caq-od").value.trim()
    ];
    const optionsHi = [
      card.querySelector(".caq-oahi").value.trim(),
      card.querySelector(".caq-obhi").value.trim(),
      card.querySelector(".caq-ochi").value.trim(),
      card.querySelector(".caq-odhi").value.trim()
    ];
    const exp = card.querySelector(".caq-exp").value.trim();
    const expHi = card.querySelector(".caq-exphi").value.trim();
    if (q || qHi) questions.push({ q, qHi, ans, options, optionsHi, exp, expHi });
  });

  msg.innerText = editingCaDocId ? "Updating..." : "Publishing...";
  const payload = {
    title, titleHi, category, date, pdfLink, content, contentHi, questions,
    summary: (content || contentHi).replace(/<[^>]+>/g, "").slice(0, 220),
    updatedAt: new Date().toISOString()
  };

  if (editingCaDocId) {
    await db.collection("ca_articles").doc(editingCaDocId).set(payload, { merge: true });
    msg.style.color = "#166534";
    msg.innerText = "Article Updated!";
    cancelEditCaArticle();
  } else {
    payload.createdAt = new Date().toISOString();
    await db.collection("ca_articles").add(payload);
    msg.style.color = "#166534";
    msg.innerText = "Article Published!";
    cancelEditCaArticle();
  }
  loadUpdatesData();
};

window.publishJobWithLinks = async function () {
  const category = document.getElementById("jobCat").value;
  const title = document.getElementById("jobTitle").value.trim();
  const titleHi = document.getElementById("jobTitleHi").value.trim();
  const date = document.getElementById("jobDate").value.trim();
  const description = document.getElementById("jobDesc").value.trim();
  const descriptionHi = document.getElementById("jobDescHi").value.trim();
  const msg = document.getElementById("jobPubMsg");

  if (!title) { alert("Please enter Post / Exam Headline."); return; }
  const links = [];
  document.querySelectorAll(".job-link-row").forEach(row => {
    const label = row.querySelector(".jl-label").value.trim();
    const url = row.querySelector(".jl-url").value.trim();
    if (label && url) links.push({ label, url });
  });

  msg.innerText = editingJobDocId ? "Updating..." : "Publishing...";
  const payload = {
    category, title, titleHi, date, description, descriptionHi, links,
    link: links.length > 0 ? links[0].url : "",
    updatedAt: new Date().toISOString()
  };

  if (editingJobDocId) {
    await db.collection("job_updates").doc(editingJobDocId).set(payload, { merge: true });
    msg.style.color = "#166534";
    msg.innerText = "Post Updated Successfully!";
    cancelEditJob();
  } else {
    payload.createdAt = new Date().toISOString();
    await db.collection("job_updates").add(payload);
    msg.style.color = "#166534";
    msg.innerText = "Published Successfully!";
    cancelEditJob();
  }
  loadUpdatesData();
};

window.publishStudyNote = async function () {
  const category = document.getElementById("snCat").value;
  const title = document.getElementById("snTitle").value.trim();
  const date = document.getElementById("snDate").value.trim();
  const pdfLink = document.getElementById("snPdf").value.trim();
  const content = document.getElementById("snBody").value.trim();
  const msg = document.getElementById("snPubMsg");

  if (!title || !content) { alert("Please enter title and study notes content."); return; }
  msg.innerText = "Publishing...";
  await db.collection("study_notes").add({
    category, title, date, pdfLink, content,
    createdAt: new Date().toISOString()
  });
  msg.style.color = "#166534";
  msg.innerText = "Study Note Published!";
  document.getElementById("snTitle").value = "";
  document.getElementById("snBody").value = "";
  loadUpdatesData();
};

// 11. PROMO BANNERS
window.saveBannerSetting = async function () {
  const slotKey = document.getElementById("bnSlotKey").value;
  const active = document.getElementById("bnActive").value === "true";
  const imgUrl = document.getElementById("bnImgUrl").value.trim();
  const linkUrl = document.getElementById("bnLinkUrl").value.trim();
  const msg = document.getElementById("bnSaveMsg");

  msg.innerText = "Saving...";
  await db.collection("settings").doc("banners").set({
    [slotKey]: { active, imgUrl, linkUrl, updatedAt: new Date().toISOString() }
  }, { merge: true });
  msg.style.color = "#166534";
  msg.innerText = "Banner Updated!";
};

// 12. PRICING & GLOBAL SETTINGS
async function loadPricingSettings() {
  const snap = await db.collection("settings").doc("pricing").get().catch(() => null);
  if (snap && snap.exists) {
    const d = snap.data();
    if (d.price1M) document.getElementById("setPrice1M").value = d.price1M;
    if (d.price6M) document.getElementById("setPrice6M").value = d.price6M;
    if (d.price12M) document.getElementById("setPrice12M").value = d.price12M;
    if (d.globalCoupon) document.getElementById("setGlobalCoupon").value = d.globalCoupon;
    if (d.globalDiscount !== undefined) document.getElementById("setGlobalDiscount").value = d.globalDiscount;
    if (d.supportLink) document.getElementById("setSupportLink").value = d.supportLink;
  }
}

window.savePricingSettings = async function () {
  const msg = document.getElementById("setSaveMsg");
  msg.innerText = "Saving...";
  await db.collection("settings").doc("pricing").set({
    price1M: Number(document.getElementById("setPrice1M").value) || 99,
    price6M: Number(document.getElementById("setPrice6M").value) || 249,
    price12M: Number(document.getElementById("setPrice12M").value) || 399,
    globalCoupon: document.getElementById("setGlobalCoupon").value.trim().toUpperCase(),
    globalDiscount: Number(document.getElementById("setGlobalDiscount").value) || 0,
    supportLink: document.getElementById("setSupportLink").value.trim(),
    updatedAt: new Date().toISOString()
  }, { merge: true });
  msg.style.color = "#166534";
  msg.innerText = "Pricing & Settings Saved!";
};

window.deleteDocAndReload = async function (col, id, tabToReload) {
  if (!confirm("Delete this item permanently?")) return;
  await db.collection(col).doc(id).delete();
  if (col === "practice_bank_bundles") {
    await db.collection("practice_bundle_data").doc(id).delete().catch(() => {});
    cacheBundles = cacheBundles.filter(b => b.docId !== id);
    await rebuildFastCatalogIndex(cacheBundles);
    renderPracticeBundlesTable();
    return;
  }
  loadedTabs[tabToReload] = false;
  loadTabOnDemand(tabToReload);
};

// BULK DATA EXCEL EXPORT (OVERVIEW TAB)
window.exportAllDataExcel = async function (type) {
  const status = document.getElementById("bulkExportStatus");
  if (status) status.innerText = "Preparing Excel download...";
  let rows = [];
  let fileName = `TaiyariGhar_${type}_Backup.xlsx`;

  if (type === "students") {
    const snap = await safeGet("students");
    rows = snap.docs.map(d => {
      const s = d.data();
      return { StudentID: s.loginId || d.id, Name: s.name || "", Email: s.email || "", Mobile: s.mobile || "", TargetExam: s.targetExam || "", IsPro: s.isPaid ? "Yes" : "No", Expiry: s.expiry || "" };
    });
  } else if (type === "tests") {
    const snap = await safeGet("tests");
    rows = snap.docs.map(d => {
      const t = d.data();
      return { TestID: d.id, Title: t.title || "", Category: t.mainCat || "", SubCategory: t.subCat || "", Mode: t.isLive ? "Live" : "Mock", QuestionsCount: Array.isArray(t.questions) ? t.questions.length : 0, Access: t.isFree ? "Free" : "Pro" };
    });
  } else if (type === "practice") {
    const snap = await safeGet("practice_bank_bundles");
    snap.forEach(d => {
      const b = d.data();
      (b.questions || []).forEach(q => {
        rows.push({
          Subject: b.subject || "", Topic: b.topic || "", Question: q.q || "",
          OptionA: (q.options || [])[0] || "", OptionB: (q.options || [])[1] || "",
          OptionC: (q.options || [])[2] || "", OptionD: (q.options || [])[3] || "",
          CorrectOption: ["A", "B", "C", "D"][q.ans] || "A", Explanation: q.exp || ""
        });
      });
    });
  } else if (type === "payments") {
    const snap = await safeGet("payments");
    rows = snap.docs.map(d => {
      const p = d.data();
      return { InvoiceNo: p.invoiceNo || d.id, StudentID: p.studentId || "", StudentName: p.studentName || "", Plan: p.plan || "", Amount: p.amount || 0, Coupon: p.coupon || "", PaymentID: p.paymentId || "", Date: p.createdAt || "" };
    });
  } else if (type === "partners") {
    const snap = await safeGet("partners");
    rows = snap.docs.map(d => {
      const p = d.data();
      return { PartnerID: p.partnerId || d.id, Name: p.name || "", Mobile: p.mobile || "", Email: p.email || "", Coupon: p.couponCode || "", Status: p.status || "", Sales: p.totalSales || 0, Earned: p.totalEarned || 0, UPI: p.upi || "", BankAccount: p.bankAccount || "", IFSC: p.ifsc || "" };
    });
  }

  if (!rows.length) {
    if (status) status.innerText = "No records found to export.";
    return;
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, fileName);
  if (status) status.innerText = `Downloaded ${rows.length} record(s) into ${fileName}!`;
};


// =========================================================================
// CLOUDFLARE D1 & WORKER ADMIN INTEGRATION LAYER (Firebase Login Preserved)
// =========================================================================
(function initAdminD1Integration() {
  const adminApi = () => window.TG_ADMIN_API;

  // Bulk Upload Practice & NCERT Questions directly to Cloudflare D1
  window.uploadPracticeBankExcel = async function () {
    const fileInput = document.getElementById("pbExcelFile");
    const sectionType = document.getElementById("pbSectionType")?.value || "practice";
    const defSub = document.getElementById("pbDefSubject").value.trim();
    const defTop = document.getElementById("pbDefTopic").value.trim();
    const statusEl = document.getElementById("pbUploadStatus");
    const btn = document.getElementById("btnUploadPb");

    if (!fileInput.files.length) {
      alert("Please select an Excel or CSV file.");
      return;
    }
    if (!adminApi()) {
      alert("TG_ADMIN_API bridge not loaded. Check tg-admin-bridge.js.");
      return;
    }
    if (!adminApi().getAdminKey()) {
      const enteredKey = prompt("Apni Cloudflare ADMIN_API_KEY secret daalein:");
      if (!enteredKey || !enteredKey.trim()) {
        alert("ADMIN_API_KEY ke bina Cloudflare D1 upload nahi hoga.");
        return;
      }
      adminApi().setAdminKey(enteredKey.trim());
    }

    if (btn) btn.disabled = true;
    statusEl.style.color = "#1d4ed8";
    statusEl.innerText = "Reading Excel file for Cloudflare D1 upload...";

    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      if (!rows.length) {
        statusEl.innerText = "File is empty.";
        return;
      }

      const grouped = {};
      rows.forEach((r) => {
        const clsLevel = r.ClassLevel ? String(r.ClassLevel).trim() : "";
        const rawSub = (r.Subject || defSub || (sectionType === "ncert" ? "NCERT General" : "General")).trim();
        const top = (r.Topic || r.Chapter || defTop || "Mixed").trim();
        const key = `${sectionType}___${clsLevel}___${rawSub}___${top}`;
        if (!grouped[key]) {
          grouped[key] = {
            section: sectionType,
            ncert_class: sectionType === "ncert" ? (clsLevel || "NCERT") : "",
            subject: rawSub,
            topic: top,
            items: []
          };
        }

        const ansChar = String(r.CorrectOption || r.Answer || "A").trim().toUpperCase();
        const qEnVal = String(r.Question || r["Question En"] || r["Question_En"] || "").trim();
        const qHiVal = String(r.QuestionHi || r["Question Hi"] || r["Question_Hi"] || "").trim();
        const expEnVal = String(r.Explanation || r["Explanation En"] || r["Explanation_En"] || "").trim();
        const expHiVal = String(r.ExplanationHi || r["Explanation Hi"] || r["Explanation_Hi"] || "").trim();

        const opts = [
          { en: String(r.OptionA || "").trim(), hi: String(r.OptionAHi || r.OptionA || "").trim() },
          { en: String(r.OptionB || "").trim(), hi: String(r.OptionBHi || r.OptionB || "").trim() },
          { en: String(r.OptionC || "").trim(), hi: String(r.OptionCHi || r.OptionC || "").trim() },
          { en: String(r.OptionD || "").trim(), hi: String(r.OptionDHi || r.OptionD || "").trim() }
        ];

        grouped[key].items.push({
          q_no: grouped[key].items.length + 1,
          subject: rawSub,
          topic: top,
          ncert_class: sectionType === "ncert" ? (clsLevel || "NCERT") : "",
          question_en: qEnVal || qHiVal,
          question_hi: qHiVal || qEnVal,
          options: opts,
          correct_option: ["A", "B", "C", "D"].includes(ansChar) ? ansChar : "A",
          explanation_en: expEnVal || expHiVal,
          explanation_hi: expHiVal || expEnVal
        });
      });

      const BUNDLE_SIZE = 250;
      const batches = [];
      const ts = Date.now();
      for (const key in grouped) {
        const grp = grouped[key];
        for (let i = 0; i < grp.items.length; i += BUNDLE_SIZE) {
          const chunk = grp.items.slice(i, i + BUNDLE_SIZE);
          const packNum = Math.floor(i / BUNDLE_SIZE) + 1;
          const bundleId = `${grp.section}_${grp.ncert_class}_${grp.subject}_${grp.topic}_p${packNum}_${ts}_${batches.length}`
            .replace(/[^a-zA-Z0-9_]+/g, "_")
            .slice(0, 110);
          batches.push({
            bundle: {
              bundle_id: bundleId,
              subject: grp.subject,
              topic: grp.topic,
              ncert_class: grp.ncert_class,
              title_en: `${grp.subject} - ${grp.topic} (Pack ${packNum})`,
              title_hi: `${grp.subject} - ${grp.topic} (सेट ${packNum})`,
              is_free_sample: packNum === 1 ? 1 : 0
            },
            questions: chunk
          });
        }
      }

      let uploadedQs = 0;
      for (let i = 0; i < batches.length; i++) {
        statusEl.innerText = `Uploading pack ${i + 1} of ${batches.length} to Cloudflare D1...`;
        const resp = await adminApi().bulkUploadBundle(batches[i].bundle, batches[i].questions);
        if (!resp || !resp.ok) {
          throw new Error((resp && resp.error) || "Cloudflare D1 upload failed");
        }
        uploadedQs += Number(resp.inserted_questions || batches[i].questions.length);
      }

      statusEl.style.color = "#166534";
      statusEl.innerText = `✅ Cloudflare D1 में ${uploadedQs} Questions (${batches.length} Bundles) सफलतापूर्वक Upload हो गए!`;
      fileInput.value = "";
      await loadPracticeBundlesData();
    } catch (err) {
      console.error("D1 Upload Error:", err);
      statusEl.style.color = "#dc2626";
      statusEl.innerText = "Upload Error: " + (err.message || err);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  // Load Practice & NCERT Bundles list from Cloudflare D1
  window.loadPracticeBundlesData = async function () {
    const body = document.getElementById("pbBundlesBody");
    if (body) body.innerHTML = `<tr><td colspan="7" style="color:#1d4ed8;">Loading bundles from Cloudflare D1...</td></tr>`;
    try {
      if (adminApi()) {
        const res = await adminApi().getBundles({});
        if (res && res.ok && Array.isArray(res.bundles)) {
          cacheBundles = res.bundles.map((b, idx) => ({
            docId: b.bundle_id,
            section: (b.ncert_class || String(b.bundle_id || "").startsWith("ncert_")) ? "ncert" : "practice",
            subject: b.ncert_class ? `${b.ncert_class} - ${b.subject}` : (b.subject || "General"),
            topic: b.topic || "Mixed",
            packNumber: idx + 1,
            questionCount: Number(b.question_count || 0)
          }));
          renderPracticeBundlesTable(false);
          return;
        }
      }
    } catch (e) {
      console.error("D1 bundle load error:", e);
    }
  };

  // Delete single or multiple bundles from Cloudflare D1
  const origDeleteDocAndReload = window.deleteDocAndReload;
  window.deleteDocAndReload = async function (col, id, tabToReload) {
    if (col === "practice_bank_bundles" && adminApi()) {
      if (!confirm("Kya aap is bundle ko Cloudflare D1 se permanently delete karna chahte hain?")) return;
      await adminApi().deleteBundles([id]);
      await loadPracticeBundlesData();
      return;
    }
    if (typeof origDeleteDocAndReload === "function") {
      return origDeleteDocAndReload(col, id, tabToReload);
    }
  };

  window.bulkDeleteSelectedBundles = async function () {
    const ids = Array.from(document.querySelectorAll(".pb-row-chk:checked")).map((cb) => cb.value);
    if (!ids.length) {
      alert("Pehle checkboxes select karein.");
      return;
    }
    if (!confirm(`Selected ${ids.length} bundle(s) ko Cloudflare D1 se delete karein?`)) return;
    if (adminApi()) {
      await adminApi().deleteBundles(ids);
      await loadPracticeBundlesData();
    }
  };

  window.bulkDeleteFilteredBundles = async function () {
    if (!lastRenderedPbList.length) {
      alert("Delete karne ke liye koi bundle list mein nahi hai.");
      return;
    }
    if (!confirm(`Sabhi ${lastRenderedPbList.length} matching bundle(s) ko Cloudflare D1 se delete karein?`)) return;
    if (adminApi()) {
      await adminApi().deleteBundles(lastRenderedPbList.map((b) => b.docId));
      await loadPracticeBundlesData();
    }
  };
})();


// =========================================================================
// MOCK & LIVE TESTS CLOUDFLARE D1 INTEGRATION (Tab 10, Auth, Students, Partners, Banners remain on Firebase)
// =========================================================================
(function initAdminMockTestsD1() {
  const adminApi = () => window.TG_ADMIN_API;

  window.loadTestsData = async function () {
    const d1Tests = [];
    try {
      if (adminApi()) {
        const res = await adminApi().getTests("");
        if (res && res.ok && Array.isArray(res.tests)) {
          res.tests.forEach((t) => {
            let extra = {};
            try { extra = JSON.parse(t.title_hi || "{}"); } catch {}
            d1Tests.push({
              docId: t.test_id,
              source: "d1",
              title: t.title_en || t.test_id,
              mainCat: t.category || "General",
              subCat: extra.subCat || t.category || "General",
              isLive: Boolean(extra.isLive),
              isFree: !Boolean(t.is_paid),
              duration: Number(t.duration_mins || 60),
              marks: Number(t.total_marks || 100),
              negMark: Number(t.negative_marking || 0),
              qCount: Number(extra.qCount || 0)
            });
          });
        }
      }
    } catch (e) {
      console.warn("D1 tests load warning:", e);
    }

    const fbSnap = await safeGet("tests");
    const fbTests = fbSnap.docs.map((d) => ({ docId: d.id, source: "firebase", ...d.data() }));
    cacheTests = [...d1Tests, ...fbTests];
    renderTestsTable(false);
  };

  window.renderTestsTable = function (showAll = false) {
    const q = (document.getElementById("testSearchBox")?.value || "").trim().toLowerCase();
    const body = document.getElementById("testsTableBody");
    if (!body) return;
    if (!q && !showAll) {
      body.innerHTML = `<tr><td colspan="6" style="color:#64748b;">Total ${cacheTests.length} tests in database. Type in the search box above or click "Show All Tests" to view.</td></tr>`;
      return;
    }
    const list = showAll && !q
      ? cacheTests
      : cacheTests.filter((t) => (t.title || "").toLowerCase().includes(q) || (t.mainCat || "").toLowerCase().includes(q) || (t.subCat || "").toLowerCase().includes(q));
    body.innerHTML = list.slice(0, 60).map((t) => {
      const cnt = t.source === "d1" ? (t.qCount || "D1") : (Array.isArray(t.questions) ? t.questions.length : 0);
      const badge = t.source === "d1" ? `<span class="tag tag-ok">Cloudflare D1</span>` : `<span class="tag">Firebase</span>`;
      return `<tr>
        <td><strong>${t.title || t.docId}</strong> ${badge}</td>
        <td>${t.mainCat || "-"} / ${t.subCat || "-"}</td>
        <td>${t.isLive ? "All-India Live" : "Standard Mock"}</td>
        <td>${cnt} Qs</td>
        <td><span class="tag ${t.isFree ? 'tag-ok' : ''}">${t.isFree ? 'Free' : 'Pro Pass'}</span></td>
        <td><button class="btn btn-danger btn-sm" onclick="deleteMockTestEntry('${t.docId}','${t.source || 'firebase'}')">Delete</button></td>
      </tr>`;
    }).join("") || `<tr><td colspan="6" style="color:#64748b;">No tests matching search.</td></tr>`;
  };

  window.deleteMockTestEntry = async function (docId, source) {
    if (!confirm("Delete this Mock / Live test permanently?")) return;
    if (source === "d1" && adminApi()) {
      await adminApi().deleteMockTest(docId);
    } else {
      await db.collection("tests").doc(docId).delete();
    }
    await loadTestsData();
  };

  window.createTestFromExcel = async function () {
    const title = document.getElementById("tTitle").value.trim();
    const cat = document.getElementById("tCat").value.trim();
    const subCat = document.getElementById("tSubCat").value.trim() || cat;
    const isLive = document.getElementById("tType").value === "live";
    const isFree = document.getElementById("tFree").value === "true";
    const duration = Number(document.getElementById("tDuration").value) || 60;
    const posMark = Number(document.getElementById("tPos").value) || 1;
    const negMark = Number(document.getElementById("tNeg").value) || 0;
    const liveEndTime = document.getElementById("tLiveEnd").value || "";
    const fileInput = document.getElementById("tFile");
    const msg = document.getElementById("tUploadMsg");

    if (!title || !cat || !fileInput.files.length) {
      alert("Title, Category, and Excel file are required.");
      return;
    }
    if (!adminApi()) {
      alert("TG_ADMIN_API not loaded.");
      return;
    }

    msg.style.color = "#1d4ed8";
    msg.innerText = "Uploading Mock/Live Test to Cloudflare D1...";

    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const questions = rows.map((r, i) => ({
        qId: "Q" + (i + 1),
        question: r.Question || r.QuestionHi || "",
        questionHi: r.QuestionHi || r.Question || "",
        options: [r.OptionA || "", r.OptionB || "", r.OptionC || "", r.OptionD || ""],
        optionsHi: [r.OptionAHi || r.OptionA || "", r.OptionBHi || r.OptionB || "", r.OptionCHi || r.OptionC || "", r.OptionDHi || r.OptionD || ""],
        correctAnswer: ({ A: 0, B: 1, C: 2, D: 3 }[String(r.CorrectOption || "A").trim().toUpperCase()]) ?? 0,
        explanation: r.Explanation || "",
        explanationHi: r.ExplanationHi || r.Explanation || ""
      }));

      const testId = "test_" + Date.now();
      const totalMarks = Number((questions.length * posMark).toFixed(2));
      const metaHeader = JSON.stringify({
        subCat,
        isLive,
        liveEndTime,
        posMark,
        qCount: questions.length
      });

      const resp = await adminApi().saveMockTest({
        test_id: testId,
        category: cat,
        title_en: title,
        title_hi: metaHeader,
        duration_mins: duration,
        total_marks: totalMarks,
        negative_marking: negMark,
        is_paid: isFree ? 0 : 1,
        sub_cat: subCat,
        is_live: isLive,
        live_end_time: liveEndTime,
        pos_mark: posMark,
        questions
      });

      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || "Cloudflare D1 save failed");
      }

      msg.style.color = "#166534";
      msg.innerText = `✅ Cloudflare D1 में Test Published (${questions.length} Qs)!`;
      fileInput.value = "";
      await loadTestsData();
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    }
  };
})();


// =========================================================================
// SUBJECT-WISE PYQ BULK UPLOADER IN ADMIN TAB 4 (CLOUDFLARE D1)
// =========================================================================
(function initAdminPyqUploader() {
  const hostTab = document.getElementById("tab-practice");
  if (!hostTab || document.getElementById("pyqBulkUploaderCard")) return;

  const card = document.createElement("div");
  card.id = "pyqBulkUploaderCard";
  card.className = "panel-card";
  card.innerHTML = `
    <h3>Subject-Wise Previous Year Questions (PYQs) Bulk Uploader (Cloudflare D1)</h3>
    <p style="color:#64748b; margin-bottom:10px;">Upload Excel/CSV with columns: <strong>Subject, Topic, ExamYear</strong> (e.g., <em>SSC CGL 2024; UP Police 2024</em>), <strong>Question, QuestionHi, OptionA..D, OptionAHi..DHi, CorrectOption, Explanation, ExplanationHi</strong>. Students can read these free with green answers &amp; explanations even without login.</p>
    <div class="form-row">
      <div><label>Default Subject (if column empty)</label><input type="text" id="pyqDefSubject" placeholder="e.g., History, Polity, General Hindi" /></div>
      <div><label>Default Topic (if column empty)</label><input type="text" id="pyqDefTopic" placeholder="e.g., Modern History, Fundamental Rights" /></div>
      <div><label>Default Exam &amp; Year (if column empty)</label><input type="text" id="pyqDefExamYear" placeholder="e.g., SSC CGL 2024" /></div>
      <div><label>Select PYQ Excel / CSV File *</label><input type="file" id="pyqExcelFile" accept=".xlsx,.xls,.csv" /></div>
    </div>
    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
      <button type="button" class="btn btn-primary" id="btnUploadPyqs" onclick="uploadSubjectPyqExcel()">Upload PYQs to D1</button>
      <button type="button" class="btn btn-outline" onclick="downloadSamplePyqTemplate()">Download PYQ Template (.xlsx)</button>
      <span id="pyqUploadStatus" style="font-weight:600;"></span>
    </div>
  `;
  hostTab.appendChild(card);

  window.downloadSamplePyqTemplate = function () {
    const ws = XLSX.utils.json_to_sheet([{
      Subject: "Indian Polity",
      Topic: "Fundamental Rights",
      ExamYear: "SSC CGL 2024; UP Police Constable 2024",
      Question: "Which article of the Indian Constitution abolishes untouchability?",
      QuestionHi: "भारतीय संविधान का कौन सा अनुच्छेद अस्पृश्यता का अंत करता है?",
      OptionA: "Article 15", OptionB: "Article 17", OptionC: "Article 19", OptionD: "Article 21",
      OptionAHi: "अनुच्छेद 15", OptionBHi: "अनुच्छेद 17", OptionCHi: "अनुच्छेद 19", OptionDHi: "अनुच्छेद 21",
      CorrectOption: "B",
      Explanation: "Article 17 abolishes untouchability and forbids its practice in any form.",
      ExplanationHi: "अनुच्छेद 17 अस्पृश्यता को समाप्त करता है और इसके किसी भी रूप में आचरण को निषिद्ध करता है।"
    }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "PYQ_Questions");
    XLSX.writeFile(wb, "TaiyariGhar_SubjectWise_PYQ_Template.xlsx");
  };

  window.uploadSubjectPyqExcel = async function () {
    const fileInput = document.getElementById("pyqExcelFile");
    const defSub = document.getElementById("pyqDefSubject")?.value.trim() || "General";
    const defTop = document.getElementById("pyqDefTopic")?.value.trim() || "Mixed";
    const defExam = document.getElementById("pyqDefExamYear")?.value.trim() || "";
    const statusEl = document.getElementById("pyqUploadStatus");
    const btn = document.getElementById("btnUploadPyqs");

    if (!fileInput || !fileInput.files.length) {
      alert("Please select a PYQ Excel or CSV file.");
      return;
    }
    if (!window.TG_ADMIN_API?.bulkUploadPyqs) {
      alert("TG_ADMIN_API PYQ method missing.");
      return;
    }

    if (btn) btn.disabled = true;
    statusEl.style.color = "#1d4ed8";
    statusEl.innerText = "Reading PYQ file...";

    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      if (!rows.length) {
        statusEl.innerText = "File is empty.";
        return;
      }

      const ts = Date.now();
      const formatted = rows.map((r, idx) => {
        const qEn = String(r.Question || r["Question En"] || r.QuestionHi || "").trim();
        const qHi = String(r.QuestionHi || r["Question Hi"] || r.Question || "").trim();
        const expEn = String(r.Explanation || r["Explanation En"] || r.ExplanationHi || "").trim();
        const expHi = String(r.ExplanationHi || r["Explanation Hi"] || r.Explanation || "").trim();
        const ansChar = String(r.CorrectOption || r.Answer || "A").trim().toUpperCase();
        return {
          pyq_id: `pyq_${ts}_${idx + 1}`,
          subject: String(r.Subject || defSub).trim(),
          topic: String(r.Topic || r.Chapter || defTop).trim(),
          exam_year: String(r.ExamYear || r["Exam / Year"] || defExam).trim(),
          question_en: qEn,
          question_hi: qHi,
          options: [
            { en: String(r.OptionA || "").trim(), hi: String(r.OptionAHi || r.OptionA || "").trim() },
            { en: String(r.OptionB || "").trim(), hi: String(r.OptionBHi || r.OptionB || "").trim() },
            { en: String(r.OptionC || "").trim(), hi: String(r.OptionCHi || r.OptionC || "").trim() },
            { en: String(r.OptionD || "").trim(), hi: String(r.OptionDHi || r.OptionD || "").trim() }
          ],
          correct_option: ["A", "B", "C", "D"].includes(ansChar) ? ansChar : "A",
          explanation_en: expEn,
          explanation_hi: expHi
        };
      });

      const CHUNK = 100;
      let uploaded = 0;
      for (let i = 0; i < formatted.length; i += CHUNK) {
        const slice = formatted.slice(i, i + CHUNK);
        statusEl.innerText = `Uploading PYQs ${i + 1} to ${Math.min(i + CHUNK, formatted.length)} of ${formatted.length} to D1...`;
        const resp = await window.TG_ADMIN_API.bulkUploadPyqs(slice);
        if (!resp || !resp.ok) throw new Error((resp && resp.error) || "PYQ upload failed");
        uploaded += Number(resp.inserted || slice.length);
      }

      statusEl.style.color = "#166534";
      statusEl.innerText = `✅ Cloudflare D1 में ${uploaded} Subject-Wise PYQs Upload हो गए!`;
      fileInput.value = "";
    } catch (err) {
      statusEl.style.color = "#dc2626";
      statusEl.innerText = "Error: " + (err.message || err);
    } finally {
      if (btn) btn.disabled = false;
    }
  };
})();


// =========================================================================
// DIRECT BILINGUAL CURRENT AFFAIRS OBJECTIVE QUESTIONS (SINGLE + EXCEL BULK)
// =========================================================================
(function initDirectCaQuestionsAdmin() {
  const hostTab = document.getElementById("tab-updates");
  if (!hostTab || document.getElementById("directCaQuestionCard")) return;

  const todayIso = new Date().toISOString().split("T")[0];
  const card = document.createElement("div");
  card.id = "directCaQuestionCard";
  card.className = "panel-card";
  card.innerHTML = `
    <h3>🎯 Add Direct Current Affairs Objective Question (Bilingual EN / HI)</h3>
    <p style="color:#64748b; margin-bottom:10px;">
      Add standalone Current Affairs MCQs directly (single question or Excel bulk upload). Current month questions automatically appear in <strong>Daily CA Practice</strong> and auto-shift to <strong>Monthly CA Revision</strong> once the month ends!
    </p>
    <div class="form-row">
      <div><label>Question Date (YYYY-MM-DD) *</label><input type="date" id="dcaDate" value="${todayIso}" /></div>
      <div><label>Topic / Tag (Optional)</label><input type="text" id="dcaTopic" placeholder="e.g., Defence, Economy, Sports, Awards" /></div>
      <div><label>Correct Option *</label>
        <select id="dcaAns">
          <option value="0">Option A</option>
          <option value="1">Option B</option>
          <option value="2">Option C</option>
          <option value="3">Option D</option>
        </select>
      </div>
    </div>
    <div class="form-row">
      <div><label>Question (English) *</label><input type="text" id="dcaQEn" placeholder="Enter question in English" /></div>
      <div><label>Question (Hindi) *</label><input type="text" id="dcaQHi" placeholder="हिंदी में प्रश्न लिखें" /></div>
    </div>
    <div class="form-row">
      <div><label>Option A (EN)</label><input type="text" id="dcaOaEn" /></div>
      <div><label>Option B (EN)</label><input type="text" id="dcaObEn" /></div>
      <div><label>Option C (EN)</label><input type="text" id="dcaOcEn" /></div>
      <div><label>Option D (EN)</label><input type="text" id="dcaOdEn" /></div>
    </div>
    <div class="form-row">
      <div><label>Option A (HI)</label><input type="text" id="dcaOaHi" /></div>
      <div><label>Option B (HI)</label><input type="text" id="dcaObHi" /></div>
      <div><label>Option C (HI)</label><input type="text" id="dcaOcHi" /></div>
      <div><label>Option D (HI)</label><input type="text" id="dcaOdHi" /></div>
    </div>
    <div class="form-row">
      <div><label>Explanation (English)</label><input type="text" id="dcaExpEn" placeholder="Detailed explanation in English" /></div>
      <div><label>Explanation (Hindi)</label><input type="text" id="dcaExpHi" placeholder="हिंदी में विस्तृत व्याख्या" /></div>
    </div>
    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:14px;">
      <button type="button" class="btn btn-primary" id="btnSaveDirectCaQ" onclick="saveDirectCaQuestion()">Publish Direct CA Question</button>
      <span id="dcaSaveMsg" style="font-weight:600;"></span>
    </div>

    <hr style="border:none; border-top:1px dashed #cbd5e1; margin:14px 0;">
    <div class="form-row">
      <div><label>Bulk Upload CA MCQs via Excel / CSV (.xlsx, .csv)</label><input type="file" id="dcaExcelFile" accept=".xlsx,.xls,.csv" /></div>
      <div><label>Default Date (if Date column empty)</label><input type="date" id="dcaBulkDate" value="${todayIso}" /></div>
    </div>
    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
      <button type="button" class="btn btn-primary" id="btnBulkDirectCaQ" onclick="bulkUploadDirectCaExcel()">Bulk Upload CA Excel</button>
      <button type="button" class="btn btn-outline" onclick="downloadSampleCaMcqTemplate()">Download CA MCQ Template (.xlsx)</button>
      <span id="dcaBulkMsg" style="font-weight:600;"></span>
    </div>
  `;

  // Insert right before the Published Content Manage table card if present
  const pubTable = document.getElementById("publishedContentAdminBody");
  const pubCard = pubTable ? pubTable.closest(".panel-card") : null;
  if (pubCard && pubCard.parentNode === hostTab) {
    hostTab.insertBefore(card, pubCard);
  } else {
    hostTab.appendChild(card);
  }

  window.downloadSampleCaMcqTemplate = function () {
    const ws = XLSX.utils.json_to_sheet([{
      Date: todayIso,
      Topic: "National & Defence",
      Question: "Which two Union Ministers represented India in the India-Japan 2+2 Ministerial Meeting?",
      QuestionHi: "भारत-जापान 2+2 मंत्रिस्तरीय बैठक में भारत का प्रतिनिधित्व किन दो केंद्रीय मंत्रियों ने किया?",
      OptionA: "Rajnath Singh and Dr. S. Jaishankar",
      OptionB: "Amit Shah and Nirmala Sitharaman",
      OptionC: "Nitin Gadkari and Piyush Goyal",
      OptionD: "Dharmendra Pradhan and Ashwini Vaishnaw",
      OptionAHi: "राजनाथ सिंह और डॉ. एस. जयशंकर",
      OptionBHi: "अमित शाह और निर्मला सीतारमण",
      OptionCHi: "नितिन गडकरी और पीयूष गोयल",
      OptionDHi: "धर्मेंद्र प्रधान और अश्विनी वैष्णव",
      CorrectOption: "A",
      Explanation: "Defence Minister Rajnath Singh and External Affairs Minister Dr. S. Jaishankar co-chaired the meeting.",
      ExplanationHi: "रक्षा मंत्री राजनाथ सिंह और विदेश मंत्री डॉ. एस. जयशंकर ने इस बैठक की सह-अध्यक्षता की।"
    }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CA_MCQs");
    XLSX.writeFile(wb, "TaiyariGhar_CurrentAffairs_MCQ_Template.xlsx");
  };

  window.saveDirectCaQuestion = async function () {
    const dateVal = document.getElementById("dcaDate")?.value || todayIso;
    const topicVal = document.getElementById("dcaTopic")?.value.trim() || "Current Affairs";
    const ansIdx = Number(document.getElementById("dcaAns")?.value || 0);
    const qEn = document.getElementById("dcaQEn")?.value.trim() || "";
    const qHi = document.getElementById("dcaQHi")?.value.trim() || "";
    const optsEn = [
      document.getElementById("dcaOaEn")?.value.trim() || "",
      document.getElementById("dcaObEn")?.value.trim() || "",
      document.getElementById("dcaOcEn")?.value.trim() || "",
      document.getElementById("dcaOdEn")?.value.trim() || ""
    ];
    const optsHi = [
      document.getElementById("dcaOaHi")?.value.trim() || "",
      document.getElementById("dcaObHi")?.value.trim() || "",
      document.getElementById("dcaOcHi")?.value.trim() || "",
      document.getElementById("dcaOdHi")?.value.trim() || ""
    ];
    const expEn = document.getElementById("dcaExpEn")?.value.trim() || "";
    const expHi = document.getElementById("dcaExpHi")?.value.trim() || "";
    const msg = document.getElementById("dcaSaveMsg");

    if (!qEn && !qHi) {
      alert("Please enter the question in English or Hindi.");
      return;
    }
    msg.style.color = "#1d4ed8";
    msg.innerText = "Saving question...";
    await db.collection("current_affairs").add({
      type: "Daily",
      title: topicVal,
      titleHi: topicVal,
      date: dateVal,
      question: qEn || qHi,
      questionHi: qHi || qEn,
      options: optsEn.map((o, i) => o || optsHi[i] || ""),
      optionsHi: optsHi.map((o, i) => o || optsEn[i] || ""),
      correctAnswer: ansIdx,
      explanation: expEn || expHi,
      explanationHi: expHi || expEn,
      createdAt: new Date().toISOString()
    });
    msg.style.color = "#166534";
    msg.innerText = "✅ Direct CA Objective Question Published!";
    ["dcaQEn", "dcaQHi", "dcaOaEn", "dcaObEn", "dcaOcEn", "dcaOdEn", "dcaOaHi", "dcaObHi", "dcaOcHi", "dcaOdHi", "dcaExpEn", "dcaExpHi"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  };

  window.bulkUploadDirectCaExcel = async function () {
    const fileInput = document.getElementById("dcaExcelFile");
    const defDate = document.getElementById("dcaBulkDate")?.value || todayIso;
    const msg = document.getElementById("dcaBulkMsg");
    if (!fileInput || !fileInput.files.length) {
      alert("Please select an Excel or CSV file.");
      return;
    }
    msg.style.color = "#1d4ed8";
    msg.innerText = "Uploading CA MCQs...";
    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      if (!rows.length) { msg.innerText = "File is empty."; return; }

      const batch = db.batch();
      let count = 0;
      rows.forEach(r => {
        const qEn = String(r.Question || r["Question En"] || "").trim();
        const qHi = String(r.QuestionHi || r["Question Hi"] || "").trim();
        if (!qEn && !qHi) return;
        const ansChar = String(r.CorrectOption || r.Answer || "A").trim().toUpperCase();
        const ansIdx = { A: 0, B: 1, C: 2, D: 3 }[ansChar] ?? 0;
        const dStr = String(r.Date || defDate).trim();
        const topic = String(r.Topic || r.Category || "Current Affairs").trim();
        const ref = db.collection("current_affairs").doc();
        batch.set(ref, {
          type: "Daily",
          title: topic,
          titleHi: topic,
          date: dStr,
          question: qEn || qHi,
          questionHi: qHi || qEn,
          options: [
            String(r.OptionA || r.OptionAHi || "").trim(),
            String(r.OptionB || r.OptionBHi || "").trim(),
            String(r.OptionC || r.OptionCHi || "").trim(),
            String(r.OptionD || r.OptionDHi || "").trim()
          ],
          optionsHi: [
            String(r.OptionAHi || r.OptionA || "").trim(),
            String(r.OptionBHi || r.OptionB || "").trim(),
            String(r.OptionCHi || r.OptionC || "").trim(),
            String(r.OptionDHi || r.OptionD || "").trim()
          ],
          correctAnswer: ansIdx,
          explanation: String(r.Explanation || r.ExplanationHi || "").trim(),
          explanationHi: String(r.ExplanationHi || r.Explanation || "").trim(),
          createdAt: new Date().toISOString()
        });
        count++;
      });
      await batch.commit();
      msg.style.color = "#166534";
      msg.innerText = `✅ Uploaded ${count} Bilingual Current Affairs MCQs!`;
      fileInput.value = "";
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + err.message;
    }
  };
})();


// =========================================================================
// SECURE CLOUDFLARE WORKER ADMIN LOGIN & FULL PRICING + COUPON MANAGER
// =========================================================================
(function initWorkerAdminAuthAndPricing() {
  const adminApi = () => window.TG_ADMIN_API;
  let adminPromoCoupons = [];

  function renderFullPricingManagerUI() {
    const tab = document.getElementById("tab-settings");
    if (!tab || document.getElementById("tgProPricingBuilder")) return;

    tab.innerHTML = `
      <div class="panel-card" id="tgProPricingBuilder">
        <h3>12. Pro Pass Plans, Pricing &amp; Promo Coupons Manager (Cloudflare D1 Live)</h3>
        <p style="color:#64748b; margin-bottom:14px;">Yahan se aap teeno subscription cards ke <strong>Months, Validity Days, MRP (Crossed Price), Offer Price</strong> aur <strong>Promo Coupons (₹ Discount + Extra Validity Days)</strong> poori tarah control kar sakte hain.</p>

        <h4 style="color:#1e1b4b; margin:12px 0 8px;">📦 Subscription Plans Configuration</h4>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:14px; margin-bottom:18px;">
          <div style="border:1.5px solid #cbd5e1; border-radius:10px; padding:14px; background:#f8fafc;">
            <strong style="color:#4f46e5;">Plan Card 1 (Starter)</strong>
            <div class="form-row" style="margin-top:8px;">
              <div><label>Months</label><input type="number" id="p1Months" value="3" /></div>
              <div><label>Validity (Days)</label><input type="number" id="p1Days" value="90" /></div>
            </div>
            <div class="form-row">
              <div><label>MRP Crossed (₹)</label><input type="number" id="p1Mrp" value="149" /></div>
              <div><label>Offer Price (₹)</label><input type="number" id="p1Price" value="99" /></div>
            </div>
          </div>

          <div style="border:1.5px solid #cbd5e1; border-radius:10px; padding:14px; background:#f8fafc;">
            <strong style="color:#0f766e;">Plan Card 2 (Popular)</strong>
            <div class="form-row" style="margin-top:8px;">
              <div><label>Months</label><input type="number" id="p2Months" value="6" /></div>
              <div><label>Validity (Days)</label><input type="number" id="p2Days" value="180" /></div>
            </div>
            <div class="form-row">
              <div><label>MRP Crossed (₹)</label><input type="number" id="p2Mrp" value="249" /></div>
              <div><label>Offer Price (₹)</label><input type="number" id="p2Price" value="199" /></div>
            </div>
          </div>

          <div style="border:1.5px solid #cbd5e1; border-radius:10px; padding:14px; background:#f8fafc;">
            <strong style="color:#b45309;">Plan Card 3 (Best Value)</strong>
            <div class="form-row" style="margin-top:8px;">
              <div><label>Months</label><input type="number" id="p3Months" value="12" /></div>
              <div><label>Validity (Days)</label><input type="number" id="p3Days" value="365" /></div>
            </div>
            <div class="form-row">
              <div><label>MRP Crossed (₹)</label><input type="number" id="p3Mrp" value="399" /></div>
              <div><label>Offer Price (₹)</label><input type="number" id="p3Price" value="249" /></div>
            </div>
          </div>
        </div>

        <h4 style="color:#1e1b4b; margin:14px 0 8px;">🎟️ Promo Coupon Codes (₹ Discount + Extra Validity Days)</h4>
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:14px; margin-bottom:14px;">
          <div class="form-row">
            <div><label>Coupon Code *</label><input type="text" id="newCpnCode" placeholder="e.g. WELCOME80" style="text-transform:uppercase;" /></div>
            <div><label>Discount Amount (₹) *</label><input type="number" id="newCpnDisc" placeholder="e.g. 80" value="50" /></div>
            <div><label>Extra Validity (Days)</label><input type="number" id="newCpnDays" placeholder="e.g. 15" value="0" /></div>
            <div><label>Min Plan Price Required (₹)</label><input type="number" id="newCpnMinPrice" placeholder="e.g. 199" value="99" /></div>
          </div>
          <button type="button" class="btn btn-outline" onclick="addPromoCouponRow()">+ Add Coupon Code</button>

          <div style="overflow-x:auto; margin-top:12px;">
            <table style="width:100%; border-collapse:collapse; font-size:13px;">
              <thead>
                <tr style="background:#e2e8f0; text-align:left;">
                  <th style="padding:8px;">Coupon Code</th>
                  <th style="padding:8px;">Discount (₹)</th>
                  <th style="padding:8px;">Extra Validity</th>
                  <th style="padding:8px;">Min Plan Price</th>
                  <th style="padding:8px;">Action</th>
                </tr>
              </thead>
              <tbody id="promoCouponsTableBody"></tbody>
            </table>
          </div>
        </div>

        <div class="form-row">
          <div><label>Support WhatsApp / Telegram Link</label><input type="text" id="setSupportLink" placeholder="https://t.me/taiyarighar" /></div>
        </div>

        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:10px;">
          <button type="button" class="btn btn-primary" onclick="savePricingSettings()">💾 Save All Plans &amp; Coupons</button>
          <span id="setSaveMsg" style="font-weight:700;"></span>
        </div>
      </div>
    `;
  }

  function renderPromoCouponsTable() {
    const tbody = document.getElementById("promoCouponsTableBody");
    if (!tbody) return;
    if (!adminPromoCoupons.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="padding:10px; color:#64748b;">No active promo coupons yet. Add a coupon code above and click Save.</td></tr>`;
      return;
    }
    tbody.innerHTML = adminPromoCoupons.map((c, idx) => `
      <tr style="border-bottom:1px solid #e2e8f0; background:#ffffff;">
        <td style="padding:8px;"><strong>${c.code}</strong></td>
        <td style="padding:8px; color:#059669; font-weight:700;">- ₹${c.discount}</td>
        <td style="padding:8px; color:#4f46e5; font-weight:600;">+${c.extraDays || 0} Days</td>
        <td style="padding:8px;">₹${c.minPrice || 0}+</td>
        <td style="padding:8px;"><button type="button" class="btn btn-danger btn-sm" onclick="removePromoCouponRow(${idx})">Remove</button></td>
      </tr>
    `).join("");
  }

  window.addPromoCouponRow = function () {
    const code = (document.getElementById("newCpnCode")?.value || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const discount = Math.max(0, Number(document.getElementById("newCpnDisc")?.value || 0));
    const extraDays = Math.max(0, Number(document.getElementById("newCpnDays")?.value || 0));
    const minPrice = Math.max(0, Number(document.getElementById("newCpnMinPrice")?.value || 0));
    if (!code) { alert("Please enter a valid Coupon Code (e.g. WELCOME80)."); return; }
    if (discount <= 0 && extraDays <= 0) { alert("Enter either Discount (₹) or Extra Validity Days."); return; }
    adminPromoCoupons = adminPromoCoupons.filter(c => c.code !== code);
    adminPromoCoupons.push({ code, discount, extraDays, minPrice });
    document.getElementById("newCpnCode").value = "";
    renderPromoCouponsTable();
  };

  window.removePromoCouponRow = function (idx) {
    adminPromoCoupons.splice(idx, 1);
    renderPromoCouponsTable();
  };

  window.loginAdmin = async function () {
    const email = document.getElementById("admEmail").value.trim().toLowerCase();
    const pass = document.getElementById("admPass").value.trim();
    const err = document.getElementById("admLoginErr");
    err.innerText = "";

    if (email !== "madhupverma8@gmail.com") {
      err.innerText = "Access Denied: Only madhupverma8@gmail.com is authorized.";
      return;
    }
    if (!pass) {
      err.innerText = "Please enter your Admin Key / Password.";
      return;
    }

    try {
      if (adminApi() && typeof adminApi().verifyAdminKey === "function") {
        const check = await adminApi().verifyAdminKey(pass);
        if (check && check.ok) {
          adminApi().setAdminKey(pass);
          sessionStorage.setItem("tg_admin_fs_auth", "1");
          showAdminWorkspaceUI();
          return;
        }
      }
    } catch (wErr) {
      console.warn("Worker verify fallback:", wErr);
    }

    try {
      await auth.signInWithEmailAndPassword(email, pass);
    } catch (e) {
      err.innerText = "Invalid Admin Key / Password. Please enter your Cloudflare ADMIN_API_KEY.";
    }
  };

  window.loadPricingSettings = async function () {
    renderFullPricingManagerUI();
    try {
      if (adminApi() && typeof adminApi().getPricingSettings === "function") {
        const res = await adminApi().getPricingSettings();
        if (res && res.ok && res.settings) {
          const d = res.settings;
          const plans = Array.isArray(d.plans) ? d.plans : null;
          if (plans && plans.length >= 3) {
            document.getElementById("p1Months").value = plans[0].months || 3;
            document.getElementById("p1Days").value = plans[0].days || 90;
            document.getElementById("p1Mrp").value = plans[0].mrp || 149;
            document.getElementById("p1Price").value = plans[0].price || 99;

            document.getElementById("p2Months").value = plans[1].months || 6;
            document.getElementById("p2Days").value = plans[1].days || 180;
            document.getElementById("p2Mrp").value = plans[1].mrp || 249;
            document.getElementById("p2Price").value = plans[1].price || 199;

            document.getElementById("p3Months").value = plans[2].months || 12;
            document.getElementById("p3Days").value = plans[2].days || 365;
            document.getElementById("p3Mrp").value = plans[2].mrp || 399;
            document.getElementById("p3Price").value = plans[2].price || 249;
          } else {
            if (d.Plan3_MRP) document.getElementById("p1Mrp").value = d.Plan3_MRP;
            if (d.Plan3_Price) document.getElementById("p1Price").value = d.Plan3_Price;
            if (d.Plan6_MRP) document.getElementById("p2Mrp").value = d.Plan6_MRP;
            if (d.Plan6_Price) document.getElementById("p2Price").value = d.Plan6_Price;
            if (d.Plan12_MRP) document.getElementById("p3Mrp").value = d.Plan12_MRP;
            if (d.Plan12_Price) document.getElementById("p3Price").value = d.Plan12_Price;
          }

          if (Array.isArray(d.coupons)) {
            adminPromoCoupons = d.coupons;
          } else if (d.globalCoupon) {
            adminPromoCoupons = [{
              code: String(d.globalCoupon).toUpperCase(),
              discount: Number(d.globalDiscount || 0),
              extraDays: 0,
              minPrice: 0
            }];
          }
          if (d.supportLink !== undefined) document.getElementById("setSupportLink").value = d.supportLink;
        }
      }
    } catch (e) {
      console.warn("Load pricing error:", e);
    }
    renderPromoCouponsTable();
  };

  window.savePricingSettings = async function () {
    const msg = document.getElementById("setSaveMsg");
    if (!adminApi()) { alert("TG_ADMIN_API bridge missing."); return; }
    if (!adminApi().getAdminKey()) {
      const k = prompt("Enter your Cloudflare ADMIN_API_KEY:");
      if (!k) return;
      adminApi().setAdminKey(k.trim());
    }

    const plans = [
      {
        months: Number(document.getElementById("p1Months").value) || 3,
        days: Number(document.getElementById("p1Days").value) || 90,
        mrp: Number(document.getElementById("p1Mrp").value) || 149,
        price: Number(document.getElementById("p1Price").value) || 99
      },
      {
        months: Number(document.getElementById("p2Months").value) || 6,
        days: Number(document.getElementById("p2Days").value) || 180,
        mrp: Number(document.getElementById("p2Mrp").value) || 249,
        price: Number(document.getElementById("p2Price").value) || 199
      },
      {
        months: Number(document.getElementById("p3Months").value) || 12,
        days: Number(document.getElementById("p3Days").value) || 365,
        mrp: Number(document.getElementById("p3Mrp").value) || 399,
        price: Number(document.getElementById("p3Price").value) || 249
      }
    ];

    msg.style.color = "#1d4ed8";
    msg.innerText = "Saving Plans & Coupons to Cloudflare D1...";

    try {
      const resp = await adminApi().savePricingSettings({
        plans,
        Plan3_MRP: String(plans[0].mrp),
        Plan3_Price: String(plans[0].price),
        Plan6_MRP: String(plans[1].mrp),
        Plan6_Price: String(plans[1].price),
        Plan12_MRP: String(plans[2].mrp),
        Plan12_Price: String(plans[2].price),
        coupons: adminPromoCoupons,
        globalCoupon: adminPromoCoupons[0] ? adminPromoCoupons[0].code : "",
        globalDiscount: adminPromoCoupons[0] ? adminPromoCoupons[0].discount : 0,
        supportLink: document.getElementById("setSupportLink").value.trim()
      });

      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || "Unauthorized or save failed");
      }
      msg.style.color = "#166534";
      msg.innerText = "✅ All Plans & Coupons Saved Live on Cloudflare D1!";
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    }
  };
})();


// =========================================================================
// UPGRADE V34: COUPON EDIT/DELETE, SECTIONAL TEST CONFIG & MASTER BI + SQL BUILDER
// =========================================================================
(function initAdvancedBiAndSectionalAdmin() {
  const adminApi = () => window.TG_ADMIN_API;

  // 1. Enhance Tab 12 Coupon Table with Edit + Delete support
  window.editPromoCouponRow = function (idx) {
    const table = document.getElementById("promoCouponsTableBody");
    if (!table) return;
    const row = table.children[idx];
    if (!row) return;
    const cells = row.querySelectorAll("td");
    if (cells.length < 4) return;
    const code = cells[0].innerText.trim();
    const disc = Number(cells[1].innerText.replace(/[^0-9.]/g, "")) || 0;
    const days = Number(cells[2].innerText.replace(/[^0-9.]/g, "")) || 0;
    const minP = Number(cells[3].innerText.replace(/[^0-9.]/g, "")) || 0;

    if (document.getElementById("newCpnCode")) document.getElementById("newCpnCode").value = code;
    if (document.getElementById("newCpnDisc")) document.getElementById("newCpnDisc").value = disc;
    if (document.getElementById("newCpnDays")) document.getElementById("newCpnDays").value = days;
    if (document.getElementById("newCpnMinPrice")) document.getElementById("newCpnMinPrice").value = minP;
    if (typeof window.removePromoCouponRow === "function") {
      window.removePromoCouponRow(idx);
    }
    document.getElementById("newCpnCode")?.focus();
  };

  const origAddCoupon = window.addPromoCouponRow;
  if (typeof origAddCoupon === "function") {
    window.addPromoCouponRow = function () {
      origAddCoupon.apply(this, arguments);
      injectEditButtonsIntoCouponTable();
    };
  }

  function injectEditButtonsIntoCouponTable() {
    const tbody = document.getElementById("promoCouponsTableBody");
    if (!tbody) return;
    Array.from(tbody.querySelectorAll("tr")).forEach((tr, idx) => {
      const actionTd = tr.querySelector("td:last-child");
      if (!actionTd || actionTd.querySelector(".btn-edit-cpn")) return;
      if (!actionTd.querySelector("button")) return;
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-outline btn-sm btn-edit-cpn";
      editBtn.style.marginRight = "6px";
      editBtn.innerText = "Edit";
      editBtn.onclick = () => window.editPromoCouponRow(idx);
      actionTd.insertBefore(editBtn, actionTd.firstChild);
    });
  }

  const origLoadPricing = window.loadPricingSettings;
  if (typeof origLoadPricing === "function") {
    window.loadPricingSettings = async function () {
      await origLoadPricing.apply(this, arguments);
      injectEditButtonsIntoCouponTable();
    };
  }

  // 2. Inject Sectional Timer & Cutoff Builder inside Tab 3 (Mock & Live Tests)
  function injectSectionalConfigIntoTestTab() {
    const tabTests = document.getElementById("tab-tests");
    if (!tabTests || document.getElementById("tgSectionalConfigBox")) return;
    const uploadMsg = document.getElementById("tUploadMsg");
    const anchorParent = uploadMsg ? uploadMsg.parentElement : tabTests.querySelector(".panel-card");
    if (!anchorParent) return;

    const box = document.createElement("div");
    box.id = "tgSectionalConfigBox";
    box.style = "margin:14px 0; padding:14px; background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:10px;";
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <label style="display:flex; align-items:center; gap:8px; font-weight:700; color:#1e1b4b; cursor:pointer; margin:0;">
          <input type="checkbox" id="tSectionalModeChk" onchange="toggleSectionalBuilderRows()" style="width:16px; height:16px;" />
          Enable Strict Sectional Timer &amp; Sectional Cutoff
        </label>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('tSectionalModeChk').checked=true; toggleSectionalBuilderRows(); addTestSectionalRow('', 15, 10);">+ Add Section &amp; Cutoff</button>
          <span style="font-size:12px; color:#4f46e5; font-weight:600;">Excel me <code>Section</code> &amp; <code>Difficulty</code> columns supported</span>
        </div>
      </div>
      <div id="tSectionalRowsWrap" style="display:none; margin-top:12px;">
        <p style="font-size:12.5px; color:#475569; margin-bottom:8px;">
          Har section ka naam (Excel ke <strong>Section</strong> column se match hona chahiye), uska locked time (minutes), aur qualifying cutoff marks set karein:
        </p>
        <div id="tSectionalRowsList"></div>
        <button type="button" class="btn btn-outline btn-sm" onclick="addTestSectionalRow('', 15, 10)" style="margin-top:6px;">+ Add More Section</button>
      </div>
    `;
    anchorParent.parentNode.insertBefore(box, anchorParent);
  }

  window.toggleSectionalBuilderRows = function () {
    const chk = document.getElementById("tSectionalModeChk");
    const wrap = document.getElementById("tSectionalRowsWrap");
    if (!chk || !wrap) return;
    wrap.style.display = chk.checked ? "block" : "none";
    wrap.classList.toggle("hidden", !chk.checked);
    if (chk.checked && document.getElementById("tSectionalRowsList")?.children.length === 0) {
      addTestSectionalRow("Section 1", 15, 10);
      addTestSectionalRow("Section 2", 15, 10);
    }
  };

  window.addTestSectionalRow = function (name = "", mins = 15, cutoff = 10) {
    const list = document.getElementById("tSectionalRowsList");
    if (!list) return;
    const row = document.createElement("div");
    row.className = "form-row tg-sec-cfg-row";
    row.style = "margin-bottom:6px; align-items:end;";
    row.innerHTML = `
      <div><label>Section Name *</label><input type="text" class="sec-name" value="${name}" placeholder="e.g. English / Reasoning" /></div>
      <div><label>Time (Minutes) *</label><input type="number" class="sec-mins" value="${mins}" min="1" /></div>
      <div><label>Section Cutoff Marks</label><input type="number" step="0.5" class="sec-cutoff" value="${cutoff}" min="0" /></div>
      <div><button type="button" class="btn btn-danger btn-sm" onclick="this.closest('.tg-sec-cfg-row').remove()">Remove</button></div>
    `;
    list.appendChild(row);
  };

  // Override downloadSampleTestTemplate to include Section & Difficulty columns
  window.downloadSampleTestTemplate = function () {
    const ws = XLSX.utils.json_to_sheet([
      {
        Section: "General Knowledge",
        Difficulty: "Easy",
        Question: "What is the capital of India?",
        QuestionHi: "भारत की राजधानी क्या है?",
        OptionA: "Mumbai", OptionB: "New Delhi", OptionC: "Kolkata", OptionD: "Chennai",
        OptionAHi: "मुंबई", OptionBHi: "नई दिल्ली", OptionCHi: "कोलकाता", OptionDHi: "चेन्नई",
        CorrectOption: "B",
        Explanation: "New Delhi is the capital of India.",
        ExplanationHi: "नई दिल्ली भारत की राजधानी है।"
      },
      {
        Section: "Reasoning",
        Difficulty: "Medium",
        Question: "Find the next number in series: 2, 6, 12, 20, ?",
        QuestionHi: "श्रृंखला में अगली संख्या ज्ञात करें: 2, 6, 12, 20, ?",
        OptionA: "28", OptionB: "30", OptionC: "32", OptionD: "26",
        OptionAHi: "28", OptionBHi: "30", OptionCHi: "32", OptionDHi: "26",
        CorrectOption: "B",
        Explanation: "Differences are +4, +6, +8, +10 => 20 + 10 = 30.",
        ExplanationHi: "अंतर क्रमशः +4, +6, +8, +10 है => 20 + 10 = 30।"
      }
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "MockTestQuestions");
    XLSX.writeFile(wb, "TaiyariGhar_Sectional_MockTest_Template.xlsx");
  };

  // Override createTestFromExcel so Section, Difficulty & Strict Sectional Config are saved
  window.createTestFromExcel = async function () {
    const title = document.getElementById("tTitle").value.trim();
    const cat = document.getElementById("tCat").value.trim();
    const subCat = document.getElementById("tSubCat").value.trim() || cat;
    const isLive = document.getElementById("tType").value === "live";
    const isFree = document.getElementById("tFree").value === "true";
    let duration = Number(document.getElementById("tDuration").value) || 60;
    const posMark = Number(document.getElementById("tPos").value) || 1;
    const negMark = Number(document.getElementById("tNeg").value) || 0;
    const liveEndTime = document.getElementById("tLiveEnd").value || "";
    const fileInput = document.getElementById("tFile");
    const msg = document.getElementById("tUploadMsg");

    const sectionalMode = Boolean(document.getElementById("tSectionalModeChk")?.checked);
    const sectionalConfig = [];
    if (sectionalMode) {
      document.querySelectorAll(".tg-sec-cfg-row").forEach((r) => {
        const sName = r.querySelector(".sec-name")?.value.trim();
        const sMins = Number(r.querySelector(".sec-mins")?.value) || 15;
        const sCut = Number(r.querySelector(".sec-cutoff")?.value) || 0;
        if (sName) sectionalConfig.push({ name: sName, minutes: sMins, cutoff: sCut });
      });
      if (!sectionalConfig.length) {
        alert("Sectional Mode ON hai — kam se kam 1 section ka naam aur time daalein.");
        return;
      }
      duration = sectionalConfig.reduce((acc, s) => acc + s.minutes, 0);
      document.getElementById("tDuration").value = duration;
    }

    if (!title || !cat || !fileInput.files.length) {
      alert("Title, Category, and Excel file are required.");
      return;
    }
    if (!adminApi()) {
      alert("TG_ADMIN_API not loaded.");
      return;
    }

    msg.style.color = "#1d4ed8";
    msg.innerText = "Uploading Mock/Live Test to Cloudflare D1...";

    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const questions = rows.map((r, i) => ({
        qId: "Q" + (i + 1),
        section: String(r.Section || r.Subject || (sectionalConfig[0]?.name || "General")).trim(),
        subject: String(r.Section || r.Subject || (sectionalConfig[0]?.name || "General")).trim(),
        difficulty: String(r.Difficulty || r.Level || "Medium").trim(),
        question: r.Question || r.QuestionHi || "",
        questionHi: r.QuestionHi || r.Question || "",
        options: [r.OptionA || "", r.OptionB || "", r.OptionC || "", r.OptionD || ""],
        optionsHi: [r.OptionAHi || r.OptionA || "", r.OptionBHi || r.OptionB || "", r.OptionCHi || r.OptionC || "", r.OptionDHi || r.OptionD || ""],
        correctAnswer: ({ A: 0, B: 1, C: 2, D: 3 }[String(r.CorrectOption || "A").trim().toUpperCase()]) ?? 0,
        explanation: r.Explanation || "",
        explanationHi: r.ExplanationHi || r.Explanation || ""
      }));

      const testId = "test_" + Date.now();
      const totalMarks = Number((questions.length * posMark).toFixed(2));
      const metaHeader = JSON.stringify({
        subCat,
        isLive,
        liveEndTime,
        posMark,
        sectionalMode,
        sectionalConfig,
        qCount: questions.length
      });

      const resp = await adminApi().saveMockTest({
        test_id: testId,
        category: cat,
        title_en: title,
        title_hi: metaHeader,
        duration_mins: duration,
        total_marks: totalMarks,
        negative_marking: negMark,
        is_paid: isFree ? 0 : 1,
        sub_cat: subCat,
        is_live: isLive,
        live_end_time: liveEndTime,
        pos_mark: posMark,
        sectional_mode: sectionalMode,
        sectional_config: sectionalConfig,
        questions
      });

      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || "Cloudflare D1 save failed");
      }

      msg.style.color = "#166534";
      msg.innerText = `✅ Cloudflare D1 में Test Published (${questions.length} Qs${sectionalMode ? ", Strict Sectional Mode ON" : ""})!`;
      fileInput.value = "";
      await loadTestsData();
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    }
  };

  // 3. Inject New Sidebar Tab: "13. Master BI & SQL Analytics"
  function injectMasterBiTab() {
    const sidebar = document.querySelector(".sidebar") || document.getElementById("nav-settings")?.parentElement;
    const mainArea = document.getElementById("tab-settings")?.parentElement;
    if (!sidebar || !mainArea || document.getElementById("nav-masterbi")) return;

    const navBtn = document.createElement("div");
    navBtn.id = "nav-masterbi";
    navBtn.className = "nav-item";
    navBtn.innerText = "13. Master BI & SQL Export";
    navBtn.onclick = () => window.switchAdminTab("masterbi");
    sidebar.appendChild(navBtn);

    TAB_TITLES.masterbi = "13. Master BI, SQL Analytics & 1-Click Data Export";

    const tabDiv = document.createElement("div");
    tabDiv.id = "tab-masterbi";
    tabDiv.className = "hidden";
    tabDiv.innerHTML = `
      <div class="panel-card" style="border-top:4px solid #4f46e5;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding-bottom:12px; border-bottom:1px solid #e2e8f0; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="logo.png" alt="TaiyariGhar" style="height:32px; border-radius:6px;" onerror="this.style.display='none'" />
            <div>
              <h3 style="margin:0; color:#1e1b4b;">TaiyariGhar — Master BI &amp; SQL Analytics Builder</h3>
              <div style="font-size:12px; color:#4f46e5; font-weight:600;">www.taiyarighar.in • Hybrid SQL (Cloudflare D1) + Firestore Live Intelligence</div>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" onclick="exportMasterCsvPack('users')">⬇️ users_data.csv</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="exportMasterCsvPack('attempts')">⬇️ test_attempts.csv</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="exportMasterCsvPack('payments')">⬇️ payments_data.csv</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="exportMasterCsvPack('all_excel')">📊 Download Full Master Workbook (.xlsx)</button>
          </div>
        </div>

        <h4 style="margin:0 0 8px; color:#0f172a;">Step 1: Select Analytics Views to Build Your Custom Dashboard</h4>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:10px; background:#f8fafc; padding:14px; border:1px solid #cbd5e1; border-radius:10px; margin-bottom:14px;">
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:600; cursor:pointer;">
            <input type="checkbox" class="bi-metric-chk" value="funnel" checked /> Conversion Funnel &amp; Coupon Revenue (SQL CASE)
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:600; cursor:pointer;">
            <input type="checkbox" class="bi-metric-chk" value="demand" checked /> Exam Demand &amp; Score Heatmap (SQL GROUP BY)
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:600; cursor:pointer;">
            <input type="checkbox" class="bi-metric-chk" value="quality" checked /> Question Quality &amp; Drop-off Alert (&gt;80% Wrong / &gt;150s)
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:600; cursor:pointer;">
            <input type="checkbox" class="bi-metric-chk" value="churn" checked /> User Retention &amp; Dormant Churn Cohort (7+ Days)
          </label>
        </div>

        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:16px;">
          <div>
            <label style="font-size:12px; font-weight:600;">Date Range Filter</label>
            <select id="biDateRangeFilter">
              <option value="all">All Time</option>
              <option value="30">Last 30 Days</option>
              <option value="7">Last 7 Days</option>
            </select>
          </div>
          <div style="padding-top:16px;">
            <button type="button" class="btn btn-primary" onclick="generateAdminMasterBiDashboard()">🚀 Create Dashboard</button>
          </div>
          <span id="biBuilderStatus" style="padding-top:16px; font-weight:600; color:#4f46e5;"></span>
        </div>

        <div id="adminBiRenderedWorkspace"></div>

        <div style="margin-top:18px; padding-top:10px; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; font-size:11.5px; color:#64748b;">
          <span>TaiyariGhar Analytics Engine • Power BI &amp; Excel Ready</span>
          <span>www.taiyarighar.in</span>
        </div>
      </div>
    `;
    mainArea.appendChild(tabDiv);
  }

  let cachedMasterDataset = null;

  async function collectUnifiedMasterDataset() {
    const [stSnap, resSnap, paySnap, tSnap] = await Promise.all([
      safeGet("students"),
      safeGet("results"),
      safeGet("payments"),
      safeGet("tests")
    ]);

    const students = stSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const results = resSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const payments = paySnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const tests = tSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    let d1Bi = { exam_demand_sql: [], churn_cohort_sql: [], d1_attempts: [], d1_payments: [] };
    try {
      const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
      const key = adminApi()?.getAdminKey() || "";
      if (key) {
        const resp = await fetch(base + "/api/admin/bi-analytics", { headers: { "X-Admin-Key": key } });
        const json = await resp.json();
        if (json && json.ok) d1Bi = json;
      }
    } catch (e) {}

    cachedMasterDataset = { students, results, payments, tests, d1Bi };
    return cachedMasterDataset;
  }

  window.generateAdminMasterBiDashboard = async function () {
    const status = document.getElementById("biBuilderStatus");
    const out = document.getElementById("adminBiRenderedWorkspace");
    if (!out) return;

    const selected = Array.from(document.querySelectorAll(".bi-metric-chk:checked")).map(c => c.value);
    if (!selected.length) {
      alert("Kam se kam 1 analytics module select karein.");
      return;
    }

    const daysFilter = document.getElementById("biDateRangeFilter")?.value || "all";
    const cutoffMs = daysFilter === "all" ? 0 : (Date.now() - Number(daysFilter) * 86400000);

    if (status) status.innerText = "Running SQL & Firestore aggregations...";
    const ds = await collectUnifiedMasterDataset();

    const filterByDate = (iso) => {
      if (!cutoffMs || !iso) return true;
      const ms = new Date(iso).getTime();
      return isNaN(ms) ? true : ms >= cutoffMs;
    };

    const students = ds.students.filter(s => filterByDate(s.createdAt));
    const results = ds.results.filter(r => filterByDate(r.timestamp));
    const payments = ds.payments.filter(p => filterByDate(p.timestamp || p.createdAt));

    const totalSignups = students.length;
    const activeTesters = new Set(results.map(r => String(r.loginId || "").toUpperCase()).filter(Boolean)).size;
    const paidUsers = students.filter(s => s.isPaid).length;
    const totalRevenue = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    let html = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:18px;">
        <div style="background:#eef2ff; border:1px solid #c7d2fe; border-radius:10px; padding:14px;">
          <div style="font-size:11px; font-weight:700; color:#4338ca;">TOTAL SIGNUPS</div>
          <div style="font-size:22px; font-weight:800; color:#1e1b4b;">${totalSignups}</div>
        </div>
        <div style="background:#ecfdf5; border:1px solid #a7f3d0; border-radius:10px; padding:14px;">
          <div style="font-size:11px; font-weight:700; color:#047857;">ACTIVE TEST TAKERS</div>
          <div style="font-size:22px; font-weight:800; color:#064e3b;">${activeTesters}</div>
        </div>
        <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:14px;">
          <div style="font-size:11px; font-weight:700; color:#b45309;">PRO PASS USERS</div>
          <div style="font-size:22px; font-weight:800; color:#78350f;">${paidUsers}</div>
        </div>
        <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:10px; padding:14px;">
          <div style="font-size:11px; font-weight:700; color:#0369a1;">GROSS REVENUE</div>
          <div style="font-size:22px; font-weight:800; color:#0c4a6e;">₹${totalRevenue.toLocaleString("en-IN")}</div>
        </div>
      </div>
    `;

    // A. Conversion Funnel & Coupon Revenue Attribution
    if (selected.includes("funnel")) {
      const testRate = totalSignups > 0 ? ((activeTesters / totalSignups) * 100).toFixed(1) : "0.0";
      const paidRate = totalSignups > 0 ? ((paidUsers / totalSignups) * 100).toFixed(1) : "0.0";
      const cpnStats = {};
      payments.forEach(p => {
        const code = String(p.couponCode || p.coupon || "DIRECT_NO_COUPON").trim().toUpperCase() || "DIRECT_NO_COUPON";
        if (!cpnStats[code]) cpnStats[code] = { uses: 0, rev: 0 };
        cpnStats[code].uses++;
        cpnStats[code].rev += Number(p.amount || 0);
      });
      const cpnRows = Object.entries(cpnStats).sort((a, b) => b[1].rev - a[1].rev);

      html += `
        <div style="border:1px solid #e2e8f0; border-radius:10px; padding:16px; margin-bottom:16px; background:#ffffff;">
          <h4 style="margin:0 0 10px; color:#1e1b4b;">1. Conversion Funnel &amp; Coupon Revenue Attribution (SQL CASE WHEN Logic)</h4>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; margin-bottom:12px;">
            <div style="padding:10px; background:#f8fafc; border-radius:8px; border-left:4px solid #4f46e5;">Stage 1: Signups → <strong>${totalSignups} (100%)</strong></div>
            <div style="padding:10px; background:#f8fafc; border-radius:8px; border-left:4px solid #0ea5e9;">Stage 2: Attempted Test → <strong>${activeTesters} (${testRate}%)</strong></div>
            <div style="padding:10px; background:#f8fafc; border-radius:8px; border-left:4px solid #10b981;">Stage 3: Paid Pro Pass → <strong>${paidUsers} (${paidRate}%)</strong></div>
          </div>
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead><tr style="background:#f1f5f9; text-align:left;"><th style="padding:8px;">Coupon / Attribution</th><th style="padding:8px;">Conversions</th><th style="padding:8px;">Revenue Generated</th></tr></thead>
            <tbody>
              ${cpnRows.map(([code, st]) => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:8px;"><strong>${code}</strong></td><td style="padding:8px;">${st.uses}</td><td style="padding:8px; color:#059669; font-weight:700;">₹${st.rev.toLocaleString("en-IN")}</td></tr>`).join("") || `<tr><td colspan="3" style="padding:8px; color:#64748b;">No payment conversions in selected window.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }

    // B. Exam Demand & Score Heatmap
    if (selected.includes("demand")) {
      const testCatMap = {};
      ds.tests.forEach(t => { testCatMap[t.testId || t.id] = t.mainCat || "General"; });
      const demandMap = {};
      results.forEach(r => {
        const cat = testCatMap[r.testId] || "Mock / Live Exam";
        if (!demandMap[cat]) demandMap[cat] = { attempts: 0, pctSum: 0 };
        demandMap[cat].attempts++;
        demandMap[cat].pctSum += Number(r.percent || 0);
      });
      (ds.d1Bi.exam_demand_sql || []).forEach(row => {
        const cat = row.exam_category || "D1 Exam";
        if (!demandMap[cat]) demandMap[cat] = { attempts: 0, pctSum: 0 };
        demandMap[cat].attempts += Number(row.total_attempts || 0);
        demandMap[cat].pctSum += Number(row.avg_accuracy || 0) * Number(row.total_attempts || 0);
      });
      const demandRows = Object.entries(demandMap).sort((a, b) => b[1].attempts - a[1].attempts);

      html += `
        <div style="border:1px solid #e2e8f0; border-radius:10px; padding:16px; margin-bottom:16px; background:#ffffff;">
          <h4 style="margin:0 0 10px; color:#1e1b4b;">2. Exam Category Demand &amp; Accuracy Heatmap (SQL GROUP BY)</h4>
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead><tr style="background:#f1f5f9; text-align:left;"><th style="padding:8px;">Exam Category</th><th style="padding:8px;">Total Attempts</th><th style="padding:8px;">Avg Score / Accuracy %</th></tr></thead>
            <tbody>
              ${demandRows.map(([cat, st]) => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:8px;"><strong>${cat}</strong></td><td style="padding:8px;">${st.attempts}</td><td style="padding:8px;">${st.attempts ? (st.pctSum / st.attempts).toFixed(1) : "0.0"}%</td></tr>`).join("") || `<tr><td colspan="3" style="padding:8px; color:#64748b;">No test attempts recorded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }

    // C. Question Quality & Drop-off Analysis (GROUP BY + HAVING >80% Wrong or >150s)
    if (selected.includes("quality")) {
      const qStats = {};
      results.forEach(r => {
        const qs = Array.isArray(r.testQuestionsState) ? r.testQuestionsState : [];
        const ans = r.userAnswers || {};
        const tMap = r.questionTimeMap || {};
        qs.forEach((q, idx) => {
          const key = q.uniqueId || `${r.testId}_Q${idx + 1}`;
          if (!qStats[key]) qStats[key] = { testName: r.testName || r.testId, text: q.qE || q.qH || key, attempts: 0, wrong: 0, secSum: 0 };
          if (ans[idx] !== undefined) {
            qStats[key].attempts++;
            if (ans[idx] !== q.ans) qStats[key].wrong++;
            qStats[key].secSum += Number(tMap[idx] || 0);
          }
        });
      });

      const flaggedQs = Object.entries(qStats)
        .map(([qid, st]) => ({
          qid,
          testName: st.testName,
          text: st.text,
          attempts: st.attempts,
          wrongPct: st.attempts > 0 ? Math.round((st.wrong / st.attempts) * 100) : 0,
          avgSec: st.attempts > 0 ? Math.round(st.secSum / st.attempts) : 0
        }))
        .filter(x => x.attempts >= 1 && (x.wrongPct >= 80 || x.avgSec > 150))
        .sort((a, b) => b.wrongPct - a.wrongPct)
        .slice(0, 20);

      html += `
        <div style="border:1px solid #e2e8f0; border-radius:10px; padding:16px; margin-bottom:16px; background:#ffffff;">
          <h4 style="margin:0 0 10px; color:#991b1b;">3. Question Quality &amp; Drop-off Alert (SQL GROUP BY + HAVING Wrong ≥80% or Avg Time &gt;150s)</h4>
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead><tr style="background:#fef2f2; text-align:left;"><th style="padding:8px;">Q-ID / Test</th><th style="padding:8px;">Question</th><th style="padding:8px;">Wrong %</th><th style="padding:8px;">Avg Time</th></tr></thead>
            <tbody>
              ${flaggedQs.map(q => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:8px;"><strong>${q.qid}</strong><br><small>${q.testName}</small></td><td style="padding:8px;">${String(q.text).slice(0, 90)}</td><td style="padding:8px; color:#dc2626; font-weight:700;">${q.wrongPct}%</td><td style="padding:8px;">${q.avgSec}s</td></tr>`).join("") || `<tr><td colspan="4" style="padding:8px; color:#059669;">No abnormal error or &gt;150s bottleneck questions detected!</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }

    // D. User Retention & Dormant Churn Cohort (7+ days inactive after signup/1st test)
    if (selected.includes("churn")) {
      const attemptCountByUser = {};
      results.forEach(r => {
        const lid = String(r.loginId || "").toUpperCase();
        if (lid) attemptCountByUser[lid] = (attemptCountByUser[lid] || 0) + 1;
      });
      const sevenDaysAgo = Date.now() - 7 * 86400000;
      const churnUsers = ds.students.filter(s => {
        const lid = String(s.loginId || "").toUpperCase();
        const att = attemptCountByUser[lid] || 0;
        const lastMs = new Date(s.lastLoginAt || s.createdAt || 0).getTime();
        return !s.isPaid && att <= 1 && lastMs > 0 && lastMs < sevenDaysAgo;
      }).slice(0, 25);

      html += `
        <div style="border:1px solid #e2e8f0; border-radius:10px; padding:16px; background:#ffffff;">
          <h4 style="margin:0 0 10px; color:#1e1b4b;">4. User Retention &amp; Dormant Churn Cohort (Free Users Inactive 7+ Days)</h4>
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead><tr style="background:#f1f5f9; text-align:left;"><th style="padding:8px;">Student ID</th><th style="padding:8px;">Name</th><th style="padding:8px;">Email / Mobile</th><th style="padding:8px;">Tests Taken</th></tr></thead>
            <tbody>
              ${churnUsers.map(u => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:8px;"><strong>${u.loginId || u.id}</strong></td><td style="padding:8px;">${u.name || "-"}</td><td style="padding:8px;">${u.email || "-"} / ${u.mobile || "-"}</td><td style="padding:8px;">${attemptCountByUser[String(u.loginId || "").toUpperCase()] || 0}</td></tr>`).join("") || `<tr><td colspan="4" style="padding:8px; color:#64748b;">No dormant 7+ day churn users found.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }

    out.innerHTML = html;
    if (status) status.innerText = "✅ Dashboard Updated!";
  };

  window.exportMasterCsvPack = async function (packType) {
    const status = document.getElementById("biBuilderStatus");
    if (status) status.innerText = "Preparing Master Export file...";
    const ds = cachedMasterDataset || await collectUnifiedMasterDataset();

    const usersRows = ds.students.map(s => ({
      StudentID: s.loginId || s.id,
      Name: s.name || "",
      Email: s.email || "",
      Mobile: s.mobile || "",
      TargetExam: s.targetExam || "",
      CityState: s.cityState || "",
      IsPaid: s.isPaid ? "Yes" : "No",
      PlanName: s.planName || (s.isPaid ? "PRO" : "FREE"),
      ExpiryDate: s.expiryDate || s.expiry || "",
      SignupDate: s.createdAt || ""
    }));

    const attemptRows = ds.results.map(r => ({
      AttemptID: r.id,
      StudentID: r.loginId || "",
      StudentName: r.studentName || "",
      TestID: r.testId || "",
      TestName: r.testName || "",
      Correct: r.correctCount ?? 0,
      Wrong: r.wrongCount ?? 0,
      NegativeDeducted: r.negDeducted ?? 0,
      FinalScore: r.finalScore ?? 0,
      TotalMarks: r.totalMarks ?? 0,
      Percentage: r.percent ?? 0,
      SubmittedAt: r.timestamp || ""
    }));

    const paymentRows = ds.payments.map(p => ({
      InvoiceNo: p.invoiceNumber || p.invoiceNo || p.id,
      PaymentID: p.paymentId || "",
      StudentID: p.loginId || p.studentId || "",
      StudentName: p.studentName || "",
      PlanName: p.planName || p.plan || "",
      MRP: p.mrp || 0,
      Discount: p.discount || 0,
      AmountPaid: p.amount || 0,
      CouponCode: p.couponCode || p.coupon || "NONE",
      Date: p.timestamp || p.createdAt || ""
    }));

    if (packType === "users") {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(usersRows), "users_data");
      XLSX.writeFile(wb, "users_data.csv");
    } else if (packType === "attempts") {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attemptRows), "test_attempts");
      XLSX.writeFile(wb, "test_attempts.csv");
    } else if (packType === "payments") {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentRows), "payments_data");
      XLSX.writeFile(wb, "payments_data.csv");
    } else {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(usersRows), "users_data");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attemptRows), "test_attempts");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentRows), "payments_data");
      XLSX.writeFile(wb, "TaiyariGhar_Master_PowerBI_Workbook.xlsx");
    }
    if (status) status.innerText = "✅ Master Export Downloaded!";
  };

  setTimeout(() => {
    injectSectionalConfigIntoTestTab();
    injectMasterBiTab();
  }, 400);
})();


// =========================================================================
// RELIABLE CONTENT PUBLISHER (FIRESTORE + CLOUDFLARE D1 FALLBACK & ERROR GUARD)
// =========================================================================
(function initReliableAdminPublishers() {
  async function saveContentToWorkerD1(postType, postId, category, titleEn, titleHi, bodyEn, bodyHi, metaObj) {
    const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
    const key = window.TG_ADMIN_API?.getAdminKey() || localStorage.getItem("tg_admin_key_override") || "";
    const res = await fetch(base + "/api/content", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": key },
      body: JSON.stringify({
        post_id: postId,
        post_type: postType,
        category: category || "",
        title_en: titleEn || "",
        title_hi: titleHi || titleEn || "",
        body_en: bodyEn || "",
        body_hi: bodyHi || bodyEn || "",
        meta: metaObj || {}
      })
    });
    return res.json();
  }

  window.publishCaArticle = async function () {
    const title = document.getElementById("caArtTitle").value.trim();
    const titleHi = document.getElementById("caArtTitleHi").value.trim();
    const category = document.getElementById("caArtCat").value.trim() || "Daily Current Affairs";
    const date = document.getElementById("caArtDate").value.trim() || new Date().toISOString().split("T")[0];
    const pdfLink = document.getElementById("caArtPdf").value.trim();
    const content = document.getElementById("caArtBody").value.trim();
    const contentHi = document.getElementById("caArtBodyHi").value.trim();
    const msg = document.getElementById("caArtMsg");
    const btn = document.getElementById("btnSaveCaArt");

    if (!title || (!content && !contentHi)) {
      alert("Please enter headline and article content.");
      return;
    }

    const questions = [];
    document.querySelectorAll(".ca-q-editor-card").forEach(card => {
      const q = card.querySelector(".caq-en").value.trim();
      const qHi = card.querySelector(".caq-hi").value.trim();
      const ans = Number(card.querySelector(".caq-ans").value) || 0;
      const options = [
        card.querySelector(".caq-oa").value.trim(),
        card.querySelector(".caq-ob").value.trim(),
        card.querySelector(".caq-oc").value.trim(),
        card.querySelector(".caq-od").value.trim()
      ];
      const optionsHi = [
        card.querySelector(".caq-oahi").value.trim(),
        card.querySelector(".caq-obhi").value.trim(),
        card.querySelector(".caq-ochi").value.trim(),
        card.querySelector(".caq-odhi").value.trim()
      ];
      const exp = card.querySelector(".caq-exp").value.trim();
      const expHi = card.querySelector(".caq-exphi").value.trim();
      if (q || qHi) questions.push({ q, qHi, ans, options, optionsHi, exp, expHi });
    });

    if (btn) btn.disabled = true;
    msg.style.color = "#1d4ed8";
    msg.innerText = editingCaDocId ? "Updating article..." : "Publishing article...";

    const docId = editingCaDocId || ("ca_" + Date.now());
    const payload = {
      title, titleHi, category, date, pdfLink, content, contentHi, questions,
      summary: (content || contentHi).replace(/<[^>]+>/g, "").slice(0, 220),
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    try {
      let saved = false;
      try {
        await Promise.race([
          db.collection("ca_articles").doc(docId).set(payload, { merge: true }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore timeout")), 6000))
        ]);
        saved = true;
      } catch (fsErr) {
        console.warn("Firestore CA save fallback to D1:", fsErr);
      }

      // Always mirror to Cloudflare D1 /api/content so it never fails even if Firestore rules block unauthenticated writes
      const d1Res = await saveContentToWorkerD1("ca_article", docId, category, title, titleHi, content, contentHi, payload);
      if (!saved && (!d1Res || !d1Res.ok)) {
        throw new Error((d1Res && d1Res.error) || "Could not save Current Affairs article.");
      }

      msg.style.color = "#166534";
      msg.innerText = editingCaDocId ? "✅ Current Affairs Article Updated!" : "✅ Current Affairs Article Published!";
      if (typeof cancelEditCaArticle === "function") cancelEditCaArticle();
      if (typeof loadUpdatesData === "function") loadUpdatesData();
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.publishJobWithLinks = async function () {
    const category = document.getElementById("jobCat").value;
    const title = document.getElementById("jobTitle").value.trim();
    const titleHi = document.getElementById("jobTitleHi").value.trim();
    const date = document.getElementById("jobDate").value.trim() || new Date().toISOString().split("T")[0];
    const description = document.getElementById("jobDesc").value.trim();
    const descriptionHi = document.getElementById("jobDescHi").value.trim();
    const msg = document.getElementById("jobPubMsg");
    const btn = document.getElementById("btnSaveJob");

    if (!title) { alert("Please enter Post / Exam Headline."); return; }
    const links = [];
    document.querySelectorAll(".job-link-row").forEach(row => {
      const label = row.querySelector(".jl-label").value.trim();
      const url = row.querySelector(".jl-url").value.trim();
      if (label && url) links.push({ label, url });
    });

    if (btn) btn.disabled = true;
    msg.style.color = "#1d4ed8";
    msg.innerText = "Publishing...";

    const docId = editingJobDocId || ("job_" + Date.now());
    const payload = {
      category, title, titleHi, date, description, descriptionHi, links,
      link: links.length > 0 ? links[0].url : "",
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    try {
      let saved = false;
      try {
        await Promise.race([
          db.collection("job_updates").doc(docId).set(payload, { merge: true }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore timeout")), 6000))
        ]);
        saved = true;
      } catch (e) {}

      const d1Res = await saveContentToWorkerD1("job_update", docId, category, title, titleHi, description, descriptionHi, payload);
      if (!saved && (!d1Res || !d1Res.ok)) throw new Error((d1Res && d1Res.error) || "Save failed");

      msg.style.color = "#166534";
      msg.innerText = "✅ Published Successfully!";
      if (typeof cancelEditJob === "function") cancelEditJob();
      if (typeof loadUpdatesData === "function") loadUpdatesData();
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.publishStudyNote = async function () {
    const category = document.getElementById("snCat").value;
    const title = document.getElementById("snTitle").value.trim();
    const date = document.getElementById("snDate").value.trim() || new Date().toISOString().split("T")[0];
    const pdfLink = document.getElementById("snPdf").value.trim();
    const content = document.getElementById("snBody").value.trim();
    const msg = document.getElementById("snPubMsg");

    if (!title || !content) { alert("Please enter title and study notes content."); return; }
    msg.style.color = "#1d4ed8";
    msg.innerText = "Publishing...";

    const docId = "sn_" + Date.now();
    const payload = { category, title, date, pdfLink, content, createdAt: new Date().toISOString() };
    try {
      let saved = false;
      try {
        await Promise.race([
          db.collection("study_notes").doc(docId).set(payload),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore timeout")), 6000))
        ]);
        saved = true;
      } catch (e) {}

      const d1Res = await saveContentToWorkerD1("study_note", docId, category, title, title, content, content, payload);
      if (!saved && (!d1Res || !d1Res.ok)) throw new Error((d1Res && d1Res.error) || "Save failed");

      msg.style.color = "#166534";
      msg.innerText = "✅ Study Note Published!";
      document.getElementById("snTitle").value = "";
      document.getElementById("snBody").value = "";
      if (typeof loadUpdatesData === "function") loadUpdatesData();
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    }
  };
})();


// =========================================================================
// FIX V35: EXAM CATEGORIES (D1 + FIRESTORE), OVERALL QUALIFYING CUTOFF & RELIABLE SAVES
// =========================================================================
(function initV35ExamCategoriesAndCutoff() {
  const adminApi = () => window.TG_ADMIN_API;

  async function saveD1Content(postType, postId, category, titleEn, metaObj) {
    const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
    const key = adminApi()?.getAdminKey() || localStorage.getItem("tg_admin_key_override") || "";
    const res = await fetch(base + "/api/content", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": key },
      body: JSON.stringify({
        post_id: postId,
        post_type: postType,
        category: category || "",
        title_en: titleEn || "",
        title_hi: titleEn || "",
        body_en: "",
        body_hi: "",
        meta: metaObj || {}
      })
    });
    return res.json();
  }

  async function fetchD1Content(postType) {
    try {
      const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
      const res = await fetch(`${base}/api/content?type=${encodeURIComponent(postType)}`);
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.posts)) {
        return data.posts.map(p => {
          let meta = {};
          try { meta = JSON.parse(p.meta_json || "{}"); } catch {}
          return { docId: p.post_id, source: "d1", ...meta };
        });
      }
    } catch (e) {}
    return [];
  }

  window.loadCategoriesData = async function () {
    const [snap, d1Cats] = await Promise.all([
      safeGet("exam_categories"),
      fetchD1Content("exam_category")
    ]);

    const mergedMap = new Map();
    snap.docs.forEach(d => {
      const data = d.data() || {};
      const resolvedName = String(data.name || data.mainCat || "").trim();
      const resolvedSubs = Array.isArray(data.subCategories)
        ? data.subCategories
        : (data.subCat ? [String(data.subCat).trim()] : []);
      if (!resolvedName && !resolvedSubs.length) return;
      const key = (resolvedName || d.id).toLowerCase();
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          docId: d.id,
          source: "firebase",
          name: resolvedName || d.id,
          subCategories: [...resolvedSubs],
          order: Number(data.order || 99)
        });
      } else {
        const ex = mergedMap.get(key);
        resolvedSubs.forEach(s => { if (s && !ex.subCategories.includes(s)) ex.subCategories.push(s); });
      }
    });

    d1Cats.forEach(c => {
      const resolvedName = String(c.name || c.mainCat || "").trim();
      if (!resolvedName) return;
      const key = resolvedName.toLowerCase();
      const subs = Array.isArray(c.subCategories) ? c.subCategories : [];
      if (!mergedMap.has(key)) {
        mergedMap.set(key, {
          docId: c.docId,
          source: "d1",
          name: resolvedName,
          subCategories: [...subs],
          order: Number(c.order || 99)
        });
      } else {
        const ex = mergedMap.get(key);
        ex.docId = c.docId;
        ex.order = Number(c.order || ex.order || 99);
        subs.forEach(s => { if (s && !ex.subCategories.includes(s)) ex.subCategories.push(s); });
      }
    });

    cacheCategories = Array.from(mergedMap.values()).sort((a, b) => (a.order || 99) - (b.order || 99));
    renderCategoriesTable();
  };

  window.saveExamCategory = async function () {
    const mainName = document.getElementById("catMainName").value.trim();
    const subRaw = document.getElementById("catSubList").value.trim();
    const order = Number(document.getElementById("catOrder").value) || 1;
    const msg = document.getElementById("catSaveMsg");
    const btn = document.querySelector("#tab-categories button.btn-primary");

    if (!mainName) {
      alert("Please enter Main Category Name.");
      return;
    }
    const subCategories = subRaw ? subRaw.split(",").map(s => s.trim()).filter(Boolean) : [];
    const docId = "cat_" + mainName.toLowerCase().replace(/[^a-z0-9]+/g, "_");

    if (btn) btn.disabled = true;
    msg.style.color = "#1d4ed8";
    msg.innerText = "Saving category...";

    const payload = {
      name: mainName,
      mainCat: mainName,
      subCategories,
      order,
      updatedAt: new Date().toISOString()
    };

    try {
      let fsOk = false;
      try {
        await Promise.race([
          db.collection("exam_categories").doc(docId).set(payload, { merge: true }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore timeout")), 5000))
        ]);
        fsOk = true;
      } catch (e) {}

      const d1Resp = await saveD1Content("exam_category", docId, mainName, mainName, payload);
      if (!fsOk && (!d1Resp || !d1Resp.ok)) {
        throw new Error((d1Resp && d1Resp.error) || "Category save failed");
      }

      msg.style.color = "#166534";
      msg.innerText = "✅ Category Saved!";
      document.getElementById("catMainName").value = "";
      document.getElementById("catSubList").value = "";
      await loadCategoriesData();
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.renderCategoriesTable = function () {
    const q = (document.getElementById("catSearchBox")?.value || "").toLowerCase();
    const body = document.getElementById("categoriesTableBody");
    if (!body) return;
    const list = cacheCategories.filter(c =>
      !q ||
      (c.name || "").toLowerCase().includes(q) ||
      (c.subCategories || []).join(",").toLowerCase().includes(q)
    );
    body.innerHTML = list.map(c => `<tr>
      <td>${c.order || "-"}</td>
      <td><strong>${c.name}</strong></td>
      <td>${(c.subCategories || []).join(", ") || "-"}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteExamCategoryEntry('${c.docId}','${(c.name || '').replace(/'/g, "\'")}')">Delete</button></td>
    </tr>`).join("") || `<tr><td colspan="4" style="color:#64748b;">No categories found.</td></tr>`;
  };

  window.deleteExamCategoryEntry = async function (docId, catName) {
    if (!confirm(`Delete "${catName || docId}" category?`)) return;
    await db.collection("exam_categories").doc(docId).delete().catch(() => {});
    const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
    const key = adminApi()?.getAdminKey() || localStorage.getItem("tg_admin_key_override") || "";
    await fetch(base + "/api/content/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": key },
      body: JSON.stringify({ post_id: docId })
    }).catch(() => {});
    await loadCategoriesData();
  };

  // -------------------------------------------------------------------------
  // FIX 2: OVERALL QUALIFYING CUTOFF INPUT IN TAB 3 (FOR ALL MOCK / MINI / FULL TESTS)
  // -------------------------------------------------------------------------
  function injectOverallCutoffFieldInTab3() {
    const tabTests = document.getElementById("tab-tests");
    if (!tabTests || document.getElementById("tOverallCutoff")) return;
    const negInput = document.getElementById("tNeg");
    const targetRow = negInput ? negInput.closest(".form-row") : null;
    if (!targetRow) return;

    const div = document.createElement("div");
    div.innerHTML = `<label>Qualifying Cutoff Marks (Optional)</label><input type="number" step="0.5" id="tOverallCutoff" placeholder="e.g. 9.5 (Leave blank for 40%)" min="0" />`;
    targetRow.appendChild(div);
  }
  setTimeout(injectOverallCutoffFieldInTab3, 500);

  // Update createTestFromExcel to store overallCutoff in Cloudflare D1 metadata
  const prevCreateTest = window.createTestFromExcel;
  window.createTestFromExcel = async function () {
    const overallCutoffRaw = document.getElementById("tOverallCutoff")?.value.trim() || "";
    const overallCutoff = overallCutoffRaw !== "" ? Number(overallCutoffRaw) : null;

    // Temporarily wrap saveMockTest so overallCutoff is included in both title_hi JSON and body payload
    const apiObj = adminApi();
    if (apiObj && typeof apiObj.saveMockTest === "function") {
      const origSaveMockTest = apiObj.saveMockTest;
      apiObj.saveMockTest = async function (payload) {
        payload.overall_cutoff = overallCutoff;
        try {
          const parsedMeta = JSON.parse(payload.title_hi || "{}");
          parsedMeta.overallCutoff = overallCutoff;
          payload.title_hi = JSON.stringify(parsedMeta);
        } catch {}
        try {
          return await origSaveMockTest.call(this, payload);
        } finally {
          apiObj.saveMockTest = origSaveMockTest;
        }
      };
    }
    return prevCreateTest.apply(this, arguments);
  };
})();


// =========================================================================
// CUSTOM / SUGGESTED TEST TYPE CARD NAME IN TAB 3 (ANY NAME OR SUGGESTED)
// =========================================================================
(function initCustomTestTypeCardFieldV12() {
  const SUGGESTED_CARDS = [
    "Full Length Mock Test",
    "Mini Mock / Speed Booster",
    "Chapter / Topic-wise Test",
    "Previous Year Paper (PYP)",
    "Sectional / Subject Test",
    "NCERT / Foundation Quiz",
    "Memory Based Paper",
    "Current Affairs & Static GK"
  ];

  function mountTestTypeCardInput() {
    const tabTests = document.getElementById("tab-tests");
    if (!tabTests || document.getElementById("tExamTypeName")) return;
    const subCatInput = document.getElementById("tSubCat");
    const row = subCatInput ? subCatInput.closest(".form-row") : null;
    if (!row) return;

    const dlId = "tgSuggestedCardNamesList";
    if (!document.getElementById(dlId)) {
      const dl = document.createElement("datalist");
      dl.id = dlId;
      dl.innerHTML = SUGGESTED_CARDS.map(n => `<option value="${n}"></option>`).join("");
      document.body.appendChild(dl);
    }

    const col = document.createElement("div");
    col.innerHTML = `
      <label>Test Type / Card Name (Any Name or Pick)</label>
      <input type="text" id="tExamTypeName" list="${dlId}" placeholder="e.g. Full Length Mock Test or custom card" />
    `;
    row.appendChild(col);
  }

  // Ensure whatever card/type name admin enters is preserved in both Firestore and D1 test payload
  const origCreateTestFn = window.createTestFromExcel;
  if (typeof origCreateTestFn === "function") {
    window.createTestFromExcel = async function () {
      const cardVal = (document.getElementById("tExamTypeName")?.value || "").trim();
      if (cardVal && window.TG_ADMIN_API && typeof window.TG_ADMIN_API.saveMockTest === "function") {
        const prevSave = window.TG_ADMIN_API.saveMockTest;
        window.TG_ADMIN_API.saveMockTest = async function (payload) {
          payload.exam_type_name = cardVal;
          try {
            const parsed = JSON.parse(payload.title_hi || "{}");
            parsed.examTypeName = cardVal;
            payload.title_hi = JSON.stringify(parsed);
          } catch {}
          try {
            return await prevSave.call(this, payload);
          } finally {
            window.TG_ADMIN_API.saveMockTest = prevSave;
          }
        };
      }

      // Hook Firestore setDoc on `tests` so custom examName is written cleanly if test doc is created there
      const origSetDoc = window.setDoc;
      if (cardVal && typeof origSetDoc === "function") {
        window.setDoc = function (ref, data, opts) {
          if (ref && ref.path && ref.path.startsWith("tests/") && data && typeof data === "object" && !data.examName) {
            data.examName = cardVal;
          }
          return origSetDoc.apply(this, arguments);
        };
      }

      try {
        return await origCreateTestFn.apply(this, arguments);
      } finally {
        if (cardVal && origSetDoc) {
          window.setDoc = origSetDoc;
        }
      }
    };
  }

  setTimeout(mountTestTypeCardInput, 400);
})();


// =========================================================================
// FIX V38: DIRECT CA SINGLE + BULK UPLOAD WITH FIRESTORE + CLOUDFLARE D1 MIRROR
// =========================================================================
(function initDirectCaWithD1Fallback() {
  async function mirrorCaMcqsToD1(rowsList) {
    const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
    const key = window.TG_ADMIN_API?.getAdminKey() || localStorage.getItem("tg_admin_key_override") || "";
    const res = await fetch(base + "/api/content", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Key": key },
      body: JSON.stringify({
        post_id: "ca_mcq_batch_" + Date.now(),
        post_type: "current_affairs_mcq",
        category: "Daily Current Affairs",
        title_en: "Direct CA MCQs",
        title_hi: "करंट अफेयर्स प्रश्न",
        body_en: "",
        body_hi: "",
        meta: { items: rowsList, savedAt: new Date().toISOString() }
      })
    });
    return res.json();
  }

  window.saveDirectCaQuestion = async function () {
    const todayIso = new Date().toISOString().split("T")[0];
    const dateVal = document.getElementById("dcaDate")?.value || todayIso;
    const topicVal = document.getElementById("dcaTopic")?.value.trim() || "Current Affairs";
    const ansIdx = Number(document.getElementById("dcaAns")?.value || 0);
    const qEn = document.getElementById("dcaQEn")?.value.trim() || "";
    const qHi = document.getElementById("dcaQHi")?.value.trim() || "";
    const optsEn = [
      document.getElementById("dcaOaEn")?.value.trim() || "",
      document.getElementById("dcaObEn")?.value.trim() || "",
      document.getElementById("dcaOcEn")?.value.trim() || "",
      document.getElementById("dcaOdEn")?.value.trim() || ""
    ];
    const optsHi = [
      document.getElementById("dcaOaHi")?.value.trim() || "",
      document.getElementById("dcaObHi")?.value.trim() || "",
      document.getElementById("dcaOcHi")?.value.trim() || "",
      document.getElementById("dcaOdHi")?.value.trim() || ""
    ];
    const expEn = document.getElementById("dcaExpEn")?.value.trim() || "";
    const expHi = document.getElementById("dcaExpHi")?.value.trim() || "";
    const msg = document.getElementById("dcaSaveMsg");

    if (!qEn && !qHi) {
      alert("Please enter the question in English or Hindi.");
      return;
    }
    msg.style.color = "#1d4ed8";
    msg.innerText = "Saving question...";

    const itemObj = {
      type: "Daily",
      title: topicVal,
      titleHi: topicVal,
      date: dateVal,
      question: qEn || qHi,
      questionHi: qHi || qEn,
      options: optsEn.map((o, i) => o || optsHi[i] || ""),
      optionsHi: optsHi.map((o, i) => o || optsEn[i] || ""),
      correctAnswer: ansIdx,
      explanation: expEn || expHi,
      explanationHi: expHi || expEn,
      createdAt: new Date().toISOString()
    };

    try {
      let fsOk = false;
      try {
        await Promise.race([
          db.collection("current_affairs").add(itemObj),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore timeout")), 5000))
        ]);
        fsOk = true;
      } catch (e) {}

      const d1Res = await mirrorCaMcqsToD1([itemObj]);
      if (!fsOk && (!d1Res || !d1Res.ok)) {
        throw new Error((d1Res && d1Res.error) || "Missing or insufficient permissions");
      }

      msg.style.color = "#166534";
      msg.innerText = "✅ Direct CA Objective Question Published!";
      ["dcaQEn", "dcaQHi", "dcaOaEn", "dcaObEn", "dcaOcEn", "dcaOdEn", "dcaOaHi", "dcaObHi", "dcaOcHi", "dcaOdHi", "dcaExpEn", "dcaExpHi"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    }
  };

  window.bulkUploadDirectCaExcel = async function () {
    const todayIso = new Date().toISOString().split("T")[0];
    const fileInput = document.getElementById("dcaExcelFile");
    const defDate = document.getElementById("dcaBulkDate")?.value || todayIso;
    const msg = document.getElementById("dcaBulkMsg");
    if (!fileInput || !fileInput.files.length) {
      alert("Please select an Excel or CSV file.");
      return;
    }
    msg.style.color = "#1d4ed8";
    msg.innerText = "Uploading CA MCQs...";
    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      if (!rows.length) { msg.innerText = "File is empty."; return; }

      const items = [];
      rows.forEach(r => {
        const qEn = String(r.Question || r["Question En"] || r.question_en || "").trim();
        const qHi = String(r.QuestionHi || r["Question Hi"] || r.question_hi || "").trim();
        if (!qEn && !qHi) return;
        const ansChar = String(r.CorrectOption || r.Answer || r.correct_option || "A").trim().toUpperCase();
        const ansIdx = { A: 0, B: 1, C: 2, D: 3 }[ansChar] ?? 0;
        const dStr = String(r.Date || r.date || defDate).trim();
        const topic = String(r.Topic || r.Category || r.topic || "Current Affairs").trim();
        items.push({
          type: "Daily",
          title: topic,
          titleHi: topic,
          date: dStr,
          question: qEn || qHi,
          questionHi: qHi || qEn,
          options: [
            String(r.OptionA || r.OptionAHi || "").trim(),
            String(r.OptionB || r.OptionBHi || "").trim(),
            String(r.OptionC || r.OptionCHi || "").trim(),
            String(r.OptionD || r.OptionDHi || "").trim()
          ],
          optionsHi: [
            String(r.OptionAHi || r.OptionA || "").trim(),
            String(r.OptionBHi || r.OptionB || "").trim(),
            String(r.OptionCHi || r.OptionC || "").trim(),
            String(r.OptionDHi || r.OptionD || "").trim()
          ],
          correctAnswer: ansIdx,
          explanation: String(r.Explanation || r.ExplanationHi || "").trim(),
          explanationHi: String(r.ExplanationHi || r.Explanation || "").trim(),
          createdAt: new Date().toISOString()
        });
      });

      if (!items.length) {
        msg.style.color = "#dc2626";
        msg.innerText = "No valid rows found in CSV/Excel.";
        return;
      }

      let fsCount = 0;
      try {
        const batch = db.batch();
        items.forEach(item => {
          const ref = db.collection("current_affairs").doc();
          batch.set(ref, item);
        });
        await Promise.race([
          batch.commit(),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore timeout")), 6000))
        ]);
        fsCount = items.length;
      } catch (fsErr) {
        console.warn("Firestore batch blocked/timed out, using D1 fallback:", fsErr);
      }

      const d1Res = await mirrorCaMcqsToD1(items);
      if (fsCount === 0 && (!d1Res || !d1Res.ok)) {
        throw new Error((d1Res && d1Res.error) || "Missing or insufficient permissions");
      }

      msg.style.color = "#166534";
      msg.innerText = `✅ Uploaded ${items.length} Bilingual Current Affairs MCQs!`;
      fileInput.value = "";
    } catch (err) {
      msg.style.color = "#dc2626";
      msg.innerText = "Error: " + (err.message || err);
    }
  };
})();


// =========================================================================
// FIX V39: CASE-INSENSITIVE CSV/EXCEL PARSER + AUTO ADMIN-KEY RETRY ON D1
// =========================================================================
(function initRobustDirectCaUploadV39() {
  function pickCol(row, keys) {
    if (!row || typeof row !== "object") return "";
    const lowerMap = {};
    Object.keys(row).forEach(k => {
      lowerMap[String(k).trim().toLowerCase().replace(/[^a-z0-9]/g, "")] = row[k];
    });
    for (const candidate of keys) {
      const norm = String(candidate).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      if (lowerMap[norm] !== undefined && lowerMap[norm] !== null && String(lowerMap[norm]).trim() !== "") {
        return String(lowerMap[norm]).trim();
      }
    }
    return "";
  }

  async function sendCaItemsToD1(itemsList, allowPromptKey = true) {
    const base = (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
    let key = window.TG_ADMIN_API?.getAdminKey() || localStorage.getItem("tg_admin_key_override") || "";

    const postOnce = async (apiKeyVal) => {
      const res = await fetch(base + "/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Admin-Key": apiKeyVal },
        body: JSON.stringify({
          post_id: "ca_mcq_batch_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          post_type: "current_affairs_mcq",
          category: "Daily Current Affairs",
          title_en: "Direct CA MCQs",
          title_hi: "करंट अफेयर्स प्रश्न",
          body_en: "",
          body_hi: "",
          meta: { items: itemsList, savedAt: new Date().toISOString() }
        })
      });
      return res.json();
    };

    let data = await postOnce(key);
    if ((!data || !data.ok) && allowPromptKey && String(data?.error || "").toLowerCase().includes("unauth")) {
      const entered = prompt("Firestore permission blocked; Cloudflare D1 ADMIN_API_KEY daalein:");
      if (entered && entered.trim()) {
        key = entered.trim();
        localStorage.setItem("tg_admin_key_override", key);
        if (window.TG_ADMIN_API?.setAdminKey) window.TG_ADMIN_API.setAdminKey(key);
        data = await postOnce(key);
      }
    }
    return data;
  }

  window.bulkUploadDirectCaExcel = async function () {
    const todayIso = new Date().toISOString().split("T")[0];
    const fileInput = document.getElementById("dcaExcelFile");
    const defDate = document.getElementById("dcaBulkDate")?.value || todayIso;
    const msg = document.getElementById("dcaBulkMsg");
    const btn = document.getElementById("btnBulkDirectCaQ");

    if (!fileInput || !fileInput.files.length) {
      alert("Please select an Excel or CSV file.");
      return;
    }

    if (btn) btn.disabled = true;
    if (msg) { msg.style.color = "#1d4ed8"; msg.innerText = "Uploading CA MCQs..."; }

    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      if (!rows.length) {
        if (msg) { msg.style.color = "#dc2626"; msg.innerText = "File is empty."; }
        return;
      }

      const items = [];
      rows.forEach(r => {
        const qEn = pickCol(r, ["Question", "QuestionEn", "Question_En", "q", "question_en"]);
        const qHi = pickCol(r, ["QuestionHi", "Question_Hi", "qHi", "question_hi"]);
        if (!qEn && !qHi) return;

        const ansChar = pickCol(r, ["CorrectOption", "Answer", "Ans", "correct_option"]).toUpperCase();
        const ansIdx = ({ A: 0, B: 1, C: 2, D: 3, "1": 0, "2": 1, "3": 2, "4": 3 }[ansChar]) ?? 0;
        const dStr = pickCol(r, ["Date", "date"]) || defDate;
        const topic = pickCol(r, ["Topic", "Category", "Title", "topic"]) || "Current Affairs";

        const oaEn = pickCol(r, ["OptionA", "Option_A", "OptA"]);
        const obEn = pickCol(r, ["OptionB", "Option_B", "OptB"]);
        const ocEn = pickCol(r, ["OptionC", "Option_C", "OptC"]);
        const odEn = pickCol(r, ["OptionD", "Option_D", "OptD"]);

        const oaHi = pickCol(r, ["OptionAHi", "Option_A_Hi", "OptAHi"]) || oaEn;
        const obHi = pickCol(r, ["OptionBHi", "Option_B_Hi", "OptBHi"]) || obEn;
        const ocHi = pickCol(r, ["OptionCHi", "Option_C_Hi", "OptCHi"]) || ocEn;
        const odHi = pickCol(r, ["OptionDHi", "Option_D_Hi", "OptDHi"]) || odEn;

        const expEn = pickCol(r, ["Explanation", "ExplanationEn", "Explanation_En", "exp"]);
        const expHi = pickCol(r, ["ExplanationHi", "Explanation_Hi", "expHi"]) || expEn;

        items.push({
          type: "Daily",
          title: topic,
          titleHi: topic,
          date: dStr,
          question: qEn || qHi,
          questionHi: qHi || qEn,
          options: [oaEn || oaHi, obEn || obHi, ocEn || ocHi, odEn || odHi],
          optionsHi: [oaHi, obHi, ocHi, odHi],
          correctAnswer: ansIdx,
          explanation: expEn || expHi,
          explanationHi: expHi,
          createdAt: new Date().toISOString()
        });
      });

      if (!items.length) {
        if (msg) { msg.style.color = "#dc2626"; msg.innerText = "No valid Question rows found in file."; }
        return;
      }

      let fsSaved = false;
      try {
        const batch = db.batch();
        items.forEach(item => {
          batch.set(db.collection("current_affairs").doc(), item);
        });
        await Promise.race([
          batch.commit(),
          new Promise((_, rej) => setTimeout(() => rej(new Error("Firestore permission/timeout")), 6000))
        ]);
        fsSaved = true;
      } catch (fsErr) {
        console.warn("Firestore CA bulk write fallback:", fsErr);
      }

      const d1Res = await sendCaItemsToD1(items, true);
      if (!fsSaved && (!d1Res || !d1Res.ok)) {
        throw new Error((d1Res && d1Res.error) || "Missing or insufficient permissions");
      }

      if (msg) {
        msg.style.color = "#166534";
        msg.innerText = `✅ Uploaded ${items.length} Bilingual Current Affairs MCQs!`;
      }
      fileInput.value = "";
    } catch (err) {
      if (msg) {
        msg.style.color = "#dc2626";
        msg.innerText = "Error: " + (err.message || err);
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  };
})();


// =========================================================================
// FIX V40: OPTIONAL YEAR / FOLDER TAG FOR ALL EXAMS (RAILWAY, SSC, BANK, ETC.)
// =========================================================================
(function initOptionalPaperYearTagAllExams() {
  function mountPaperYearInputInTab3() {
    const tabTests = document.getElementById("tab-tests");
    if (!tabTests || document.getElementById("tPaperYear")) return;
    const typeCardEl = document.getElementById("tExamTypeName") || document.getElementById("tSubCat");
    const row = typeCardEl ? typeCardEl.closest(".form-row") : null;
    if (!row) return;

    const col = document.createElement("div");
    col.innerHTML = `
      <label>Year / Folder Tag (Optional — Any Exam)</label>
      <input type="text" id="tPaperYear" placeholder="e.g. 2025, 2024, 2023 (or blank)" />
    `;
    row.appendChild(col);
  }

  const origCreateTestV40 = window.createTestFromExcel;
  if (typeof origCreateTestV40 === "function") {
    window.createTestFromExcel = async function () {
      const yearTag = (document.getElementById("tPaperYear")?.value || "").trim();
      const adminApi = window.TG_ADMIN_API;

      if (yearTag && adminApi && typeof adminApi.saveMockTest === "function") {
        const prevSave = adminApi.saveMockTest;
        adminApi.saveMockTest = async function (payload) {
          payload.paper_year = yearTag;
          try {
            const parsed = JSON.parse(payload.title_hi || "{}");
            parsed.paperYear = yearTag;
            payload.title_hi = JSON.stringify(parsed);
          } catch {}
          try {
            return await prevSave.call(this, payload);
          } finally {
            adminApi.saveMockTest = prevSave;
          }
        };
      }

      const origSetDocV40 = window.setDoc;
      if (yearTag && typeof origSetDocV40 === "function") {
        window.setDoc = function (ref, data, opts) {
          if (ref && ref.path && ref.path.startsWith("tests/") && data && typeof data === "object" && !data.paperYear) {
            data.paperYear = yearTag;
          }
          return origSetDocV40.apply(this, arguments);
        };
      }

      try {
        return await origCreateTestV40.apply(this, arguments);
      } finally {
        if (yearTag && origSetDocV40) {
          window.setDoc = origSetDocV40;
        }
      }
    };
  }

  setTimeout(mountPaperYearInputInTab3, 450);
})();


// =========================================================================
// FIX V41: UNIFIED DIRECT METADATA BUILDER FOR MOCK / LIVE / PYP TESTS
// =========================================================================
(function initUnifiedTestPublisherV41() {
  const adminApi = () => window.TG_ADMIN_API;

  window.createTestFromExcel = async function () {
    const title = (document.getElementById("tTitle")?.value || "").trim();
    const cat = (document.getElementById("tCat")?.value || "").trim();
    const subCat = (document.getElementById("tSubCat")?.value || "").trim() || cat;
    const isLive = document.getElementById("tType")?.value === "live";
    const isFree = document.getElementById("tFree")?.value === "true";
    let duration = Number(document.getElementById("tDuration")?.value) || 60;
    const posMark = Number(document.getElementById("tPos")?.value) || 1;
    const negMark = Number(document.getElementById("tNeg")?.value) || 0;
    const liveEndTime = document.getElementById("tLiveEnd")?.value || "";
    const overallCutoffRaw = (document.getElementById("tOverallCutoff")?.value || "").trim();
    const overallCutoff = overallCutoffRaw !== "" ? Number(overallCutoffRaw) : null;
    const examTypeName = (document.getElementById("tExamTypeName")?.value || "").trim();
    const paperYear = (document.getElementById("tPaperYear")?.value || "").trim();
    const fileInput = document.getElementById("tFile");
    const msg = document.getElementById("tUploadMsg");

    const sectionalMode = Boolean(document.getElementById("tSectionalModeChk")?.checked);
    const sectionalConfig = [];
    if (sectionalMode) {
      document.querySelectorAll(".tg-sec-cfg-row").forEach((r) => {
        const sName = r.querySelector(".sec-name")?.value.trim();
        const sMins = Number(r.querySelector(".sec-mins")?.value) || 15;
        const sCut = Number(r.querySelector(".sec-cutoff")?.value) || 0;
        if (sName) sectionalConfig.push({ name: sName, minutes: sMins, cutoff: sCut });
      });
      if (!sectionalConfig.length) {
        alert("Sectional Mode ON hai — kam se kam 1 section ka naam aur time daalein.");
        return;
      }
      duration = sectionalConfig.reduce((acc, s) => acc + s.minutes, 0);
      if (document.getElementById("tDuration")) document.getElementById("tDuration").value = duration;
    }

    if (!title || !cat || !fileInput || !fileInput.files.length) {
      alert("Title, Category, and Excel file are required.");
      return;
    }
    if (!adminApi()) {
      alert("TG_ADMIN_API not loaded.");
      return;
    }

    if (msg) {
      msg.style.color = "#1d4ed8";
      msg.innerText = "Uploading Mock/Live Test to Cloudflare D1...";
    }

    try {
      const data = await fileInput.files[0].arrayBuffer();
      const wb = XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
      const questions = rows.map((r, i) => ({
        qId: "Q" + (i + 1),
        section: String(r.Section || r.Subject || (sectionalConfig[0]?.name || "General")).trim(),
        subject: String(r.Section || r.Subject || (sectionalConfig[0]?.name || "General")).trim(),
        difficulty: String(r.Difficulty || r.Level || "Medium").trim(),
        question: r.Question || r.QuestionHi || "",
        questionHi: r.QuestionHi || r.Question || "",
        options: [r.OptionA || "", r.OptionB || "", r.OptionC || "", r.OptionD || ""],
        optionsHi: [r.OptionAHi || r.OptionA || "", r.OptionBHi || r.OptionB || "", r.OptionCHi || r.OptionC || "", r.OptionDHi || r.OptionD || ""],
        correctAnswer: ({ A: 0, B: 1, C: 2, D: 3 }[String(r.CorrectOption || "A").trim().toUpperCase()]) ?? 0,
        explanation: r.Explanation || "",
        explanationHi: r.ExplanationHi || r.Explanation || ""
      }));

      const testId = "test_" + Date.now();
      const totalMarks = Number((questions.length * posMark).toFixed(2));
      const metaHeader = JSON.stringify({
        subCat,
        examTypeName,
        examName: examTypeName,
        paperYear,
        isLive,
        liveEndTime,
        posMark,
        overallCutoff,
        sectionalMode,
        sectionalConfig,
        qCount: questions.length
      });

      const resp = await adminApi().saveMockTest({
        test_id: testId,
        category: cat,
        title_en: title,
        title_hi: metaHeader,
        duration_mins: duration,
        total_marks: totalMarks,
        negative_marking: negMark,
        is_paid: isFree ? 0 : 1,
        sub_cat: subCat,
        exam_type_name: examTypeName,
        paper_year: paperYear,
        overall_cutoff: overallCutoff,
        is_live: isLive,
        live_end_time: liveEndTime,
        pos_mark: posMark,
        sectional_mode: sectionalMode,
        sectional_config: sectionalConfig,
        questions
      });

      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || "Cloudflare D1 save failed");
      }

      if (msg) {
        msg.style.color = "#166534";
        msg.innerText = `✅ Cloudflare D1 में Test Published (${questions.length} Qs${examTypeName ? " • " + examTypeName : ""}${paperYear ? " • " + paperYear : ""})!`;
      }
      fileInput.value = "";
      await loadTestsData();
    } catch (err) {
      if (msg) {
        msg.style.color = "#dc2626";
        msg.innerText = "Error: " + (err.message || err);
      }
    }
  };
})();


// =========================================================================
// FIX V42: UNREGISTER STALE SERVICE WORKER CACHE SO GITHUB UPDATES LOAD INSTANTLY
// =========================================================================
(function clearStaleServiceWorkerCaches() {
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then(regs => {
        regs.forEach(r => r.unregister().catch(() => {}));
      }).catch(() => {});
    }
    if ("caches" in window) {
      caches.keys().then(keys => {
        keys.forEach(k => caches.delete(k).catch(() => {}));
      }).catch(() => {});
    }
  } catch (e) {}
})();



// =========================================================================
// PHASE 1 (V50): MASTER STRUCTURE SETTINGS + ZERO-TYPO UPLOADER DROPDOWNS
// Strictly Additive — Does NOT disturb any existing tab or upload function
// =========================================================================
(function initMasterStructurePhase1V50() {
  const DEFAULT_MASTER_V50 = {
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

  let masterState = JSON.parse(JSON.stringify(DEFAULT_MASTER_V50));
  let masterLoadedOnce = false;

  function getApiBase() {
    return (window.TAIYARIGHAR_CONFIG?.API_BASE_URL || "https://taiyarighar-api.taiyarighar.workers.dev").replace(/\/+$/, "");
  }

  function getAdminKey() {
    return localStorage.getItem("tg_admin_api_key") || window.TG_ADMIN_KEY || "";
  }

  function escHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  async function fetchMasterStructureFromD1() {
    try {
      const res = await fetch(getApiBase() + "/api/settings/master-structure?_t=" + Date.now()).then(r => r.json());
      if (res && res.ok && res.structure && Array.isArray(res.structure.testTypes)) {
        masterState = res.structure;
        if (!Array.isArray(masterState.exams)) masterState.exams = [];
      }
    } catch (e) {
      console.warn("Master structure load fallback:", e);
    }
    masterLoadedOnce = true;
    renderMasterTestTypesTable();
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  }

  function renderMasterTestTypesTable() {
    const tb = document.getElementById("msTestTypesTbody");
    if (!tb) return;
    tb.innerHTML = masterState.testTypes.map((tt, idx) => `
      <tr>
        <td><input type="text" value="${escHtml(tt.icon || "📝")}" style="width:54px; text-align:center;" onchange="window._msUpdateTT(${idx}, 'icon', this.value)" /></td>
        <td><input type="text" value="${escHtml(tt.name)}" style="width:100%;" onchange="window._msUpdateTT(${idx}, 'name', this.value)" /></td>
        <td>
          <select style="width:100%;" onchange="window._msUpdateTT(${idx}, 'folderStyle', this.value)">
            <option value="direct" ${tt.folderStyle === "direct" ? "selected" : ""}>Direct Test List</option>
            <option value="year" ${tt.folderStyle === "year" ? "selected" : ""}>Year-Wise Folders (2025, 2024...)</option>
            <option value="subject" ${tt.folderStyle === "subject" ? "selected" : ""}>Subject-Wise Folders</option>
            <option value="subject_chapter" ${tt.folderStyle === "subject_chapter" ? "selected" : ""}>Subject → Chapter-Wise Folders</option>
            <option value="month_topic" ${tt.folderStyle === "month_topic" ? "selected" : ""}>Month / Topic-Wise Folders</option>
          </select>
        </td>
        <td style="text-align:center;">
          <input type="checkbox" ${tt.enabled !== false ? "checked" : ""} onchange="window._msUpdateTT(${idx}, 'enabled', this.checked)" />
        </td>
        <td>
          <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="window._msDeleteTT(${idx})">Delete</button>
        </td>
      </tr>
    `).join("");
  }

  window._msUpdateTT = function (idx, field, val) {
    if (!masterState.testTypes[idx]) return;
    masterState.testTypes[idx][field] = val;
    refreshUploaderQuickPickDropdowns();
  };

  window._msDeleteTT = function (idx) {
    if (!confirm("Is Test Type ko remove karna hai?")) return;
    masterState.testTypes.splice(idx, 1);
    renderMasterTestTypesTable();
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  };

  window.addMasterTestTypeRow = function () {
    const newId = "custom_" + Date.now().toString(36);
    masterState.testTypes.push({
      id: newId,
      name: "New Test Type",
      icon: "🎯",
      folderStyle: "direct",
      enabled: true
    });
    renderMasterTestTypesTable();
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  };

  function renderMasterExamsAccordion() {
    const wrap = document.getElementById("msExamsAccordion");
    if (!wrap) return;
    if (!masterState.exams.length) {
      wrap.innerHTML = `<div style="padding:14px; color:#64748b; background:#f8fafc; border-radius:8px;">Abhi koi Exam structure add nahi hai. Upar se Main Category aur Sub-Exam add karein.</div>`;
      return;
    }

    wrap.innerHTML = masterState.exams.map((ex, exIdx) => {
      const enabledSet = new Set(Array.isArray(ex.enabledTestTypes) ? ex.enabledTestTypes : []);
      const subjects = Array.isArray(ex.subjects) ? ex.subjects : [];
      return `
        <div style="border:1px solid #cbd5e1; border-radius:10px; padding:14px; margin-bottom:12px; background:#f8fafc;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
            <div>
              <strong style="font-size:15px; color:#1e1b4b;">${escHtml(ex.mainCat)} → ${escHtml(ex.subCat)}</strong>
            </div>
            <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="window._msDeleteExam(${exIdx})">Remove Exam</button>
          </div>

          <div style="margin-bottom:10px;">
            <div style="font-size:12px; font-weight:700; color:#334155; margin-bottom:6px;">Enabled Test Type Cards for ${escHtml(ex.subCat)}:</div>
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              ${masterState.testTypes.filter(t => t.enabled !== false).map(tt => `
                <label style="display:inline-flex; align-items:center; gap:5px; background:#ffffff; border:1px solid #cbd5e1; padding:4px 9px; border-radius:6px; font-size:12px; cursor:pointer;">
                  <input type="checkbox" ${enabledSet.has(tt.id) ? "checked" : ""} onchange="window._msToggleExamTT(${exIdx}, '${escHtml(tt.id)}', this.checked)" />
                  <span>${escHtml(tt.icon)} ${escHtml(tt.name)}</span>
                </label>
              `).join("")}
            </div>
          </div>

          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-size:12px; font-weight:700; color:#334155;">Subjects &amp; Chapters (Comma-separated Chapters):</span>
              <button type="button" class="btn btn-outline btn-sm" onclick="window._msAddSubject(${exIdx})">+ Add Subject</button>
            </div>
            ${subjects.map((sub, subIdx) => `
              <div style="display:grid; grid-template-columns:200px 1fr 74px; gap:8px; margin-bottom:6px; align-items:center;">
                <input type="text" value="${escHtml(sub.name)}" placeholder="Subject Name" onchange="window._msUpdateSubject(${exIdx}, ${subIdx}, 'name', this.value)" />
                <input type="text" value="${escHtml((sub.chapters || []).join(', '))}" placeholder="Chapters (comma separated, e.g., Analogy, Series, Syllogism)" onchange="window._msUpdateSubject(${exIdx}, ${subIdx}, 'chapters', this.value)" />
                <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="window._msDeleteSubject(${exIdx}, ${subIdx})">Del</button>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }).join("");
  }

  window.addMasterExamEntry = function () {
    const m = (document.getElementById("msNewMainCat")?.value || "").trim();
    const s = (document.getElementById("msNewSubCat")?.value || "").trim();
    if (!m || !s) return alert("Main Category aur Sub-Exam dono likhein.");
    const exists = masterState.exams.some(e => e.mainCat.toLowerCase() === m.toLowerCase() && e.subCat.toLowerCase() === s.toLowerCase());
    if (exists) return alert("Yeh Exam pehle se list mein hai.");
    masterState.exams.push({
      mainCat: m,
      subCat: s,
      enabledTestTypes: masterState.testTypes.filter(t => t.enabled !== false).slice(0, 5).map(t => t.id),
      subjects: [
        { name: "Reasoning", chapters: [] },
        { name: "Mathematics", chapters: [] },
        { name: "General Science", chapters: [] },
        { name: "GK & Current Affairs", chapters: [] }
      ]
    });
    document.getElementById("msNewMainCat").value = "";
    document.getElementById("msNewSubCat").value = "";
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  };

  window._msDeleteExam = function (exIdx) {
    if (!confirm("Is exam ka master structure remove karna hai?")) return;
    masterState.exams.splice(exIdx, 1);
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  };

  window._msToggleExamTT = function (exIdx, ttId, checked) {
    const ex = masterState.exams[exIdx];
    if (!ex) return;
    const set = new Set(Array.isArray(ex.enabledTestTypes) ? ex.enabledTestTypes : []);
    if (checked) set.add(ttId); else set.delete(ttId);
    ex.enabledTestTypes = Array.from(set);
  };

  window._msAddSubject = function (exIdx) {
    const ex = masterState.exams[exIdx];
    if (!ex) return;
    if (!Array.isArray(ex.subjects)) ex.subjects = [];
    ex.subjects.push({ name: "New Subject", chapters: [] });
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  };

  window._msUpdateSubject = function (exIdx, subIdx, field, val) {
    const sub = masterState.exams[exIdx]?.subjects?.[subIdx];
    if (!sub) return;
    if (field === "name") sub.name = String(val || "").trim();
    if (field === "chapters") sub.chapters = String(val || "").split(",").map(x => x.trim()).filter(Boolean);
    refreshUploaderQuickPickDropdowns();
  };

  window._msDeleteSubject = function (exIdx, subIdx) {
    masterState.exams[exIdx]?.subjects?.splice(subIdx, 1);
    renderMasterExamsAccordion();
    refreshUploaderQuickPickDropdowns();
  };

  window.saveMasterStructureToD1 = async function () {
    const stEl = document.getElementById("msSaveStatus");
    if (stEl) { stEl.style.color = "#1d4ed8"; stEl.innerText = "Saving to Cloudflare D1..."; }
    try {
      const res = await fetch(getApiBase() + "/api/settings/master-structure", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Key": getAdminKey()
        },
        body: JSON.stringify(masterState)
      }).then(r => r.json());
      if (!res || !res.ok) throw new Error((res && res.error) || "Save failed");
      if (stEl) { stEl.style.color = "#15803d"; stEl.innerText = "✅ Saved to D1!"; }
      refreshUploaderQuickPickDropdowns();
    } catch (e) {
      if (stEl) { stEl.style.color = "#dc2626"; stEl.innerText = "Error: " + e.message; }
    }
  };

  // Inject Non-Destructive Quick-Pick Dropdown Bar inside Tab 3 (Mock & Live Test Uploader)
  function injectUploaderQuickPickBar() {
    const tTitleEl = document.getElementById("tTitle");
    if (!tTitleEl || document.getElementById("tgMasterQuickPickBar")) return;
    const panelCard = tTitleEl.closest(".panel-card");
    if (!panelCard) return;

    const bar = document.createElement("div");
    bar.id = "tgMasterQuickPickBar";
    bar.style = "background:#eef2ff; border:1px solid #c7d2fe; border-radius:10px; padding:12px 14px; margin-bottom:14px;";
    bar.innerHTML = `
      <div style="font-size:12px; font-weight:700; color:#3730a3; margin-bottom:8px;">⚡ Quick Pick from Master Settings (Zero Spelling Mistake — Auto-fills Category, Sub-Exam, Card, Subject &amp; Chapter)</div>
      <div class="form-row" style="margin-bottom:0;">
        <div>
          <label>1. Exam (Category → Sub-Exam)</label>
          <select id="qpExamSelect" onchange="window._qpOnExamChange()"></select>
        </div>
        <div>
          <label>2. Test Type / Card</label>
          <select id="qpTestTypeSelect" onchange="window._qpOnTestTypeChange()"></select>
        </div>
        <div>
          <label>3. Subject (For Sectional / Chapter Test)</label>
          <select id="qpSubjectSelect" onchange="window._qpOnSubjectChange()"></select>
        </div>
        <div>
          <label>4. Chapter (For Chapter-Wise Test)</label>
          <select id="qpChapterSelect"></select>
        </div>
      </div>
    `;
    const firstFormRow = panelCard.querySelector(".form-row");
    if (firstFormRow) panelCard.insertBefore(bar, firstFormRow);
    refreshUploaderQuickPickDropdowns();
  }

  function refreshUploaderQuickPickDropdowns() {
    const exSel = document.getElementById("qpExamSelect");
    const ttSel = document.getElementById("qpTestTypeSelect");
    if (!exSel || !ttSel) return;

    exSel.innerHTML = `<option value="">-- Select Exam from Master --</option>` +
      masterState.exams.map((e, i) => `<option value="${i}">${escHtml(e.mainCat)} → ${escHtml(e.subCat)}</option>`).join("");

    ttSel.innerHTML = `<option value="">-- Select Test Type --</option>` +
      masterState.testTypes.filter(t => t.enabled !== false).map(t => `<option value="${escHtml(t.name)}">${escHtml(t.icon)} ${escHtml(t.name)}</option>`).join("");

    window._qpOnExamChange();
  }

  window._qpOnExamChange = function () {
    const exIdx = document.getElementById("qpExamSelect")?.value;
    const subSel = document.getElementById("qpSubjectSelect");
    const chSel = document.getElementById("qpChapterSelect");
    if (!subSel || !chSel) return;

    if (exIdx === "" || !masterState.exams[exIdx]) {
      subSel.innerHTML = `<option value="">-- Optional Subject --</option>`;
      chSel.innerHTML = `<option value="">-- Optional Chapter --</option>`;
      return;
    }
    const ex = masterState.exams[exIdx];
    const catInp = document.getElementById("tCat");
    const subInp = document.getElementById("tSubCat");
    if (catInp) catInp.value = ex.mainCat;
    if (subInp) subInp.value = ex.subCat;

    subSel.innerHTML = `<option value="">-- Select Subject (Optional) --</option>` +
      (ex.subjects || []).map((s, i) => `<option value="${escHtml(s.name)}" data-idx="${i}">${escHtml(s.name)}</option>`).join("");
    chSel.innerHTML = `<option value="">-- Select Chapter (Optional) --</option>`;
  };

  window._qpOnTestTypeChange = function () {
    const val = document.getElementById("qpTestTypeSelect")?.value || "";
    const cardInp = document.getElementById("tExamTypeCard") || document.querySelector('input[placeholder*="Full Length"]');
    if (cardInp && val) cardInp.value = val;
  };

  window._qpOnSubjectChange = function () {
    const exIdx = document.getElementById("qpExamSelect")?.value;
    const subName = document.getElementById("qpSubjectSelect")?.value || "";
    const chSel = document.getElementById("qpChapterSelect");
    if (!chSel) return;
    const ex = masterState.exams[exIdx];
    const subObj = (ex?.subjects || []).find(s => s.name === subName);
    chSel.innerHTML = `<option value="">-- Select Chapter (Optional) --</option>` +
      ((subObj && subObj.chapters) || []).map(ch => `<option value="${escHtml(ch)}">${escHtml(ch)}</option>`).join("");
  };

  // Hook TG_ADMIN_API.saveMockTest so selected Subject & Chapter are saved in D1 metadata automatically
  function hookSaveMockTestForSubjectChapter() {
    if (!window.TG_ADMIN_API || typeof window.TG_ADMIN_API.saveMockTest !== "function" || window.TG_ADMIN_API._v50Hooked) return;
    const origSave = window.TG_ADMIN_API.saveMockTest;
    window.TG_ADMIN_API.saveMockTest = async function (payload) {
      const subName = (document.getElementById("qpSubjectSelect")?.value || "").trim();
      const chName = (document.getElementById("qpChapterSelect")?.value || "").trim();
      if (subName || chName) {
        payload.subject_name = subName;
        payload.chapter_name = chName;
        try {
          const parsed = JSON.parse(payload.title_hi || "{}");
          if (subName) parsed.subjectName = subName;
          if (chName) parsed.chapterName = chName;
          payload.title_hi = JSON.stringify(parsed);
        } catch {}
      }
      return origSave.call(this, payload);
    };
    window.TG_ADMIN_API._v50Hooked = true;
  }

  // Hook switchAdminTab safely so tab 'master' works seamlessly alongside tabs 1-12
  const origSwitch = window.switchAdminTab;
  if (typeof origSwitch === "function") {
    window.switchAdminTab = function (tabKey) {
      if (tabKey === "master") {
        document.querySelectorAll(".nav-item").forEach(el => el.classList.remove("active"));
        document.getElementById("nav-master")?.classList.add("active");
        const topTitle = document.getElementById("topbarTitle");
        if (topTitle) topTitle.innerText = "13. Master Structure & Dynamic Test Types";
        document.querySelectorAll(".tab-section").forEach(el => el.classList.add("hidden"));
        document.getElementById("tab-master")?.classList.remove("hidden");
        if (!masterLoadedOnce) fetchMasterStructureFromD1();
        return;
      }
      const res = origSwitch.apply(this, arguments);
      document.getElementById("tab-master")?.classList.add("hidden");
      if (tabKey === "tests") {
        injectUploaderQuickPickBar();
        if (!masterLoadedOnce) fetchMasterStructureFromD1();
        hookSaveMockTestForSubjectChapter();
      }
      return res;
    };
  }

  setTimeout(() => {
    injectUploaderQuickPickBar();
    hookSaveMockTestForSubjectChapter();
    fetchMasterStructureFromD1();
  }, 1200);
})();
