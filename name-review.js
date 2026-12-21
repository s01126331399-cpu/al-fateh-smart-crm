/* نظام تقييم وتوثيق الأسماء — يعتمد Firebase Auth + Firestore + Storage */
import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc,
  query, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, sendEmailVerification, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getStorage, ref as storageRef, uploadBytes, getBlob
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

(() => {
  "use strict";

  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyDbZy6RoSObeTrGQcqzRYtirY52AaqcIMI",
    authDomain: "fazarafamli.firebaseapp.com",
    projectId: "fazarafamli",
    storageBucket: "fazarafamli.firebasestorage.app",
    messagingSenderId: "847168541293",
    appId: "1:847168541293:web:56378147d69a9288b06564",
    measurementId: "G-5HVGZJGZVS"
  };

  const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  const db = getFirestore(app);
  const auth = getAuth(app);
  const storage = getStorage(app);

  const COL = {
    users: "fazara_review_users",
    reviews: "fazara_name_reviews",
    evidence: "fazara_name_evidence",
    corrections: "fazara_name_correction_requests",
    statuses: "fazara_name_review_status",
    audit: "fazara_name_review_audit"
  };

  const FIELDS = [
    { id: "name", title: "صحة الاسم", help: "هل الاسم المسجل لهذا الفرد صحيح؟" },
    { id: "father", title: "اسم الأب", help: "هل علاقة الأب المسجلة صحيحة؟" },
    { id: "grandfather", title: "اسم الجد", help: "هل اسم الجد في التسلسل صحيح؟" },
    { id: "lineage", title: "تسلسل النسب", help: "هل سلسلة الآباء والأجداد متصلة وصحيحة؟" },
    { id: "branch", title: "الفرع والعائلة", help: "هل انتماء الفرد للفرع أو العائلة صحيح؟" },
    { id: "sources", title: "المصادر والأدلة", help: "هل توجد مصادر كافية تسند البيانات؟" }
  ];

  const VOTES = [
    { id: "correct", title: "صحيح" },
    { id: "incorrect", title: "غير صحيح" },
    { id: "unsure", title: "غير متأكد" },
    { id: "no_info", title: "لا أملك معلومات" }
  ];

  const STATUS = [
    { id: "unreviewed", title: "غير مراجع" },
    { id: "in_review", title: "قيد المراجعة" },
    { id: "likely", title: "مرجّح" },
    { id: "verified", title: "موثّق" },
    { id: "disputed", title: "مختلف عليه" }
  ];

  const state = {
    user: null,
    profile: null,
    person: null,
    field: "name",
    reviews: [],
    evidence: [],
    correction: null,
    dashboardRows: [],
    dashboardCorrections: [],
    dashboardStatuses: new Map(),
    dashboardFilter: "",
    dashboardMode: false,
    loading: false
  };

  const $ = (selector, root) => (root || document).querySelector(selector);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  const voteTitle = id => (VOTES.find(item => item.id === id) || {}).title || id;
  const fieldTitle = id => (FIELDS.find(item => item.id === id) || {}).title || id;
  const roleTitle = role => role === "admin" ? "مسؤول اعتماد" : role === "reviewer" ? "مراجع" : "عضو";
  const isReviewer = () => !!state.profile && ["reviewer", "admin"].includes(state.profile.role);
  const isAdmin = () => !!state.profile && state.profile.role === "admin";
  const isVerifiedUser = () => !!state.user && !!state.user.emailVerified && !!state.profile;

  function readMembers() {
    if (typeof window.getTreeMembers === "function") return window.getTreeMembers();
    return Array.isArray(window.members) ? window.members : [];
  }

  function getPerson(personId) {
    return readMembers().find(person => String(person.id) === String(personId)) || null;
  }

  function getPersonContext(personId) {
    const members = readMembers();
    const byId = new Map(members.map(person => [String(person.id), person]));
    const person = byId.get(String(personId));
    if (!person) return null;
    const parent = person.parentId ? byId.get(String(person.parentId)) || null : null;
    const grandfather = parent && parent.parentId ? byId.get(String(parent.parentId)) || null : null;
    const path = [];
    const seen = new Set();
    let current = person;
    while (current && !seen.has(String(current.id)) && path.length < 100) {
      seen.add(String(current.id));
      path.push(current);
      current = current.parentId ? byId.get(String(current.parentId)) : null;
    }
    const branchText = person.branch || person.family || (
      person.role && !/^فرد في القبيلة(?:\s|$)/.test(person.role) ? person.role : ""
    );
    return {
      person,
      parent,
      grandfather,
      path,
      branchText,
      values: {
        name: person.name || "غير مسجل",
        father: parent ? parent.name : "غير مسجل",
        grandfather: grandfather ? grandfather.name : "غير مسجل",
        lineage: path.slice().reverse().map(item => item.name).join(" ← ") || "غير متاح",
        branch: branchText || "غير محدد في بيانات الفرد",
        sources: "لا يوجد سجل مصادر سابق لهذا الفرد"
      }
    };
  }

  function reviewDocId(personId, fieldId, uid) {
    return String(personId) + "__" + String(fieldId) + "__" + String(uid);
  }

  function correctionDocId(personId, fieldId, uid) {
    return String(personId) + "__" + String(fieldId) + "__" + String(uid);
  }

  function auditEvent(type, details) {
    if (!state.user || !state.profile) return Promise.resolve();
    const id = "nra_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    return setDoc(doc(db, COL.audit, id), {
      id,
      type,
      details: details || "",
      personId: state.person ? state.person.id : "",
      personName: state.person ? state.person.name : "",
      actorUid: state.user.uid,
      actorName: state.profile.displayName || state.user.displayName || state.user.email || "",
      actorEmail: state.user.email || "",
      ts: serverTimestamp(),
      createdAt: new Date().toISOString()
    });
  }

  function ensureShell() {
    if ($("#nameReviewOverlay")) return;
    const overlay = document.createElement("div");
    overlay.id = "nameReviewOverlay";
    overlay.className = "nr-overlay hidden no-print";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML =
      '<div class="nr-modal">' +
        '<div class="nr-head">' +
          '<div><div class="nr-eyebrow">شجرة قبيلة فزارة</div><h2 id="nrTitle">تقييم وتوثيق الأسماء</h2><div id="nrSubtitle" class="nr-subtitle"></div></div>' +
          '<button type="button" class="nr-close" data-nr-action="close" aria-label="إغلاق">×</button>' +
        '</div>' +
        '<div id="nrBody" class="nr-body"></div>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.addEventListener("click", event => {
      if (event.target === overlay || event.target.closest('[data-nr-action="close"]')) closeModal();
      const actionButton = event.target.closest("[data-nr-action]");
      if (actionButton && actionButton.dataset.nrAction !== "close") handleAction(actionButton);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !overlay.classList.contains("hidden")) closeModal();
    });
  }

  function showModal(title, subtitle, html) {
    ensureShell();
    $("#nrTitle").textContent = title || "تقييم وتوثيق الأسماء";
    $("#nrSubtitle").textContent = subtitle || "";
    $("#nrBody").innerHTML = html || "";
    $("#nameReviewOverlay").classList.remove("hidden");
    document.body.classList.add("nr-lock-scroll");
  }

  function closeModal() {
    const overlay = $("#nameReviewOverlay");
    if (overlay) overlay.classList.add("hidden");
    document.body.classList.remove("nr-lock-scroll");
    state.dashboardMode = false;
  }

  function authScreen(mode, message) {
    const createMode = mode === "register";
    showModal(createMode ? "إنشاء حساب مراجع" : "تسجيل الدخول", "التقييمات مرتبطة بحساب موثّق، وليست تصويتًا مجهولًا.", 
      '<div class="nr-auth-switch">' +
        '<button type="button" class="' + (!createMode ? "active" : "") + '" data-nr-action="auth-mode" data-mode="login">تسجيل الدخول</button>' +
        '<button type="button" class="' + (createMode ? "active" : "") + '" data-nr-action="auth-mode" data-mode="register">حساب جديد</button>' +
      '</div>' +
      (message ? '<div class="nr-notice">' + esc(message) + '</div>' : '') +
      '<form id="nrAuthForm" class="nr-form">' +
        (createMode ? '<label>الاسم الظاهر<input name="displayName" required maxlength="80" autocomplete="name" placeholder="اسم المراجع"></label>' : '') +
        '<label>البريد الإلكتروني<input name="email" required type="email" autocomplete="email" placeholder="name@example.com" dir="ltr"></label>' +
        '<label>كلمة المرور<input name="password" required type="password" minlength="8" autocomplete="' + (createMode ? "new-password" : "current-password") + '" placeholder="8 أحرف على الأقل" dir="ltr"></label>' +
        '<button class="nr-primary" type="submit">' + (createMode ? "إنشاء الحساب وإرسال رسالة التحقق" : "دخول") + '</button>' +
      '</form>' +
      '<p class="nr-muted">بعد إنشاء الحساب ستصلك رسالة تحقق. الحساب الجديد يبدأ بصلاحية «عضو»، ولا يستطيع منح نفسه صلاحية مراجع أو مسؤول.</p>'
    );
    const form = $("#nrAuthForm");
    if (form) form.addEventListener("submit", async event => {
      event.preventDefault();
      const data = new FormData(form);
      const email = String(data.get("email") || "").trim().toLowerCase();
      const password = String(data.get("password") || "");
      const button = $("button[type=submit]", form);
      button.disabled = true;
      try {
        if (createMode) {
          const displayName = String(data.get("displayName") || "").trim();
          if (!displayName) throw new Error("اكتب الاسم الذي سيظهر للمراجعين.");
          const credential = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(credential.user, { displayName });
          await setDoc(doc(db, COL.users, credential.user.uid), {
            uid: credential.user.uid,
            displayName,
            email,
            role: "member",
            createdAt: serverTimestamp(),
            createdAtIso: new Date().toISOString()
          });
          await sendEmailVerification(credential.user);
          showModal("تم إنشاء الحساب", "تبقّى تأكيد البريد الإلكتروني قبل المشاركة.", 
            '<div class="nr-success">تم إنشاء الحساب وإرسال رسالة التحقق إلى <bdi dir="ltr">' + esc(email) + '</bdi>.</div>' +
            '<div class="nr-code-box"><small>معرّف الحساب</small><code>' + esc(credential.user.uid) + '</code></div>' +
            '<p class="nr-muted">افتح رسالة Firebase واضغط رابط التحقق، ثم سجّل الدخول مرة أخرى. سيظل الحساب عضوًا حتى يمنحه مسؤول الشجرة صلاحية أعلى.</p>' +
            '<button type="button" class="nr-primary" data-nr-action="auth-mode" data-mode="login">العودة لتسجيل الدخول</button>'
          );
        } else {
          const credential = await signInWithEmailAndPassword(auth, email, password);
          await credential.user.reload();
          if (!credential.user.emailVerified) {
            await sendEmailVerification(credential.user);
            throw new Error("البريد الإلكتروني غير مؤكّد بعد. أرسلنا رابط تحقق جديدًا؛ أكّد البريد ثم سجّل الدخول.");
          }
          await loadProfile(credential.user);
          if (!state.profile) throw new Error("تم تسجيل الدخول، لكن ملف الصلاحيات غير موجود. راجع إعداد قواعد Firebase ودليل التفعيل.");
          await showUserHome();
        }
      } catch (error) {
        const messageText = friendlyError(error);
        if (createMode && auth.currentUser) {
          showModal("الحساب اتعمل — التفعيل لم يكتمل", "", 
            '<div class="nr-notice">' + esc(messageText) + '</div>' +
            '<div class="nr-code-box"><small>معرّف الحساب الذي تم إنشاؤه</small><code>' + esc(auth.currentUser.uid) + '</code></div>' +
            '<p class="nr-muted">لا تنشئ حسابًا ثانيًا بنفس البريد. طبّق قواعد Firestore من دليل NAME_REVIEW_FIREBASE_SETUP.md، ثم سجّل الدخول بهذا البريد؛ سيُنشأ ملف العضوية بصلاحية عضو تلقائيًا عند السماح بذلك.</p>' +
            '<button type="button" class="nr-primary" data-nr-action="auth-mode" data-mode="login">الانتقال لتسجيل الدخول</button>'
          );
        } else {
          const notice = $(".nr-notice");
          if (notice) notice.textContent = messageText;
          else authScreen(createMode ? "register" : "login", messageText);
        }
      } finally {
        const submit = $("#nrAuthForm button[type=submit]");
        if (submit) submit.disabled = false;
      }
    });
  }

  function friendlyError(error) {
    const code = error && error.code ? error.code : "";
    if (code === "auth/email-already-in-use") return "هذا البريد مسجل من قبل. استخدم تسجيل الدخول.";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
    if (code === "auth/weak-password") return "كلمة المرور ضعيفة؛ استخدم 8 أحرف أو أكثر.";
    if (code === "auth/operation-not-allowed") return "تسجيل البريد وكلمة المرور غير مفعّل في Firebase Authentication بعد.";
    if (code === "auth/too-many-requests") return "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.";
    if (code === "permission-denied" || code === "firestore/permission-denied") return "Firebase رفض العملية. راجع قواعد Firestore في ملف NAME_REVIEW_FIREBASE_SETUP.md.";
    if (code === "storage/unauthorized") return "ليس لديك إذن للوصول إلى هذا الملف. راجع صلاحيات Firebase Storage.";
    return error && error.message ? error.message : "حدث خطأ غير متوقع. حاول مرة أخرى.";
  }

  async function loadProfile(user) {
    state.user = user;
    state.profile = null;
    if (!user || !user.emailVerified) return;
    const snap = await getDoc(doc(db, COL.users, user.uid));
    if (snap.exists()) state.profile = snap.data();
  }

  async function showUserHome() {
    if (!isVerifiedUser()) {
      authScreen("login", "يجب تأكيد البريد الإلكتروني وتسجيل الدخول مرة أخرى.");
      return;
    }
    const html =
      '<div class="nr-user-card"><div><b>' + esc(state.profile.displayName || state.user.displayName || "عضو") + '</b><span>' + esc(state.user.email || "") + '</span></div><span class="nr-role">' + esc(roleTitle(state.profile.role)) + '</span></div>' +
      '<div class="nr-actions-stack">' +
        '<button class="nr-primary" data-nr-action="open-tree-help">ابدأ تقييم فرد من الشجرة</button>' +
        (isReviewer() ? '<button class="nr-secondary" data-nr-action="dashboard">لوحة المراجعة والإشراف</button>' : '') +
        '<button class="nr-secondary" data-nr-action="signout">تسجيل الخروج</button>' +
      '</div>' +
      '<p class="nr-muted">التقييم لا يغيّر بيانات النسب. أي تصحيح يمر بطلب مستقل ومراجعة واعتماد.</p>';
    showModal("حساب المراجعة", "مرحبًا بك في نظام توثيق شجرة فزارة.", html);
  }

  async function requireAuth() {
    if (!state.user) {
      authScreen("login", "سجّل الدخول أو أنشئ حسابًا للمشاركة في التقييم.");
      return false;
    }
    await state.user.reload();
    if (!state.user.emailVerified) {
      authScreen("login", "البريد غير مؤكّد. راجع بريدك الإلكتروني ثم سجّل الدخول مرة أخرى.");
      return false;
    }
    if (!state.profile) {
      try {
        await loadProfile(state.user);
        if (!state.profile) {
          await setDoc(doc(db, COL.users, state.user.uid), {
            uid: state.user.uid,
            displayName: state.user.displayName || (state.user.email || "عضو"),
            email: state.user.email || "",
            role: "member",
            createdAt: serverTimestamp(),
            createdAtIso: new Date().toISOString()
          });
          await loadProfile(state.user);
        }
      } catch (error) {
        showModal("ملف الحساب غير جاهز", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div><div class="nr-code-box"><small>معرّف الحساب</small><code>' + esc(state.user.uid) + '</code></div><p class="nr-muted">تأكد من تفعيل قواعد Firebase الموجودة في NAME_REVIEW_FIREBASE_SETUP.md، ثم أعد المحاولة. إنشاء الملف بهذه الطريقة لا يمنح الحساب إلا صلاحية عضو.</p>');
        return false;
      }
    }
    if (!state.profile) {
      showModal("ملف العضوية غير موجود", "", '<div class="nr-notice">تعذر تجهيز ملف العضوية.</div>');
      return false;
    }
    return true;
  }

  async function openPerson(personId, fieldId) {
    const ok = await requireAuth();
    if (!ok) return;
    const context = getPersonContext(personId);
    if (!context) {
      showModal("تعذر فتح الفرد", "", '<div class="nr-notice">لم أجد هذا الشخص في بيانات الشجرة الحالية.</div>');
      return;
    }
    state.person = context.person;
    state.field = FIELDS.some(field => field.id === fieldId) ? fieldId : "name";
    state.dashboardMode = false;
    await loadPersonData();
    if (isAdmin()) {
      const statusSnap = await getDoc(doc(db, COL.statuses, String(personId)));
      state.dashboardStatuses.set(String(personId), statusSnap.exists() ? statusSnap.data() : { status: "unreviewed" });
    }
    renderPersonReview();
  }

  async function loadPersonData() {
    if (!state.person || !state.user) return;
    const personId = String(state.person.id);
    const reviewsQuery = isReviewer()
      ? query(collection(db, COL.reviews), where("personId", "==", personId))
      : query(
          collection(db, COL.reviews),
          where("personId", "==", personId),
          where("reviewerUid", "==", state.user.uid)
        );
    const evidenceQuery = isReviewer()
      ? query(collection(db, COL.evidence), where("personId", "==", personId))
      : query(collection(db, COL.evidence), where("personId", "==", personId), where("ownerUid", "==", state.user.uid));
    const correctionQuery = query(
      collection(db, COL.corrections),
      where("personId", "==", personId),
      where("fieldKey", "==", state.field),
      where("proposerUid", "==", state.user.uid)
    );
    const results = await Promise.all([
      getDocs(reviewsQuery),
      getDocs(evidenceQuery),
      getDocs(correctionQuery)
    ]);
    state.reviews = results[0].docs.map(item => ({ id: item.id, ...item.data() }));
    state.evidence = results[1].docs.map(item => ({ id: item.id, ...item.data() }));
    state.correction = results[2].empty ? null : { id: results[2].docs[0].id, ...results[2].docs[0].data() };
  }

  function renderPersonReview(message) {
    const context = getPersonContext(state.person.id);
    const person = context.person;
    const voteCounts = {};
    VOTES.forEach(vote => voteCounts[vote.id] = 0);
    state.reviews.filter(item => item.fieldKey === state.field).forEach(item => {
      if (voteCounts[item.vote] !== undefined) voteCounts[item.vote]++;
    });
    const ownReview = state.reviews.find(item => item.fieldKey === state.field && item.reviewerUid === state.user.uid);
    const field = FIELDS.find(item => item.id === state.field);
    const tabs = FIELDS.map(item =>
      '<button type="button" class="nr-field-tab ' + (item.id === state.field ? "active" : "") + '" data-nr-action="field" data-field="' + item.id + '">' +
      '<span>' + esc(item.title) + '</span><small>' + state.reviews.filter(review => review.fieldKey === item.id).length + ' مراجعة</small></button>'
    ).join("");
    const evidence = state.evidence.filter(item => item.fieldKey === state.field);
    const voteRadios = VOTES.map(vote =>
      '<label class="nr-vote-option"><input type="radio" name="nrVote" value="' + vote.id + '" ' + (ownReview && ownReview.vote === vote.id ? "checked" : "") + '><span>' + esc(vote.title) + '</span></label>'
    ).join("");
    const reviewHistory = isReviewer()
      ? state.reviews.filter(item => item.fieldKey === state.field).map(item =>
          '<div class="nr-history-item"><div><b>' + esc(item.reviewerName || "مراجع") + '</b><span class="nr-history-vote">' + esc(voteTitle(item.vote)) + '</span></div>' +
          (item.comment ? '<p>' + esc(item.comment) + '</p>' : '') +
          (item.suggestedValue ? '<p>المقترح: <strong>' + esc(item.suggestedValue) + '</strong></p>' : '') +
          (item.reason ? '<p>السبب: ' + esc(item.reason) + '</p>' : '') +
          '<small>' + esc(item.updatedAtIso || "") + '</small></div>'
        ).join("")
      : "";
    const html =
      (message ? '<div class="nr-notice">' + esc(message) + '</div>' : '') +
      '<div class="nr-person-heading"><div><b>' + esc(person.name) + '</b><span>معرّف الفرد: ' + esc(person.id) + '</span></div><span class="nr-role">' + esc(roleTitle(state.profile.role)) + '</span></div>' +
      '<div class="nr-field-tabs">' + tabs + '</div>' +
      '<section class="nr-field-section">' +
        '<h3>' + esc(field.title) + '</h3><p>' + esc(field.help) + '</p>' +
        '<div class="nr-current-value"><small>المعلومة المسجلة حاليًا</small><strong>' + esc(context.values[state.field]) + '</strong></div>' +
        '<div class="nr-counts">' +
          '<span>صحيح <b>' + voteCounts.correct + '</b></span><span>غير صحيح <b>' + voteCounts.incorrect + '</b></span><span>غير متأكد <b>' + voteCounts.unsure + '</b></span><span>بلا معلومات <b>' + voteCounts.no_info + '</b></span>' +
        '</div>' +
        '<form id="nrVoteForm" class="nr-form">' +
          '<label class="nr-label">تقييمك</label><div class="nr-votes">' + voteRadios + '</div>' +
          '<label>تعليق أو سبب التقييم<textarea name="comment" rows="2" maxlength="1500" placeholder="اكتب سبب رأيك أو أي معلومة توضيحية...">' + esc(ownReview ? ownReview.comment || "" : "") + '</textarea></label>' +
          '<div class="nr-correction-fields"><label>المعلومة البديلة المقترحة (عند الاعتراض)<input name="suggestedValue" maxlength="300" value="' + esc(ownReview ? ownReview.suggestedValue || "" : "") + '" placeholder="اكتب الاسم أو العلاقة المقترحة"></label><label>سبب اقتراح التصحيح<textarea name="reason" rows="2" maxlength="1500" placeholder="ما الدليل أو سبب الاختلاف؟">' + esc(ownReview ? ownReview.reason || "" : "") + '</textarea></label></div>' +
          '<button type="submit" class="nr-primary">حفظ التقييم</button>' +
        '</form>' +
      '</section>' +
      '<section class="nr-evidence-section"><h3>الأدلة والمصادر</h3>' +
        '<form id="nrEvidenceForm" class="nr-form nr-evidence-form">' +
          '<label>نوع المصدر<select name="sourceType"><option value="family_record">سجل عائلي</option><option value="manuscript">مخطوطة أو شجرة قديمة</option><option value="official_document">وثيقة رسمية</option><option value="historical_reference">مرجع تاريخي</option><option value="oral_testimony">رواية عائلية</option><option value="other">مصدر آخر</option></select></label>' +
          '<label>عنوان الدليل أو المرجع<input name="title" required maxlength="160" placeholder="مثال: شهادة ميلاد / مخطوطة العائلة"></label>' +
          '<label>وصف وملاحظات<textarea name="description" rows="2" maxlength="1200" placeholder="اشرح ما الذي يثبته المصدر، وسنة صدوره إن وجدت..."></textarea></label>' +
          '<label>إرفاق صورة أو PDF (اختياري)<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"></label>' +
          '<button type="submit" class="nr-secondary">إضافة الدليل</button>' +
        '</form>' +
        '<div class="nr-evidence-list">' + (evidence.length ? evidence.map(item =>
          '<div class="nr-evidence-item"><div><b>' + esc(item.title || "دليل") + '</b><small>' + esc(item.sourceType || "") + ' · ' + esc(item.ownerName || "مساهم") + '</small><p>' + esc(item.description || "") + '</p></div>' +
          (item.storagePath ? '<button type="button" class="nr-small-btn" data-nr-action="evidence-open" data-evidence="' + esc(item.id) + '">فتح الملف</button>' : '') +
          '</div>'
        ).join("") : '<p class="nr-muted">لا توجد أدلة ظاهرة لهذا المحور حتى الآن.</p>') + '</div>' +
      '</section>' +
      (isReviewer() ? '<section class="nr-history-section"><h3>سجل مراجعات هذا المحور</h3>' + (reviewHistory || '<p class="nr-muted">لا توجد مراجعات سابقة.</p>') + '</section>' : '') +
      '<p class="nr-muted">كل حساب يملك تقييمًا واحدًا لكل محور في هذا الفرد، ويمكن لصاحبه تحديث تقييمه. لا تؤدي الأصوات وحدها إلى اعتماد النسب.</p>';
    showModal("ملف تقييم الفرد", "تقييم مستقل لكل جزء من الاسم والنسب.", html);
    const voteForm = $("#nrVoteForm");
    voteForm.addEventListener("submit", submitVote);
    const evidenceForm = $("#nrEvidenceForm");
    evidenceForm.addEventListener("submit", submitEvidence);
  }

  async function submitVote(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const vote = $('input[name="nrVote"]:checked', form);
    if (!vote) {
      renderPersonReview("اختَر نتيجة التقييم أولًا.");
      return;
    }
    const data = new FormData(form);
    const suggestedValue = String(data.get("suggestedValue") || "").trim();
    const reason = String(data.get("reason") || "").trim();
    const comment = String(data.get("comment") || "").trim();
    if (vote.value === "incorrect" && (!suggestedValue || !reason)) {
      renderPersonReview("عند اختيار «غير صحيح»، اكتب المعلومة البديلة وسبب الاعتراض.");
      return;
    }
    const id = reviewDocId(state.person.id, state.field, state.user.uid);
    const existing = state.reviews.find(item => item.id === id);
    const payload = {
      id,
      personId: String(state.person.id),
      personNameSnapshot: state.person.name,
      fieldKey: state.field,
      fieldTitle: fieldTitle(state.field),
      currentValueSnapshot: getPersonContext(state.person.id).values[state.field],
      reviewerUid: state.user.uid,
      reviewerName: state.profile.displayName || state.user.displayName || state.user.email,
            vote: vote.value,
      comment,
      suggestedValue: vote.value === "incorrect" ? suggestedValue : "",
      reason: vote.value === "incorrect" ? reason : "",
      createdAt: existing ? existing.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedAtIso: new Date().toISOString()
    };
    try {
      await setDoc(doc(db, COL.reviews, id), payload);
      const correctionId = correctionDocId(state.person.id, state.field, state.user.uid);
      if (vote.value === "incorrect") {
        await setDoc(doc(db, COL.corrections, correctionId), {
          id: correctionId,
          personId: String(state.person.id),
          personNameSnapshot: state.person.name,
          fieldKey: state.field,
          fieldTitle: fieldTitle(state.field),
          oldValue: payload.currentValueSnapshot,
          proposedValue: suggestedValue,
          reason,
          proposerUid: state.user.uid,
          proposerName: payload.reviewerName,
          status: "pending",
          createdAt: existing && existing.correctionCreatedAt ? existing.correctionCreatedAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedAtIso: new Date().toISOString()
        }, { merge: true });
      } else if (state.correction && state.correction.status === "pending") {
        await updateDoc(doc(db, COL.corrections, correctionId), {
          status: "withdrawn",
          updatedAt: serverTimestamp(),
          updatedAtIso: new Date().toISOString()
        });
      }
      await auditEvent("evaluation_saved", "تم حفظ تقييم " + fieldTitle(state.field) + ": " + voteTitle(vote.value));
      await loadPersonData();
      renderPersonReview("تم حفظ تقييمك. لم تتغير بيانات الشجرة.");
    } catch (error) {
      renderPersonReview(friendlyError(error));
    }
  }

  async function submitEvidence(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    const description = String(data.get("description") || "").trim();
    const sourceType = String(data.get("sourceType") || "other");
    const file = data.get("file");
    if (!title) {
      renderPersonReview("اكتب عنوان الدليل قبل الحفظ.");
      return;
    }
    if (file && file.size) {
      const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
      if (!allowed.includes(file.type)) {
        renderPersonReview("نوع الملف غير مدعوم. استخدم PDF أو JPG أو PNG أو WebP.");
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        renderPersonReview("حجم الملف يتجاوز 15 ميجابايت.");
        return;
      }
    }
    const id = "nre_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    let path = "";
    try {
      if (file && file.size) {
        const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(-100) || "evidence";
        path = "fazara-review-evidence/" + state.user.uid + "/" + state.person.id + "/" + state.field + "/" + id + "_" + safeName;
        await uploadBytes(storageRef(storage, path), file, {
          contentType: file.type,
          customMetadata: { ownerUid: state.user.uid, personId: String(state.person.id), fieldKey: state.field }
        });
      }
      await setDoc(doc(db, COL.evidence, id), {
        id,
        personId: String(state.person.id),
        personNameSnapshot: state.person.name,
        fieldKey: state.field,
        fieldTitle: fieldTitle(state.field),
        sourceType,
        title,
        description,
        ownerUid: state.user.uid,
        ownerName: state.profile.displayName || state.user.displayName || state.user.email,
        storagePath: path,
        fileName: file && file.size ? file.name : "",
        contentType: file && file.size ? file.type : "",
        size: file && file.size ? file.size : 0,
        createdAt: serverTimestamp(),
        createdAtIso: new Date().toISOString()
      });
      await auditEvent("evidence_added", "تمت إضافة دليل: " + title);
      await loadPersonData();
      renderPersonReview("تمت إضافة الدليل. صلاحية الملف تظل مقيدة.");
    } catch (error) {
      renderPersonReview(friendlyError(error));
    }
  }

  async function openEvidence(evidenceId) {
    const item = state.evidence.find(evidence => evidence.id === evidenceId);
    if (!item || !item.storagePath) return;
    try {
      const blob = await getBlob(storageRef(storage, item.storagePath));
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = item.fileName || item.title || "evidence";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      renderPersonReview(friendlyError(error));
    }
  }

  async function openDashboard() {
    if (!await requireAuth()) return;
    if (!isReviewer()) {
      showModal("لا توجد صلاحية", "", '<div class="nr-notice">لوحة المراجعة متاحة للمراجعين ومسؤولي الاعتماد فقط.</div>');
      return;
    }
    state.dashboardMode = true;
    state.loading = true;
    showModal("لوحة مراجعة الأسماء", "متابعة جميع الأفراد والتقييمات وطلبات التصحيح.", '<div class="nr-loading">جارٍ تحميل بيانات المراجعة…</div>');
    try {
      const [reviewsSnap, correctionsSnap, statusesSnap] = await Promise.all([
        getDocs(collection(db, COL.reviews)),
        getDocs(collection(db, COL.corrections)),
        getDocs(collection(db, COL.statuses))
      ]);
      const reviews = reviewsSnap.docs.map(item => item.data());
      const corrections = correctionsSnap.docs.map(item => ({ id: item.id, ...item.data() }));
      state.dashboardCorrections = corrections;
      state.dashboardStatuses = new Map(statusesSnap.docs.map(item => [item.id, item.data()]));
      const counts = new Map();
      reviews.forEach(review => {
        const key = String(review.personId);
        const current = counts.get(key) || { total: 0, incorrect: 0, correct: 0, unsure: 0 };
        current.total++;
        if (review.vote === "incorrect") current.incorrect++;
        if (review.vote === "correct") current.correct++;
        if (review.vote === "unsure") current.unsure++;
        counts.set(key, current);
      });
      state.dashboardRows = readMembers().map(person => ({
        person,
        counts: counts.get(String(person.id)) || { total: 0, incorrect: 0, correct: 0, unsure: 0 },
        status: state.dashboardStatuses.get(String(person.id)) || { status: "unreviewed" },
        pending: corrections.filter(item => String(item.personId) === String(person.id) && item.status === "pending").length
      }));
      renderDashboard();
    } catch (error) {
      showModal("تعذّر تحميل لوحة المراجعة", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>');
    } finally {
      state.loading = false;
    }
  }

  function renderDashboard() {
    const rows = state.dashboardRows.filter(row => {
      const q = state.dashboardFilter.trim().toLowerCase();
      return !q || String(row.person.name || "").toLowerCase().includes(q) || String(row.person.id).includes(q);
    });
    const pending = state.dashboardCorrections.filter(item => item.status === "pending");
    const stats = {
      people: state.dashboardRows.length,
      evaluated: state.dashboardRows.filter(row => row.counts.total > 0).length,
      disputed: state.dashboardRows.filter(row => row.counts.incorrect > 0).length,
      pending: pending.length
    };
    const list = rows.map(row => {
      const status = STATUS.find(item => item.id === row.status.status) || STATUS[0];
      return '<button type="button" class="nr-dashboard-row" data-nr-action="dashboard-person" data-person="' + esc(row.person.id) + '">' +
        '<span><b>' + esc(row.person.name) + '</b><small>' + esc(row.person.id) + '</small></span>' +
        '<span>' + row.counts.total + ' تقييم · ' + row.counts.incorrect + ' اعتراض</span>' +
        '<span class="nr-status nr-status-' + status.id + '">' + esc(status.title) + '</span>' +
        (row.pending ? '<span class="nr-pending-count">' + row.pending + ' طلب</span>' : '') +
      '</button>';
    }).join("");
    const correctionList = pending.map(item =>
      '<div class="nr-correction-row"><div><b>' + esc(item.personNameSnapshot || item.personId) + ' · ' + esc(item.fieldTitle || fieldTitle(item.fieldKey)) + '</b><small>من: ' + esc(item.proposerName || "عضو") + '</small><p><del>' + esc(item.oldValue || "") + '</del> ← <strong>' + esc(item.proposedValue || "") + '</strong></p><small>' + esc(item.reason || "") + '</small></div>' +
      (isAdmin() ? '<div class="nr-correction-actions"><button data-nr-action="correction-accept" data-correction="' + esc(item.id) + '" class="nr-approve">اعتماد</button><button data-nr-action="correction-reject" data-correction="' + esc(item.id) + '" class="nr-reject">رفض</button></div>' : '<span class="nr-muted">بانتظار المسؤول</span>') +
      '</div>'
    ).join("");
    const html =
      '<div class="nr-dashboard-stats">' +
        '<div><small>إجمالي الأفراد</small><b>' + stats.people + '</b></div>' +
        '<div><small>بدأ تقييمهم</small><b>' + stats.evaluated + '</b></div>' +
        '<div><small>عليهم اعتراض</small><b>' + stats.disputed + '</b></div>' +
        '<div><small>طلبات معلقة</small><b>' + stats.pending + '</b></div>' +
      '</div>' +
      '<label class="nr-search-label">ابحث عن فرد<input id="nrDashSearch" value="' + esc(state.dashboardFilter) + '" placeholder="الاسم أو معرّف الفرد"></label>' +
      '<div class="nr-dashboard-list">' + (list || '<p class="nr-muted">لا توجد نتائج.</p>') + '</div>' +
      '<section class="nr-pending-section"><h3>طلبات التصحيح المعلقة</h3>' + (correctionList || '<p class="nr-muted">لا توجد طلبات تصحيح معلقة.</p>') + '</section>' +
      '<p class="nr-muted">عدد الموافقات أو الاعتراضات مؤشر مراجعة فقط، وليس إثباتًا قاطعًا للنسب. اعتماد «موثّق» يظل قرارًا للمسؤول بعد فحص الأدلة.</p>';
    showModal("لوحة مراجعة الأسماء", "حسابك: " + roleTitle(state.profile.role), html);
    $("#nrDashSearch").addEventListener("input", event => {
      state.dashboardFilter = event.target.value;
      const cursor = event.target.selectionStart;
      renderDashboard();
      const input = $("#nrDashSearch");
      input.focus();
      input.setSelectionRange(cursor, cursor);
    });
  }

  async function changePersonStatus(personId) {
    if (!isAdmin()) return;
    const select = $("#nrStatusSelect");
    if (!select) return;
    const status = select.value;
    await setDoc(doc(db, COL.statuses, String(personId)), {
      personId: String(personId),
      status,
      reviewedByUid: state.user.uid,
      reviewedByName: state.profile.displayName || state.user.email,
      reviewedAt: serverTimestamp(),
      updatedAtIso: new Date().toISOString()
    }, { merge: true });
    await auditEvent("status_changed", "تم تغيير حالة مراجعة الفرد إلى " + (STATUS.find(item => item.id === status) || {}).title);
    await openDashboard();
  }

  async function handleCorrection(correctionId, decision) {
    if (!isAdmin()) return;
    const item = state.dashboardCorrections.find(correction => correction.id === correctionId);
    if (!item) return;
    if (decision === "accepted") {
      const safeApply = ["name", "father"].includes(item.fieldKey);
      if (safeApply && typeof window.applyApprovedTreeCorrection === "function") {
        const result = await window.applyApprovedTreeCorrection(item.personId, item.fieldKey, item.proposedValue);
        if (!result || !result.applied) {
          if (!confirm((result && result.message ? result.message : "تعذر تطبيق التصحيح تلقائيًا.") + "\nهل تعتمد الطلب كمقترح مقبول للتنفيذ اليدوي دون تعديل الشجرة الآن؟")) return;
        }
      } else if (!confirm("سيتم اعتماد المقترح للمراجعة اليدوية، دون تغيير بيانات الشجرة تلقائيًا. هل تريد المتابعة؟")) {
        return;
      }
    }
    await updateDoc(doc(db, COL.corrections, correctionId), {
      status: decision,
      reviewedByUid: state.user.uid,
      reviewedByName: state.profile.displayName || state.user.email,
      reviewedAt: serverTimestamp(),
      reviewedAtIso: new Date().toISOString()
    });
    await auditEvent("correction_" + decision, "تم " + (decision === "accepted" ? "اعتماد" : "رفض") + " طلب تصحيح " + fieldTitle(item.fieldKey));
    await openDashboard();
  }

  async function handleAction(button) {
    const action = button.dataset.nrAction;
    if (action === "auth-mode") {
      authScreen(button.dataset.mode === "register" ? "register" : "login");
    } else if (action === "field") {
      state.field = button.dataset.field;
      await loadPersonData();
      renderPersonReview();
    } else if (action === "evidence-open") {
      await openEvidence(button.dataset.evidence);
    } else if (action === "dashboard") {
      await openDashboard();
    } else if (action === "dashboard-person") {
      await openPerson(button.dataset.person, "name");
    } else if (action === "correction-accept") {
      try { await handleCorrection(button.dataset.correction, "accepted"); }
      catch (error) { renderDashboard(); showModal("تعذر اعتماد الطلب", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "correction-reject") {
      try { await handleCorrection(button.dataset.correction, "rejected"); }
      catch (error) { renderDashboard(); showModal("تعذر رفض الطلب", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "status-save") {
      try { await changePersonStatus(button.dataset.person); }
      catch (error) { renderDashboard(); showModal("تعذر حفظ الحالة", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "signout") {
      await signOut(auth);
      state.profile = null;
      state.user = null;
      authScreen("login", "تم تسجيل الخروج.");
    } else if (action === "open-tree-help") {
      closeModal();
      const target = document.getElementById("treeSearch");
      if (target) target.focus();
      alert("اضغط اسم أي فرد في الشجرة، ثم اختر «تقييم» من الإجراءات التي تظهر على بطاقته.");
    }
  }

  function mountButtons() {
    const headerActions = $(".top-actions");
    if (headerActions && !$("#reviewAuthBtn")) {
      const authButton = document.createElement("button");
      authButton.type = "button";
      authButton.id = "reviewAuthBtn";
      authButton.className = "btn-light btn-sm";
      authButton.textContent = "حساب المراجعة";
      headerActions.insertBefore(authButton, headerActions.firstChild);
      authButton.addEventListener("click", async () => {
        if (state.user && state.profile) await showUserHome();
        else authScreen("login");
      });
    }
    if (headerActions && !$("#reviewDashboardBtn")) {
      const dashboardButton = document.createElement("button");
      dashboardButton.type = "button";
      dashboardButton.id = "reviewDashboardBtn";
      dashboardButton.className = "btn-sky btn-sm hidden";
      dashboardButton.textContent = "لوحة التقييمات";
      headerActions.insertBefore(dashboardButton, $("#reviewAuthBtn").nextSibling);
      dashboardButton.addEventListener("click", openDashboard);
    }
    document.addEventListener("click", event => {
      const target = event.target.closest("[data-review-person]");
      if (target) {
        event.preventDefault();
        event.stopPropagation();
        openPerson(target.getAttribute("data-review-person"), "name").catch(error => {
          showModal("تعذر فتح التقييم", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>');
        });
      }
    }, true);
  }

  function installAuthListener() {
    onAuthStateChanged(auth, async user => {
      state.user = user;
      state.profile = null;
      const authButton = $("#reviewAuthBtn");
      const dashboardButton = $("#reviewDashboardBtn");
      if (!user) {
        if (authButton) authButton.textContent = "حساب المراجعة";
        if (dashboardButton) dashboardButton.classList.add("hidden");
        return;
      }
      try {
        await loadProfile(user);
      } catch (error) {
        console.warn("تعذر تحميل ملف المراجع:", error);
      }
      if (authButton) authButton.textContent = state.profile ? (state.profile.displayName || "حسابي") : "إكمال حساب المراجعة";
      if (dashboardButton) dashboardButton.classList.toggle("hidden", !isReviewer());
    });
  }

  function installReviewActionButton() {
    // The action is rendered with every standard tree card by tree-core.js.
    // This observer also supports cards produced by alternate tree views.
    const root = document.getElementById("fluidTreeRoot");
    if (!root) return;
    const attach = () => {
      root.querySelectorAll(".smart-card-actions").forEach(actions => {
        const owner = actions.getAttribute("data-smart-actions");
        if (!owner || actions.querySelector("[data-review-person]")) return;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "smart-action-review";
        button.textContent = "تقييم";
        button.title = "تقييم وتوثيق الاسم والنسب";
        button.setAttribute("data-review-person", owner);
        actions.appendChild(button);
      });
    };
    attach();
    const observer = new MutationObserver(attach);
    observer.observe(root, { childList: true, subtree: true });
  }

  function injectStatusSelector() {
    // Status is set from a person's own file by the administrator, not from vote totals.
    const statusHtml = '<div class="nr-admin-status"><label>الحالة الرسمية للمراجعة<select id="nrStatusSelect">' +
      STATUS.map(item => '<option value="' + item.id + '">' + item.title + '</option>').join("") +
      '</select></label><button class="nr-secondary" data-nr-action="status-save" data-person="' + esc(state.person ? state.person.id : "") + '">حفظ الحالة</button></div>';
    return statusHtml;
  }

  // Add person-level final status controls when an administrator opens a person record.
  const originalRenderPersonReview = renderPersonReview;
  // Wrapped below after initial declarations so all state and functions remain private.
  function renderPersonReviewWithAdmin(message) {
    originalRenderPersonReview(message);
    if (isAdmin()) {
      const fieldSection = $(".nr-field-section");
      if (fieldSection) fieldSection.insertAdjacentHTML("beforeend", injectStatusSelector());
      const current = state.dashboardStatuses.get(String(state.person.id));
      const select = $("#nrStatusSelect");
      if (select) select.value = current && current.status ? current.status : "unreviewed";
    }
  }

  // Replace render reference for callers while keeping the original rendering implementation.
  renderPersonReview = renderPersonReviewWithAdmin;

  mountButtons();
  installReviewActionButton();
  installAuthListener();
  window.fazaraNameReview = {
    openPerson,
    openDashboard,
    get ready() { return true; }
  };
})();