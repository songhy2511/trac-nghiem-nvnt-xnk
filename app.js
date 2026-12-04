// ==========================================================================
// APP.JS - LOGIC ỨNG DỤNG TRẮC NGHIỆM NGHIỆP VỤ NGOẠI THƯƠNG & XNK
// Hỗ trợ:
//  1. Lưu tiến độ cục bộ (localStorage) phân tách theo từng tài khoản (uid)
//  2. Đăng nhập Google & đồng bộ Database Cloud Firestore độc lập từng user
// ==========================================================================

const STORAGE_KEY = "nvnt_xnk_progress_v1";
const FIRESTORE_COLLECTION = "nvnt_xnk_users";
const LETTERS = ["A", "B", "C", "D"];

const QUIZ_DATA = window.QUIZ_DATA;
if (!QUIZ_DATA || !QUIZ_DATA.sets) {
  alert("Lỗi: Không nạp được dữ liệu câu hỏi từ tệp data.js!");
}

// ==========================================================================
// QUẢN LÝ LƯU TRỮ & ĐỒNG BỘ DATABASE (LOCALSTORAGE + FIREBASE FIRESTORE)
// ==========================================================================
let progressMap = loadLocalProgress(null);
let currentUser = null;
let firebaseEnabled = false;
let fbAuth = null;
let fbDb = null;
let fbModules = null;

function loadLocalProgress(expectedUid) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && "uid" in parsed) {
      return parsed.uid === expectedUid ? (parsed.progress || {}) : {};
    }
    return {};
  } catch (e) {
    return {};
  }
}

function saveLocalProgress(data, uid = currentUser ? currentUser.uid : null) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ uid: uid, progress: data })
    );
  } catch (e) {
    console.warn("Không thể ghi localStorage:", e);
  }
}

function clearLocalProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.warn("Không thể xóa localStorage:", e);
  }
}

function mergeProgress(baseData, incomingData) {
  const merged = { ...baseData };
  for (const [examId, cRec] of Object.entries(incomingData || {})) {
    const lRec = merged[examId];
    if (!lRec) {
      merged[examId] = { ...cRec };
    } else {
      merged[examId] = {
        bestScore: Math.max(Number(lRec.bestScore || 0), Number(cRec.bestScore || 0)),
        bestCorrect: Math.max(Number(lRec.bestCorrect || 0), Number(cRec.bestCorrect || 0)),
        attempts: Math.max(Number(lRec.attempts || 0), Number(cRec.attempts || 0)),
        lastUpdated: Math.max(Number(lRec.lastUpdated || 0), Number(cRec.lastUpdated || 0))
      };
    }
  }
  return merged;
}

async function initFirebaseIfConfigured() {
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey || !cfg.projectId) {
    renderAuthBar();
    return;
  }

  try {
    const [appMod, authMod, fsMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
    ]);

    const app = appMod.initializeApp(cfg);
    fbAuth = authMod.getAuth(app);
    fbDb = fsMod.getFirestore(app);
    fbModules = { authMod, fsMod };
    firebaseEnabled = true;

    authMod.onAuthStateChanged(fbAuth, async (user) => {
      currentUser = user;
      if (user) {
        await syncWithFirestore(user.uid);
      } else {
        progressMap = loadLocalProgress(null);
      }
      renderAuthBar();
      renderHome();
    });
  } catch (err) {
    console.error("Lỗi khởi tạo Firebase:", err);
    firebaseEnabled = false;
  }
  renderAuthBar();
}

async function syncWithFirestore(uid) {
  if (!firebaseEnabled || !fbDb || !fbModules) return;
  const { doc, getDoc, setDoc } = fbModules.fsMod;
  try {
    const cachedSameUser = loadLocalProgress(uid);
    const guestProgress = loadLocalProgress(null);

    const userRef = doc(fbDb, FIRESTORE_COLLECTION, uid);
    const snap = await getDoc(userRef);
    const cloudProgress = snap.exists() ? (snap.data().progress || {}) : {};

    let finalProgress = mergeProgress(cloudProgress, cachedSameUser);
    if (Object.keys(guestProgress).length > 0) {
      finalProgress = mergeProgress(finalProgress, guestProgress);
    }

    progressMap = finalProgress;
    saveLocalProgress(progressMap, uid);

    await setDoc(
      userRef,
      {
        email: currentUser?.email || "",
        displayName: currentUser?.displayName || "",
        progress: progressMap,
        updatedAt: Date.now()
      },
      { merge: true }
    );
  } catch (err) {
    console.error("Lỗi đồng bộ Firestore:", err);
  }
}

async function pushProgressToCloud() {
  if (!firebaseEnabled || !currentUser || !fbDb || !fbModules) return;
  const { doc, setDoc } = fbModules.fsMod;
  try {
    const userRef = doc(fbDb, FIRESTORE_COLLECTION, currentUser.uid);
    await setDoc(
      userRef,
      {
        email: currentUser.email || "",
        displayName: currentUser.displayName || "",
        progress: progressMap,
        updatedAt: Date.now()
      },
      { merge: true }
    );
  } catch (err) {
    console.error("Không thể lưu lên Firestore:", err);
  }
}

async function handleLoginGoogle() {
  if (!firebaseEnabled) {
    document.getElementById("cloudModal").style.display = "flex";
    return;
  }
  const { GoogleAuthProvider, signInWithPopup } = fbModules.authMod;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(fbAuth, provider);
  } catch (err) {
    alert("Đăng nhập Google chưa thành công: " + err.message);
  }
}

async function handleLogout() {
  if (!firebaseEnabled || !fbAuth) return;
  try {
    await fbModules.authMod.signOut(fbAuth);
  } catch (err) {
    console.error("Lỗi khi đăng xuất:", err);
  }
  currentUser = null;
  activeSet = null;
  activeQuestions = [];
  userAnswers = [];
  isSubmitted = false;
  progressMap = {};
  clearLocalProgress();

  renderAuthBar();
  renderHome();
  switchView("viewHome");
}

function renderAuthBar() {
  const bar = document.getElementById("authBar");
  if (!bar) return;

  if (currentUser) {
    const name = currentUser.displayName || currentUser.email || "Sinh viên";
    const initial = name.charAt(0).toUpperCase();
    bar.innerHTML = `
      <div class="user-chip">
        <span class="user-avatar">${initial}</span>
        <span>${escapeHtml(name)}</span>
        <span class="sync-badge">☁ Đã đồng bộ</span>
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="btnLogout">Đăng xuất</button>
    `;
    document.getElementById("btnLogout").addEventListener("click", handleLogout);
  } else {
    const label = firebaseEnabled ? "Đăng nhập Google" : "☁ Đồng bộ Cloud";
    bar.innerHTML = `
      <button type="button" class="btn btn-gold btn-sm" id="btnLoginGoogle">${label}</button>
    `;
    document.getElementById("btnLoginGoogle").addEventListener("click", handleLoginGoogle);
  }
}

// ==========================================================================
// TRẠNG THÁI LÀM BÀI HIỆN TẠI
// ==========================================================================
let activeSet = null;
let activeQuestions = [];
let currentIndex = 0;
let userAnswers = [];
let isSubmitted = false;

function switchView(viewId) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(viewId).classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================================================
// MÀN HÌNH 1: DANH SÁCH 8 BỘ ĐỀ & ĐIỂM CAO NHẤT
// ==========================================================================
function renderHome() {
  const grid = document.getElementById("examGrid");
  grid.innerHTML = "";

  let completed = 0;
  let sumBest = 0;

  QUIZ_DATA.sets.forEach((examSet) => {
    const rec = progressMap[String(examSet.id)];
    const hasRecord = rec && typeof rec.bestScore === "number";

    if (hasRecord) {
      completed += 1;
      sumBest += rec.bestScore;
    }

    const bestText = hasRecord ? `${rec.bestScore.toFixed(2)} / 10` : "Chưa có điểm";
    const correctText = hasRecord ? `Đúng cao nhất: ${rec.bestCorrect}/40 câu` : "40 câu • Đủ tất cả 6 chương";
    const attemptsText = hasRecord ? `Đã làm ${rec.attempts} lần` : "Sẵn sàng";

    const card = document.createElement("article");
    card.className = `exam-card ${hasRecord ? "completed" : ""}`;
    card.innerHTML = `
      <div class="exam-card-head">
        <h2 class="exam-title">${escapeHtml(examSet.title)}</h2>
        <span class="exam-status ${hasRecord ? "status-done" : "status-new"}">
          ${hasRecord ? "✓ Đã hoàn thành" : "Chưa làm"}
        </span>
      </div>

      <div class="exam-score-box">
        <span class="score-lbl">Điểm cao nhất:</span>
        <span class="score-val ${hasRecord ? "has-score" : ""}">${bestText}</span>
      </div>

      <div class="exam-meta-line">
        <span>${correctText}</span>
        <span>${attemptsText}</span>
      </div>

      <button type="button" class="btn ${hasRecord ? "btn-outline" : "btn-primary"}" data-exam-id="${examSet.id}">
        ${hasRecord ? "↻ Làm lại đề này" : "▶ Bắt đầu làm bài"}
      </button>
    `;

    card.querySelector("button").addEventListener("click", () => startExam(examSet.id));
    grid.appendChild(card);
  });

  document.getElementById("completedCount").textContent = String(completed);
  document.getElementById("overallProgressBar").style.width = `${(completed / 8) * 100}%`;
  document.getElementById("avgScoreText").textContent =
    completed > 0 ? `${(sumBest / completed).toFixed(2)} / 10` : "--";
}

// ==========================================================================
// MÀN HÌNH 2: LÀM BÀI TRẮC NGHIỆM TỪNG CÂU
// ==========================================================================
function startExam(examId) {
  const found = QUIZ_DATA.sets.find((s) => s.id === examId);
  if (!found) return;

  activeSet = found;
  activeQuestions = found.qIds.map((oid, idx) => {
    const raw = QUIZ_DATA.bank[String(oid)];
    return {
      qNum: idx + 1,
      originalId: oid,
      chapter: QUIZ_DATA.topics[raw[0]],
      question: raw[1],
      options: raw[2],
      correctIndex: raw[3],
      context: raw[4] || null
    };
  });

  currentIndex = 0;
  userAnswers = new Array(activeQuestions.length).fill(null);
  isSubmitted = false;

  document.getElementById("quizExamTitle").textContent = activeSet.title;
  renderNavGrid();
  renderCurrentQuestion();
  switchView("viewQuiz");
}

function renderNavGrid() {
  const navGrid = document.getElementById("questionNavGrid");
  navGrid.innerHTML = "";

  let answered = 0;
  activeQuestions.forEach((_, idx) => {
    if (userAnswers[idx] !== null) answered += 1;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "q-nav-btn";
    if (userAnswers[idx] !== null) btn.classList.add("answered");
    if (idx === currentIndex) btn.classList.add("current");
    btn.textContent = String(idx + 1);
    btn.addEventListener("click", () => {
      currentIndex = idx;
      renderCurrentQuestion();
    });
    navGrid.appendChild(btn);
  });

  document.getElementById("answeredCount").textContent = String(answered);
}

function renderCurrentQuestion() {
  const q = activeQuestions[currentIndex];
  document.getElementById("qIndexTag").textContent = `Câu ${q.qNum} / ${activeQuestions.length}`;
  document.getElementById("qOrigTag").textContent = `Mã gốc #${q.originalId}`;
  document.getElementById("qChapterTag").textContent = q.chapter;

  const ctxBox = document.getElementById("qContextBox");
  if (q.context) {
    ctxBox.style.display = "block";
    ctxBox.innerHTML = `<div class="q-context-label">Dữ liệu tình huống</div><div>${escapeHtml(q.context)}</div>`;
  } else {
    ctxBox.style.display = "none";
    ctxBox.innerHTML = "";
  }

  document.getElementById("qText").textContent = q.question;

  const optionsList = document.getElementById("optionsList");
  optionsList.innerHTML = "";

  q.options.forEach((optText, optIdx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-item";
    if (userAnswers[currentIndex] === optIdx) {
      btn.classList.add("selected");
    }

    btn.innerHTML = `
      <span class="opt-letter">${LETTERS[optIdx]}</span>
      <span>${escapeHtml(optText)}</span>
    `;

    btn.addEventListener("click", () => {
      userAnswers[currentIndex] = optIdx;
      renderCurrentQuestion();
      renderNavGrid();
    });

    optionsList.appendChild(btn);
  });

  const btnPrev = document.getElementById("btnPrevQ");
  const btnNext = document.getElementById("btnNextQ");

  btnPrev.disabled = currentIndex === 0;
  if (currentIndex === activeQuestions.length - 1) {
    btnNext.textContent = "✓ Nộp bài";
    btnNext.className = "btn btn-gold";
  } else {
    btnNext.textContent = "Câu tiếp theo →";
    btnNext.className = "btn btn-primary";
  }

  renderNavGrid();
}

// ==========================================================================
// MÀN HÌNH 3: CHẤM ĐIỂM & HIỂN THỊ CHỮA BÀI (XANH / ĐỎ)
// ==========================================================================
async function submitExam() {
  const unanswered = userAnswers.filter((a) => a === null).length;
  if (unanswered > 0) {
    const ok = confirm(`Bạn còn ${unanswered} câu chưa chọn đáp án. Bạn vẫn muốn nộp bài chứ?`);
    if (!ok) return;
  }

  isSubmitted = true;

  let correctCount = 0;
  let wrongCount = 0;
  let skipCount = 0;

  activeQuestions.forEach((q, idx) => {
    const chosen = userAnswers[idx];
    if (chosen === null) {
      skipCount += 1;
    } else if (chosen === q.correctIndex) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  });

  const score = Number(((correctCount / activeQuestions.length) * 10).toFixed(2));
  const examKey = String(activeSet.id);
  const prevRec = progressMap[examKey];
  const prevBest = prevRec ? prevRec.bestScore : -1;
  const isNewRecord = score > prevBest;

  progressMap[examKey] = {
    bestScore: Math.max(score, prevBest),
    bestCorrect: Math.max(correctCount, prevRec ? prevRec.bestCorrect : 0),
    attempts: (prevRec ? prevRec.attempts : 0) + 1,
    lastUpdated: Date.now()
  };

  saveLocalProgress(progressMap, currentUser ? currentUser.uid : null);
  await pushProgressToCloud();

  document.getElementById("resExamTitle").textContent = `KẾT QUẢ BÀI LÀM • ${activeSet.title.toUpperCase()}`;
  document.getElementById("resScore").textContent = score.toFixed(2);
  document.getElementById("resNewRecord").style.display = isNewRecord ? "inline-block" : "none";
  document.getElementById("resBestNote").textContent =
    `Điểm cao nhất của đề này: ${progressMap[examKey].bestScore.toFixed(2)} / 10`;

  document.getElementById("resCorrectNum").textContent = String(correctCount);
  document.getElementById("resWrongNum").textContent = String(wrongCount);
  document.getElementById("resSkipNum").textContent = String(skipCount);

  document.getElementById("fCorrectCnt").textContent = String(correctCount);
  document.getElementById("fWrongCnt").textContent = String(wrongCount);
  document.getElementById("fSkipCnt").textContent = String(skipCount);

  document.querySelectorAll(".filter-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.filter === "all");
  });

  renderReviewList("all");
  switchView("viewResult");
}

function renderReviewList(filterMode) {
  const listEl = document.getElementById("reviewList");
  listEl.innerHTML = "";

  activeQuestions.forEach((q, idx) => {
    const chosen = userAnswers[idx];
    const isCorrect = chosen === q.correctIndex;
    const isSkip = chosen === null;

    if (filterMode === "correct" && !isCorrect) return;
    if (filterMode === "wrong" && (isCorrect || isSkip)) return;
    if (filterMode === "unanswered" && !isSkip) return;

    const item = document.createElement("article");
    item.className = `review-item ${isCorrect ? "is-correct" : isSkip ? "is-skip" : "is-wrong"}`;

    const statusHtml = isCorrect
      ? `<span class="rev-status ok">✓ Đúng</span>`
      : isSkip
      ? `<span class="rev-status skip">• Chưa làm</span>`
      : `<span class="rev-status bad">✕ Sai</span>`;

    const ctxHtml = q.context
      ? `<div class="q-context-box"><div class="q-context-label">Dữ liệu tình huống</div><div>${escapeHtml(q.context)}</div></div>`
      : "";

    const optionsHtml = q.options
      .map((optText, optIdx) => {
        let cls = "rev-opt";
        let badge = "";

        if (optIdx === q.correctIndex) {
          cls += " opt-correct";
          badge = `<span class="rev-tag rev-tag-green">Đáp án đúng</span>`;
        } else if (optIdx === chosen && chosen !== q.correctIndex) {
          cls += " opt-wrong";
          badge = `<span class="rev-tag rev-tag-red">Bạn đã chọn</span>`;
        }

        return `
          <div class="${cls}">
            <span><strong>${LETTERS[optIdx]}.</strong> ${escapeHtml(optText)}</span>
            ${badge}
          </div>
        `;
      })
      .join("");

    item.innerHTML = `
      <div class="rev-head">
        <div>
          <strong>Câu ${q.qNum}</strong>
          <span class="q-orig-tag">Mã gốc #${q.originalId}</span>
        </div>
        ${statusHtml}
      </div>
      ${ctxHtml}
      <div class="rev-q">${escapeHtml(q.question)}</div>
      <div class="rev-options">${optionsHtml}</div>
    `;

    listEl.appendChild(item);
  });

  if (!listEl.children.length) {
    listEl.innerHTML = `<div class="review-item" style="text-align:center;color:#64748b;">Không có câu hỏi nào thuộc mục lọc này.</div>`;
  }
}

// ==========================================================================
// SAO LƯU / KHÔI PHỤC FILE JSON & TIỆN ÍCH
// ==========================================================================
function exportBackupFile() {
  const payload = {
    app: "TracNghiemNVNT_XNK",
    exportedAt: new Date().toISOString(),
    progress: progressMap
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "tien_do_nvnt_xnk.json";
  a.click();
  URL.revokeObjectURL(url);
}

function importBackupFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const imported = parsed.progress || parsed;
      progressMap = mergeProgress(progressMap, imported);
      saveLocalProgress(progressMap, currentUser ? currentUser.uid : null);
      await pushProgressToCloud();
      renderHome();
      alert("Khôi phục tiến độ thành công!");
    } catch (err) {
      alert("Tệp sao lưu không hợp lệ!");
    }
  };
  reader.readAsText(file);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==========================================================================
// GẮN SỰ KIỆN GIAO DIỆN & PHÍM TẮT
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
  renderHome();
  initFirebaseIfConfigured();

  document.getElementById("btnHomeLogo").addEventListener("click", () => {
    if (document.getElementById("viewQuiz").classList.contains("active") && !isSubmitted) {
      if (!confirm("Bạn đang làm bài dở, thoát ra sẽ mất lượt làm hiện tại. Tiếp tục?")) return;
    }
    renderHome();
    switchView("viewHome");
  });

  document.getElementById("btnBackHomeFromQuiz").addEventListener("click", () => {
    if (!confirm("Thoát ra danh sách đề sẽ hủy bài làm hiện tại. Bạn chắc chắn chứ?")) return;
    renderHome();
    switchView("viewHome");
  });

  document.getElementById("btnSubmitTop").addEventListener("click", submitExam);

  document.getElementById("btnPrevQ").addEventListener("click", () => {
    if (currentIndex > 0) {
      currentIndex -= 1;
      renderCurrentQuestion();
    }
  });

  document.getElementById("btnNextQ").addEventListener("click", () => {
    if (currentIndex < activeQuestions.length - 1) {
      currentIndex += 1;
      renderCurrentQuestion();
    } else {
      submitExam();
    }
  });

  document.getElementById("btnBackHomeFromResult").addEventListener("click", () => {
    renderHome();
    switchView("viewHome");
  });

  document.getElementById("btnRetryExam").addEventListener("click", () => {
    if (activeSet) startExam(activeSet.id);
  });

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderReviewList(btn.dataset.filter);
    });
  });

  document.getElementById("btnExportBackup").addEventListener("click", exportBackupFile);
  document.getElementById("inputImportBackup").addEventListener("change", (e) => {
    importBackupFile(e.target.files[0]);
    e.target.value = "";
  });

  document.getElementById("btnResetProgress").addEventListener("click", async () => {
    if (!confirm("Bạn có chắc muốn xóa toàn bộ điểm đã lưu?")) return;
    progressMap = {};
    saveLocalProgress(progressMap, currentUser ? currentUser.uid : null);
    await pushProgressToCloud();
    renderHome();
  });

  document.getElementById("btnCloseCloudModal").addEventListener("click", () => {
    document.getElementById("cloudModal").style.display = "none";
  });

  document.addEventListener("keydown", (e) => {
    if (!document.getElementById("viewQuiz").classList.contains("active")) return;
    const key = e.key.toUpperCase();
    if (["A", "B", "C", "D"].includes(key)) {
      userAnswers[currentIndex] = LETTERS.indexOf(key);
      renderCurrentQuestion();
    } else if (["1", "2", "3", "4"].includes(key)) {
      userAnswers[currentIndex] = Number(key) - 1;
      renderCurrentQuestion();
    } else if (e.key === "ArrowLeft" && currentIndex > 0) {
      currentIndex -= 1;
      renderCurrentQuestion();
    } else if (e.key === "ArrowRight" && currentIndex < activeQuestions.length - 1) {
      currentIndex += 1;
      renderCurrentQuestion();
    }
  });
});
