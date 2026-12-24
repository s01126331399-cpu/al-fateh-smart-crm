/* نظام تقييم وتوثيق الأسماء — يعتمد Firebase Auth + Firestore + Storage */
import { initializeApp, getApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc,
  query, where, serverTimestamp, writeBatch, deleteField,
  onSnapshot, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, onAuthStateChanged, RecaptchaVerifier, signInWithPhoneNumber, signInWithPopup, GoogleAuthProvider, signOut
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
    memberAddRequests: "fazara_member_add_requests",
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

  let stopLogsListener = null;
  let stopAuditListener = null;

  function stopPrivateActivityListeners() {
    if (stopLogsListener) stopLogsListener();
    if (stopAuditListener) stopAuditListener();
    stopLogsListener = null;
    stopAuditListener = null;
  }

  function startPrivateActivityListeners() {
    stopPrivateActivityListeners();
    if (!isAdmin()) {
      if (typeof window.applyRemoteLogs === "function") window.applyRemoteLogs([]);
      if (typeof window.applyAuditEvents === "function") window.applyAuditEvents([]);
      return;
    }
    stopLogsListener = onSnapshot(
      query(collection(db, "fazara_logs"), orderBy("ts", "desc"), limit(200)),
      snap => {
        if (typeof window.applyRemoteLogs === "function") {
          window.applyRemoteLogs(snap.docs.map(item => ({ id: item.id, ...item.data() })));
        }
      },
      error => console.warn("تعذر تحميل سجل التعديلات للمراجعين:", error)
    );
    stopAuditListener = onSnapshot(
      query(collection(db, "fazara_audit_events"), orderBy("ts", "desc"), limit(500)),
      snap => {
        if (typeof window.applyAuditEvents === "function") {
          window.applyAuditEvents(snap.docs.map(item => ({ id: item.id, ...item.data() })));
        }
      },
      error => console.warn("تعذر تحميل سجل التدقيق للمراجعين:", error)
    );
  }

  let recaptchaVerifier = null;
  let phoneConfirmation = null;
  let pendingPhoneFlow = null;
  let pendingVerifiedUser = null;
  let registrationDraft = null;
  let entrySelection = null;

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
    dashboardAddRequests: [],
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
  const isVerifiedUser = () => !!state.user && !!state.profile && ((!!state.user.phoneNumber && state.profile.phoneVerified === true && state.profile.phoneNumber === state.user.phoneNumber) || (state.user.emailVerified === true && state.profile.googleVerified === true && state.profile.email === state.user.email));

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
      actorName: state.profile.displayName,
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
    clearRecaptchaVerifier();
    const overlay = $("#nameReviewOverlay");
    if (overlay) overlay.classList.add("hidden");
    document.body.classList.remove("nr-lock-scroll");
    state.dashboardMode = false;
  }

  function normalizeArabicName(value) {
    return String(value || "")
      .normalize("NFKC")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/[ـ]/g, "")
      .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function normalizePhoneInput(value) {
    const raw = String(value || "").trim();
    if (!raw) throw new Error("رقم الموبايل مطلوب. اختر كود الدولة واكتب رقمك.");

    let phone = raw.replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
      .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
      .replace(/[\s().-]/g, "");
    if (phone.startsWith("00")) phone = "+" + phone.slice(2);
    if (/^01[0125]\d{8}$/.test(phone)) phone = "+20" + phone.slice(1);
    else if (/^20(10|11|12|15)\d{8}$/.test(phone)) phone = "+" + phone;
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      throw new Error("رقم الموبايل غير صالح. استخدم كود الدولة الصحيح والرقم كاملًا.");
    }
    if (phone.startsWith("+20") && !/^\+20(10|11|12|15)\d{8}$/.test(phone)) {
      throw new Error("رقم الموبايل المصري غير صالح. يجب أن يتكون من كود مصر +20 ثم رقم محمول صحيح من 10 أرقام.");
    }
    return phone;
  }

  function clearRecaptchaVerifier() {
    if (!recaptchaVerifier) return;
    try { recaptchaVerifier.clear(); } catch (error) {}
    recaptchaVerifier = null;
  }

  function treeMatches(queryText) {
    const q = normalizeArabicName(queryText);
    if (q.length < 2) return [];
    return readMembers().map(person => {
      const context = getPersonContext(person.id);
      const path = context ? context.values.lineage : person.name;
      const haystack = normalizeArabicName(String(person.name || "") + " " + path);
      const exact = normalizeArabicName(person.name) === q;
      const score = exact ? 100 : haystack.includes(q) ? 50 : 0;
      return { person, path, score };
    }).filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score || String(a.person.name).localeCompare(String(b.person.name), "ar"))
      .slice(0, 15);
  }

  function renderMapMatches(queryText) {
    const box = $("#nrMapResults");
    if (!box) return;
    const matches = treeMatches(queryText);
    if (normalizeArabicName(queryText).length < 2) {
      box.innerHTML = '<div class="nr-muted">اكتب اسمًا من الخريطة للبحث عن الشخص أو الأب.</div>';
      return;
    }
    box.innerHTML = matches.length
      ? matches.map(item =>
          '<button type="button" class="nr-map-option" data-nr-action="map-select" data-person="' + esc(item.person.id) + '">' +
            '<b>' + esc(item.person.name) + '</b><small>' + esc(item.path) + '</small>' +
          '</button>'
        ).join("")
      : '<div class="nr-muted">لم يظهر تطابق. جرّب اسمًا آخر كما هو مكتوب في الخريطة.</div>';
  }

  function makeEntryRegistrationDraft(selection, phone = "") {
    if (!selection || !selection.personId) return null;
    const target = getPerson(selection.personId);
    if (!target) return null;
    const linkMode = selection.linkMode === "father" ? "father" : "self";
    return { phone, fullName: String(selection.fullName || ""), linkMode,
      mappedPersonId: String(target.id), mappedPersonName: String(target.name || ""),
      treePersonId: String(target.id), fatherPersonId: linkMode === "father" ? String(target.id) : "" };
  }

  function updateMapSelection(personId) {
    const target = getPerson(personId);
    const form = $("#nrAuthForm");
    const selected = $("#nrMapSelected");
    if (!form || !selected || !target) return;
    form.dataset.mapSelected = String(target.id);
    const context = getPersonContext(target.id);
    selected.innerHTML =
      '<div class="nr-selected-map"><span>تم اختيار سجل من الخريطة</span><b>' + esc(target.name) + '</b><small>' +
      esc(context ? context.values.lineage : target.id) + '</small></div>';
    const results = $("#nrMapResults");
    if (results) results.innerHTML = "";
  }

  function validateRegistrationDraft(form, phone) {
    const data = new FormData(form);
    const fullName = String(data.get("fullName") || "").trim().replace(/\s+/g, " ");
    const nameParts = fullName.split(" ").filter(Boolean);
    if (![4, 5].includes(nameParts.length)) {
      throw new Error("يجب كتابة الاسم كاملًا من أربعة أو خمسة أسماء، وبين كل اسم والآخر مسافة.");
    }
    if (!$('input[name="nameConfirmed"]', form).checked) {
      throw new Error("يجب تأكيد أن الاسم الرباعي أو الخماسي صحيح ويخصك.");
    }
    const linkMode = String(data.get("linkMode") || "self");
    const mappedPersonId = String(form.dataset.mapSelected || "");
    const mappedPerson = mappedPersonId ? getPerson(mappedPersonId) : null;
    if (!mappedPerson) {
      throw new Error("ابحث عن اسمك الموجود في الخريطة أو اسم والدك، ثم اختر السجل الصحيح من النتائج.");
    }
    const mappedName = normalizeArabicName(mappedPerson.name);
    const relevantName = normalizeArabicName(
      linkMode === "father" ? nameParts.slice(1).join(" ") : nameParts.join(" ")
    );
    if (!mappedName || !relevantName.startsWith(mappedName)) {
      throw new Error(linkMode === "father"
        ? "اسم الأب المختار لا يطابق الاسم الثاني في الاسم الرباعي أو الخماسي. راجع الاختيار."
        : "الاسم المختار من الخريطة لا يطابق بداية اسمك الكامل. راجع الاختيار.");
    }
    return {
      phone,
      displayName: fullName,
      fullName,
      nameParts,
      linkMode,
      mappedPersonId: String(mappedPerson.id),
      mappedPersonName: String(mappedPerson.name),
      treePersonId: String(mappedPerson.id),
      fatherPersonId: linkMode === "father" ? String(mappedPerson.id) : "",
      nameConfirmed: true
    };
  }

  async function requestSmsCode(phone, mode, draft) {
    clearRecaptchaVerifier();
    const button = $("#nrAuthForm button[type=submit]");
    const originalText = button ? button.textContent : "";
    if (button) {
      button.disabled = true;
      button.textContent = "جارٍ تجهيز اختبار الحماية وإرسال الرسالة…";
    }
    try {
      const container = $("#nrRecaptchaContainer");
      if (!container) throw new Error("تعذر تجهيز اختبار الحماية. أغلق النافذة وافتحها مرة أخرى.");
      recaptchaVerifier = new RecaptchaVerifier(auth, container, {
        size: "normal",
        callback: () => {
          const notice = $(".nr-notice");
          if (notice) notice.textContent = "تم اجتياز اختبار الحماية. جارٍ إرسال رمز SMS…";
        },
        "expired-callback": () => {
          const notice = $(".nr-notice");
          if (notice) notice.textContent = "انتهت صلاحية اختبار الحماية. أعد إرسال الرمز.";
        }
      });
      await recaptchaVerifier.render();
      phoneConfirmation = await signInWithPhoneNumber(auth, phone, recaptchaVerifier);
      pendingPhoneFlow = { mode, phone, draft: draft || null };
      clearRecaptchaVerifier();
      renderPhoneCodeStep();
    } catch (error) {
      clearRecaptchaVerifier();
      console.error("تعذر إرسال رمز SMS عبر Firebase:", error);
      authScreen(mode, friendlyError(error), phone);
    } finally {
      const submit = $("#nrAuthForm button[type=submit]");
      if (submit) {
        submit.disabled = false;
        if (submit.textContent === "جارٍ تجهيز اختبار الحماية وإرسال الرسالة…") {
          submit.textContent = originalText || (mode === "register" ? "إرسال رمز التأكيد SMS وإنشاء الحساب" : "إرسال رمز الدخول SMS");
        }
      }
    }
  }

  function renderPhoneCodeStep(message) {
    showModal("تأكيد رقم الموبايل", "تم إرسال رمز سري برسالة SMS إلى " + (pendingPhoneFlow ? pendingPhoneFlow.phone : ""),
      (message ? '<div class="nr-notice">' + esc(message) + '</div>' : '') +
      '<div class="nr-sms-explain"><b>لا تشارك رمز التأكيد مع أي شخص.</b><span>فريق إدارة الشجرة لن يطلب منك الرمز عبر الهاتف أو واتساب.</span></div>' +
      '<form id="nrOtpForm" class="nr-form">' +
        '<label>رمز التأكيد المكوّن من 6 أرقام<input name="code" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required dir="ltr" placeholder="••••••"></label>' +
        '<button type="submit" class="nr-primary">تأكيد الرقم والمتابعة</button>' +
        '<button type="button" class="nr-secondary" data-nr-action="resend-otp">إعادة إرسال الرمز</button>' +
      '</form>' +
      '<p class="nr-muted">قد تتأخر الرسالة قليلًا. لا تطلب عدة رموز متتالية حتى لا يتم تقييد الرقم مؤقتًا.</p>'
    );
    const form = $("#nrOtpForm");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const code = String(new FormData(form).get("code") || "")
        .replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
        .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
        .replace(/\D/g, "");
      if (!/^\d{6}$/.test(code)) {
        renderPhoneCodeStep("اكتب رمز التأكيد المكوّن من 6 أرقام.");
        return;
      }
      const submit = $('button[type="submit"]', form);
      if (submit) {
        submit.disabled = true;
        submit.textContent = "جارٍ التحقق من الرمز…";
      }
      try {
        if (!phoneConfirmation || !pendingPhoneFlow) throw new Error("انتهت جلسة التحقق. اطلب رمزًا جديدًا.");
        const result = await phoneConfirmation.confirm(code);
        const user = result.user;
        await user.reload();
        if (!user.phoneNumber) throw new Error("لم يتم تأكيد رقم الهاتف. أعد المحاولة.");
        pendingVerifiedUser = user;
        await resumeVerifiedPhoneSession();

      } catch (error) {
        if (pendingVerifiedUser && pendingPhoneFlow) renderVerifiedSessionRetry(friendlyError(error));
        else renderPhoneCodeStep(friendlyError(error));
      } finally {
        const button = $("#nrOtpForm button[type=submit]");
        if (button) {
          button.disabled = false;
          button.textContent = "تأكيد الرقم والمتابعة";
        }
      }
    });
  }

  async function resumeVerifiedPhoneSession() {
    const user = pendingVerifiedUser;
    if (!user || !pendingPhoneFlow) throw new Error("انتهت جلسة التحقق. سجّل الدخول واطلب رمزًا جديدًا.");

    if (pendingPhoneFlow.mode === "register") {
      const profileRef = doc(db, COL.users, user.uid);
      const existing = await getDoc(profileRef);
      if (existing.exists()) {
        await signOut(auth);
        state.user = null;
        state.profile = null;
        pendingVerifiedUser = null;
        phoneConfirmation = null;
        pendingPhoneFlow = null;
        registrationDraft = null;
        authScreen("login", "هذا الرقم مسجل بالفعل. استخدم تسجيل الدخول بدل إنشاء حساب جديد.", user.phoneNumber);
        return;
      }
      const draft = pendingPhoneFlow.draft;
      if (!draft) throw new Error("بيانات التسجيل غير مكتملة. ابدأ التسجيل من جديد.");
      const profile = {
        uid: user.uid,
        displayName: draft.displayName,
        fullName: draft.fullName,
        nameParts: draft.nameParts,
        phoneNumber: user.phoneNumber,
        phoneVerified: true,
        linkMode: draft.linkMode,
        mappedPersonId: draft.mappedPersonId,
        mappedPersonName: draft.mappedPersonName,
        treePersonId: draft.treePersonId,
        fatherPersonId: draft.fatherPersonId,
        linkStatus: draft.linkMode === "father" ? "pending_parent_review" : "linked",
        nameConfirmed: true,
        role: "member",
        createdAt: serverTimestamp(),
        createdAtIso: new Date().toISOString()
      };
      await setDoc(profileRef, profile);
      state.user = user;
      state.profile = { ...profile, createdAt: new Date().toISOString() };
      if (draft.linkMode === "father") {
        await setDoc(doc(db, COL.memberAddRequests, user.uid), {
          id: user.uid, requestType: "add_child", proposerUid: user.uid,
          proposerName: draft.displayName, fatherId: draft.fatherPersonId,
          fatherName: draft.mappedPersonName, fullName: draft.fullName,
          childName: draft.fullName, status: "pending",
          createdAt: serverTimestamp(), createdAtIso: new Date().toISOString()
        });
      }
      await auditEvent("phone_account_registered", draft.linkMode === "father"
        ? "تم إنشاء حساب موثق وإرسال طلب إضافة ابن للمراجعة."
        : "تم إنشاء حساب موثق برقم الهاتف وربطه بسجل في الخريطة.")
        .catch(error => console.warn("تعذر تسجيل حدث إنشاء الحساب:", error));
    } else {
      await loadProfile(user);
      if (!state.profile || !state.profile.phoneVerified || state.profile.phoneNumber !== user.phoneNumber) {
        await signOut(auth);
        state.user = null;
        state.profile = null;
        pendingVerifiedUser = null;
        phoneConfirmation = null;
        pendingPhoneFlow = null;
        registrationDraft = makeEntryRegistrationDraft(entrySelection, user.phoneNumber);
        authScreen("register", "هذا الرقم غير مسجل بعد. أكمل اسمك الرباعي أو الخماسي؛ احتفظنا بالسجل الذي اخترته في البداية.", user.phoneNumber);
        return;
      }
    }

    phoneConfirmation = null;
    pendingVerifiedUser = null;
    pendingPhoneFlow = null;
    registrationDraft = null;
    await redirectToOwnTree();
    await loadPrivateMemberDataForCurrentUser();
    startPrivateActivityListeners();
    $("#privacyMigrationBtn")?.classList.toggle("hidden", !isAdmin());
    window.dispatchEvent(new Event("fazara-auth-state"));
  }

  function renderVerifiedSessionRetry(message) {
    showModal("تم تأكيد رقم الموبايل", "نجح رمز SMS، لكن لم يكتمل تحميل أو حفظ ملف الحساب.",
      '<div class="nr-notice">' + esc(message) + '</div>' +
      '<p class="nr-muted">قد تكون صلاحيات قاعدة البيانات غير مكتملة. اطلب من مسؤول الموقع مراجعة إعدادات Firebase؛ لن تحتاج إلى إدخال الرمز مرة ثانية ما دامت جلسة الهاتف قائمة.</p>' +
      '<div class="nr-actions-stack"><button type="button" class="nr-primary" data-nr-action="retry-phone-profile">إعادة المحاولة</button><button type="button" class="nr-secondary" data-nr-action="signout">تسجيل الخروج</button></div>'
    );
  }

  function showPostLoginNotice() {
    const linkedPerson = state.profile && getPerson(state.profile.treePersonId);
    let banner = $("#nrPostLoginNotice");
    if (!banner) {
      banner = document.createElement("section");
      banner.id = "nrPostLoginNotice";
      banner.className = "nr-login-banner no-print";
      const header = $("header");
      if (header) header.insertAdjacentElement("afterend", banner);
      else document.body.prepend(banner);
    }
    banner.innerHTML =
      '<div class="nr-login-banner-content"><div><b>أهلًا بك في شجرتك</b><p>تم فتح فرع ' +
      esc(linkedPerson ? linkedPerson.name : "الحساب المرتبط") +
      '. يمكنك المساهمة في تقييم الأسماء، لكن لا تقيّم إلا ما تعرف صحته أو تملك دليلًا عليه.</p>' +
      '<small>التقييم الخاطئ أو المتعمد قد يضلل أنساب الأسر ويُسجّل باسم حسابك. عند الشك اختر «غير متأكد» ولا تخمّن.</small></div>' +
      '<div class="nr-login-banner-actions"><button type="button" data-nr-action="start-linked-review">ابدأ التقييم</button><button type="button" class="nr-dismiss" data-nr-action="hide-login-notice">إخفاء</button></div></div>';
    banner.classList.remove("hidden");
    const reviewButton = banner.querySelector('[data-nr-action="start-linked-review"]');
    const dismissButton = banner.querySelector('[data-nr-action="hide-login-notice"]');
    if (reviewButton) reviewButton.addEventListener("click", () => handleAction(reviewButton));
    if (dismissButton) dismissButton.addEventListener("click", () => handleAction(dismissButton));
  }

  async function redirectToOwnTree() {
    if (!isVerifiedUser()) {
      authScreen("login", "تحقق من رقم الموبايل أولًا.");
      return;
    }
    if (state.profile.linkMode === "father" && state.profile.linkStatus !== "linked") {
      const rejected = state.profile.linkStatus === "rejected";
      showModal(rejected ? "طلب الإضافة لم يُعتمد" : "طلب إضافة اسمك قيد المراجعة", "تم التحقق من رقم الموبايل وربط طلبك باسم والدك.",
        '<div class="nr-notice">' + (rejected ? "لم يُعتمد طلب الإضافة. تواصل مع مسؤول الشجرة لمعرفة المطلوب." : "استلمنا طلب إضافة «" + esc(state.profile.fullName || state.profile.displayName) + "» ابنًا لـ «" + esc(state.profile.mappedPersonName || "الأب المختار") + "». لن يظهر الاسم في الشجرة إلا بعد مراجعة المسؤول واعتماده.") + '</div>');
      return;
    }
    const personId = state.profile.treePersonId;
    if (!personId || !getPerson(personId)) {
      showModal("تعذر فتح الشجرة المرتبطة", "الحساب موثق بالهاتف، لكن سجل الربط غير موجود حاليًا.",
        '<div class="nr-notice">تواصل مع مسؤول الشجرة لمراجعة ربط حسابك بالشخص أو الأب المختار.</div>');
      return;
    }
    closeModal();
    const opened = typeof window.openTreeAtPerson === "function" && window.openTreeAtPerson(personId);
    if (!opened) {
      showModal("تعذر فتح الشجرة", "", '<div class="nr-notice">لم يتم العثور على سجل الفرد في العرض الحالي. حدّث الصفحة وحاول مرة أخرى.</div>');
      return;
    }
    showPostLoginNotice();
  }

  function authScreen(mode, message, phonePrefill) {
    const createMode = mode === "register";
    if (!createMode) registrationDraft = null;
    const formPhone = phonePrefill || (registrationDraft && registrationDraft.phone) || "";
    showModal(createMode ? "إنشاء حساب برقم الموبايل" : "تسجيل الدخول بالموبايل",
      createMode ? "اربط الحساب باسمك الموجود في الخريطة أو باسم والدك." : "الدخول يتم برمز سري يصل إلى رقم موبايلك برسالة SMS.",
      '<div class="nr-auth-switch">' +
        '<button type="button" class="' + (!createMode ? "active" : "") + '" data-nr-action="auth-mode" data-mode="login">تسجيل الدخول</button>' +
        '<button type="button" class="' + (createMode ? "active" : "") + '" data-nr-action="auth-mode" data-mode="register">حساب جديد</button>' +
      '</div>' +
      (message ? '<div class="nr-notice">' + esc(message) + '</div>' : '') +
      '<button type="button" class="nr-primary nr-google-login" data-nr-action="google-signin">الدخول باستخدام Google</button><p class="nr-muted">تسجيل Google مجاني ولا يستهلك رسائل SMS. بعد الدخول يلزم ربط حسابك باسم موجود في الشجرة.</p>' +
      '<form id="nrAuthForm" class="nr-form" novalidate>' +
        (createMode ?
          '<label>الاسم الرباعي أو الخماسي بالكامل<input name="fullName" required maxlength="150" autocomplete="name" value="' + esc(registrationDraft ? registrationDraft.fullName : "") + '" placeholder="مثال: محمد أحمد سليمان رمضان"></label>' +
          '<div class="nr-name-warning"><b>تأكيد صحة الاسم</b><span>اكتب اسمك من 4 أو 5 أسماء كما تعرفه بدقة. لا تستخدم اسمًا مختصرًا أو اسم شخص آخر.</span></div>' +
          '<label>طريقة ربطك بالخريطة<select name="linkMode" id="nrLinkMode"><option value="self" ' + (registrationDraft && registrationDraft.linkMode === "self" ? "selected" : "") + '>اسمي موجود في الخريطة</option><option value="father" ' + (registrationDraft && registrationDraft.linkMode === "father" ? "selected" : "") + '>اسم والدي موجود في الخريطة</option></select></label>' +
          '<label id="nrMapSearchLabel">ابحث عن اسمك في الخريطة<input id="nrMapSearch" type="search" autocomplete="off" placeholder="اكتب الاسم كما يظهر في الشجرة"></label>' +
          '<div id="nrMapResults" class="nr-map-results"></div><div id="nrMapSelected"></div>' +
          '<label class="nr-confirm-name"><input type="checkbox" name="nameConfirmed" required><span>أؤكد أن الاسم المكتوب رباعي أو خماسي صحيح ويخصني، وأن اختياري من الخريطة أو اسم والدي صحيح.</span></label>' +
          '<div class="nr-name-warning nr-name-warning-strong"><b>تنبيه مهم</b><span>ربط الحساب باسم أو أب في الخريطة لا يُعد وحده إثباتًا للنسب. قد يطلب المشرف مستندًا أو مراجعة إضافية، ولا يجوز استخدام بيانات شخص آخر.</span></div>'
          : '') +
        '<label>رقم الموبايل<input name="phone" type="tel" required autocomplete="tel" inputmode="tel" placeholder="01012345678 أو +966..." value="' + esc(formPhone) + '" dir="ltr"></label>' +
        '<div id="nrRecaptchaContainer" class="nr-recaptcha"></div>' +
        '<button class="nr-primary" type="submit">' + (createMode ? "إرسال رمز التأكيد SMS وإنشاء الحساب" : "إرسال رمز الدخول SMS") + '</button>' +
      '</form>' +
      '<p class="nr-muted">لن نطلب منك كلمة مرور. رمز الرسالة سري ويخصك وحدك، ولا تشاركه مع أي شخص.</p>'
    );
    const form = $("#nrAuthForm");
    if (!form) return;
    const mapSearch = $("#nrMapSearch");
    if (mapSearch) {
      if (registrationDraft && registrationDraft.mappedPersonId) {
        updateMapSelection(registrationDraft.mappedPersonId);
      }
      mapSearch.addEventListener("input", () => renderMapMatches(mapSearch.value));
      $("#nrLinkMode").addEventListener("change", () => {
        form.dataset.mapSelected = "";
        const selected = $("#nrMapSelected");
        if (selected) selected.innerHTML = "";
        const label = $("#nrMapSearchLabel");
        const modeValue = $("#nrLinkMode").value;
        label.firstChild.textContent = modeValue === "father" ? "ابحث عن اسم والدك في الخريطة" : "ابحث عن اسمك في الخريطة";
        mapSearch.placeholder = modeValue === "father" ? "اكتب اسم الأب كما يظهر في الشجرة" : "اكتب الاسم كما يظهر في الشجرة";
        renderMapMatches(mapSearch.value);
      });
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const submit = $("button[type=submit]", form);
      if (submit) submit.disabled = true;
      try {
        const data = new FormData(form);
        const phone = normalizePhoneInput(data.get("phone"));
        let draft = null;
        if (createMode) {
          draft = validateRegistrationDraft(form, phone);
          registrationDraft = draft;
        }
        await requestSmsCode(phone, createMode ? "register" : "login", draft);
      } catch (error) {
        const messageText = friendlyError(error);
        const notice = $(".nr-notice");
        if (notice) notice.textContent = messageText;
        else authScreen(createMode ? "register" : "login", messageText, form.elements.phone.value);
      } finally {
        const currentSubmit = $("#nrAuthForm button[type=submit]");
        if (currentSubmit) currentSubmit.disabled = false;
      }
    });
  }
  function friendlyError(error) {
    const code = error && error.code ? error.code : "";
    if (code === "auth/invalid-phone-number") return "رقم الموبايل غير صحيح. راجع كود الدولة والرقم.";
    if (code === "auth/too-many-requests" || code === "auth/quota-exceeded") return "تم طلب رموز كثيرة لهذا الرقم أو المشروع. انتظر قبل المحاولة مرة أخرى.";
    if (code === "auth/captcha-check-failed") return "فشل اختبار الحماية. حدّث الصفحة وأعد المحاولة.";
    if (code === "auth/invalid-verification-code") return "رمز التأكيد غير صحيح. راجع الرسالة وحاول مرة أخرى.";
    if (code === "auth/code-expired" || code === "auth/session-expired") return "انتهت صلاحية الرمز. اطلب رمزًا جديدًا.";
    if (code === "auth/operation-not-allowed") return "تسجيل الدخول برقم الهاتف غير مفعّل في Firebase Authentication بعد.";
    if (code === "auth/missing-phone-number") return "اكتب رقم الموبايل أولًا.";
    if (code === "auth/invalid-app-credential") return "فشل التحقق من الموقع. تأكد من إضافة نطاق الموقع إلى Authorized domains في Firebase.";
    if (code === "permission-denied" || code === "firestore/permission-denied") return "تعذر تنفيذ العملية بسبب صلاحيات قاعدة البيانات. تواصل مع مسؤول الموقع لمراجعة الصلاحيات.";
    if (code === "auth/network-request-failed") return "تعذر الاتصال بالإنترنت أو بخدمة التحقق. افحص الاتصال ثم حاول مرة أخرى.";
    if (code === "auth/app-not-authorized") return "هذا النطاق غير معتمد لتسجيل الدخول. تواصل مع مسؤول الموقع.";
    if (code === "auth/internal-error") return "حدث خطأ مؤقت أثناء إرسال الرمز. أعد المحاولة بعد قليل.";
    if (code === "storage/unauthorized") return "ليس لديك إذن للوصول إلى هذا الملف. راجع صلاحيات Firebase Storage.";
    if (code) return "تعذر إكمال التحقق بسبب خطأ من خدمة Firebase. حدّث الصفحة أو أعد المحاولة، وإذا تكرر الخطأ تواصل مع مسؤول الموقع.";
    return error && error.message ? error.message : "حدث خطأ غير متوقع. حاول مرة أخرى.";
  }

  async function loadProfile(user) {
    state.user = user;
    state.profile = null;
    if (!user) return;
    const snap = await getDoc(doc(db, COL.users, user.uid));
    if (snap.exists()) {
      const profile = snap.data();
      if ((user.phoneNumber && profile.phoneVerified === true && profile.phoneNumber === user.phoneNumber) || (user.emailVerified === true && profile.googleVerified === true && profile.email === user.email)) {
        state.profile = profile;
      }
    }
  }

  async function loadPrivateMemberDataForCurrentUser() {
    if (!isAdmin()) {
      if (typeof window.clearPrivateMemberData === "function") window.clearPrivateMemberData();
      return;
    }
    try {
      const snap = await getDocs(collection(db, "fazara_member_private"));
      const records = snap.docs.map(item => ({ id: item.id, ...item.data() }));
      if (typeof window.applyPrivateMemberData === "function") window.applyPrivateMemberData(records);
    } catch (error) {
      console.warn("تعذر تحميل دليل الاتصال الخاص:", error);
      if (typeof window.clearPrivateMemberData === "function") window.clearPrivateMemberData();
    }
  }
  async function runPrivacyMigration() {
    if (!isAdmin()) throw new Error("أداة نقل البيانات متاحة للمسؤول المعتمد فقط.");

    const snap = await getDocs(collection(db, "fazara_members"));
    const docs = snap.docs;
    const publicKeys = ["id", "name", "parentId", "role"];

    // Download a local backup before moving or removing any fields.
    const backup = {
      projectId: FIREBASE_CONFIG.projectId,
      createdAt: new Date().toISOString(),
      collection: "fazara_members",
      records: docs.map(item => ({ id: item.id, ...item.data() }))
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "fazara-private-migration-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);

    let migrated = 0;
    for (let offset = 0; offset < docs.length; offset += 200) {
      const batch = writeBatch(db);
      const portion = docs.slice(offset, offset + 200);

      portion.forEach(item => {
        const data = item.data();
        const privateRecord = { id: item.id };
        const fieldsToRemove = {};

        Object.entries(data).forEach(([key, value]) => {
          if (!publicKeys.includes(key)) {
            privateRecord[key] = value;
            fieldsToRemove[key] = deleteField();
          }
        });

        batch.set(doc(db, "fazara_member_private", item.id), privateRecord, { merge: true });
        if (Object.keys(fieldsToRemove).length) batch.update(item.ref, fieldsToRemove);
      });

      await batch.commit();
      migrated += portion.length;
    }

    const verify = await getDocs(collection(db, "fazara_members"));
    const unsafe = verify.docs.filter(item =>
      Object.keys(item.data()).some(key => !publicKeys.includes(key))
    );
    if (unsafe.length) {
      throw new Error("تم نقل البيانات، لكن بقيت حقول إضافية في " + unsafe.length + " سجلًا. لم نعتبر النقل مكتملًا.");
    }

    const privateSnap = await getDocs(collection(db, "fazara_member_private"));
    const records = privateSnap.docs.map(item => ({ id: item.id, ...item.data() }));
    if (typeof window.applyPrivateMemberData === "function") window.applyPrivateMemberData(records);
    return { migrated, privateCount: records.length };
  }

  async function showUserHome() {
    if (!isVerifiedUser()) {
      authScreen("login", "سجّل الدخول برقم موبايل موثّق أو بحساب Google موثّق ومرتبط بالشجرة.");
      return;
    }
    if (state.profile.linkMode === "father" && state.profile.linkStatus !== "linked") {
      const rejected = state.profile.linkStatus === "rejected";
      showModal(rejected ? "طلب الإضافة لم يُعتمد" : "طلبك قيد المراجعة", "رقم الموبايل موثق، ولكن الاسم لم يُضف للشجرة بعد.",
        '<div class="nr-notice">' + (rejected ? "تواصل مع المسؤول لمعرفة سبب عدم اعتماد الطلب." : "اسمك واسم والدك المختار محفوظان في طلب الإضافة، وينتظران مراجعة المسؤول.") + '</div><div class="nr-actions-stack"><button class="nr-secondary" data-nr-action="signout">تسجيل الخروج</button></div>');
      return;
    }
    showModal("حسابك في شجرة فزارة", "تم التحقق من حسابك وربطه بسجل في الخريطة.",
      '<div class="nr-user-card"><div><b>' + esc(state.profile.displayName || "عضو") + '</b><span dir="auto">' + esc(state.profile.phoneNumber || state.profile.email || "بيانات الاتصال غير متاحة") + '</span></div><span class="nr-role">' + esc(roleTitle(state.profile.role)) + '</span></div>' +
      '<div class="nr-actions-stack">' +
        '<button class="nr-primary" data-nr-action="go-own-tree">افتح شجرتي</button>' +
        (isReviewer() ? '<button class="nr-secondary" data-nr-action="dashboard">لوحة المراجعة والإشراف</button>' : '') +
        '<button class="nr-secondary" data-nr-action="signout">تسجيل الخروج</button>' +
      '</div>' +
      '<p class="nr-muted">رمز SMS يؤكد السيطرة على رقم الهاتف فقط، ولا يثبت صحة النسب أو الاسم. يجب أن يكون أي تقييم مبنيًا على معرفة حقيقية أو دليل.</p>'
    );
  }

  async function requireAuth() {
    if (!state.user) {
      authScreen("login", "سجّل الدخول برقم الموبايل ورسالة التأكيد.");
      return false;
    }
    await state.user.reload();
    if (!state.user.phoneNumber && !(state.user.emailVerified === true && state.profile && state.profile.googleVerified === true)) {
      authScreen("login", "سجّل الدخول بحساب Google موثّق أو برقم هاتف.");
      return false;
    }
    if (!state.profile) await loadProfile(state.user);
    if (!isVerifiedUser()) {
      authScreen("login", "الحساب غير مربوط بسجل موثّق في الشجرة. استخدم التسجيل واربط اسمك أو اسم والدك.");
      return false;
    }
    if (state.profile.linkMode === "father" && state.profile.linkStatus !== "linked") {
      showModal("انتظر اعتماد طلب الإضافة", "", '<div class="nr-notice">طلب إضافة اسمك كابن للأب المختار لم يُعتمد بعد. لن تتمكن من تقييم بيانات شخص آخر قبل إنشاء سجلك الخاص واعتماده.</div>');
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
        '<div class="nr-integrity-warning"><b>مسؤولية التقييم</b><span>لا تختَر «صحيح» أو «غير صحيح» بالتخمين أو المجاملة. قيّم فقط ما تعرفه أو تستطيع دعمه بدليل. التقييم الخاطئ قد يضلل نسب عائلة كاملة، وكل تقييم مرتبط بحسابك.</span></div>' +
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
      reviewerName: state.profile.displayName,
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
        ownerName: state.profile.displayName,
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
      const [reviewsSnap, correctionsSnap, statusesSnap, addRequestsSnap] = await Promise.all([
        getDocs(collection(db, COL.reviews)),
        getDocs(collection(db, COL.corrections)),
        getDocs(collection(db, COL.statuses)),
        getDocs(collection(db, COL.memberAddRequests))
      ]);
      const reviews = reviewsSnap.docs.map(item => item.data());
      const corrections = correctionsSnap.docs.map(item => ({ id: item.id, ...item.data() }));
      state.dashboardCorrections = corrections;
      state.dashboardAddRequests = addRequestsSnap.docs.map(item => ({ id: item.id, ...item.data() }));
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
    const pendingAddRequests = state.dashboardAddRequests.filter(item => item.status === "pending");
    const stats = {
      people: state.dashboardRows.length,
      evaluated: state.dashboardRows.filter(row => row.counts.total > 0).length,
      disputed: state.dashboardRows.filter(row => row.counts.incorrect > 0).length,
      pending: pending.length + pendingAddRequests.length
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
    const addRequestList = pendingAddRequests.map(item =>
      '<div class="nr-correction-row"><div><b>طلب إضافة ابن: ' + esc(item.fullName || item.childName || "اسم جديد") + '</b><small>الأب المختار: ' + esc(item.fatherName || item.fatherId) + '</small><p>مقدم الطلب: <strong>' + esc(item.proposerName || "عضو") + '</strong></p></div>' +
      (isAdmin() ? '<div class="nr-correction-actions"><button data-nr-action="member-add-accept" data-request="' + esc(item.id) + '" class="nr-approve">إضافة واعتماد</button><button data-nr-action="member-add-reject" data-request="' + esc(item.id) + '" class="nr-reject">رفض</button></div>' : '<span class="nr-muted">بانتظار المسؤول</span>') + '</div>'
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
      '<section class="nr-pending-section"><h3>طلبات إضافة الأبناء</h3>' + (addRequestList || '<p class="nr-muted">لا توجد طلبات إضافة أبناء معلقة.</p>') + '</section>' +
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
      reviewedByName: state.profile.displayName,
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
      reviewedByName: state.profile.displayName,
      reviewedAt: serverTimestamp(),
      reviewedAtIso: new Date().toISOString()
    });
    await auditEvent("correction_" + decision, "تم " + (decision === "accepted" ? "اعتماد" : "رفض") + " طلب تصحيح " + fieldTitle(item.fieldKey));
    await openDashboard();
  }

  async function handleMemberAddRequest(requestId, decision) {
    if (!isAdmin()) return;
    const item = state.dashboardAddRequests.find(request => request.id === requestId);
    if (!item) return;
    if (decision === "approved") {
      if (typeof window.addApprovedTreeChild !== "function") throw new Error("أداة إضافة الابن غير جاهزة.");
      const added = await window.addApprovedTreeChild(item.fatherId, item.fullName || item.childName);
      if (!added || !added.added || !added.id) throw new Error((added && added.message) || "تعذر إضافة الابن.");
      await updateDoc(doc(db, COL.users, item.proposerUid), {
        treePersonId: String(added.id), mappedPersonId: String(added.id),
        mappedPersonName: String(item.fullName || item.childName), linkMode: "self",
        linkStatus: "linked", fatherPersonId: String(item.fatherId),
        linkedMemberId: String(added.id), updatedAt: serverTimestamp()
      });
      await updateDoc(doc(db, COL.memberAddRequests, requestId), {
        status: "approved", approvedMemberId: String(added.id),
        reviewedByUid: state.user.uid, reviewedByName: state.profile.displayName,
        reviewedAt: serverTimestamp(), reviewedAtIso: new Date().toISOString()
      });
      await auditEvent("member_add_approved", "تم اعتماد إضافة ابن وربط الحساب بسجله الجديد.");
    } else {
      await updateDoc(doc(db, COL.memberAddRequests, requestId), {
        status: "rejected", reviewedByUid: state.user.uid,
        reviewedByName: state.profile.displayName, reviewedAt: serverTimestamp(),
        reviewedAtIso: new Date().toISOString()
      });
      await updateDoc(doc(db, COL.users, item.proposerUid), { linkStatus: "rejected", updatedAt: serverTimestamp() });
      await auditEvent("member_add_rejected", "تم رفض طلب إضافة ابن إلى الشجرة.");
    }
    await openDashboard();
  }

  async function handleAction(button) {
    const action = button.dataset.nrAction;
    if (action === "google-signin") {
      try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        const result = await signInWithPopup(auth, provider);
        const user = result.user;
        if (!user.email || !user.emailVerified) throw new Error("يجب استخدام حساب Google ببريد إلكتروني موثّق.");
        const profileRef = doc(db, COL.users, user.uid);
        const existing = await getDoc(profileRef);
        if (!existing.exists()) {
          if (!entrySelection || !entrySelection.personId || !getPerson(entrySelection.personId)) {
            await signOut(auth);
            state.user = null;
            state.profile = null;
            showModal("اختار اسمك من الشجرة أولًا", "", '<div class="nr-notice">حساب Google جديد يحتاج إلى اختيار اسمك الموجود في الخريطة أو اسم والدك من بوابة الموقع قبل إنشاء ملف العضو.</div>');
            return;
          }
          const person = getPerson(entrySelection.personId);
          if (!person) throw new Error("الاسم المختار لم يعد موجودًا في الشجرة. حدّث الصفحة وأعد الاختيار.");
          const profile = { uid: user.uid, displayName: user.displayName || person.name, fullName: user.displayName || person.name, email: user.email, googleVerified: true, phoneVerified: false, linkMode: "self", mappedPersonId: String(person.id), mappedPersonName: String(person.name), treePersonId: String(person.id), fatherPersonId: "", linkStatus: "linked", nameConfirmed: true, role: "member", authProvider: "google", createdAt: serverTimestamp(), createdAtIso: new Date().toISOString() };
          await setDoc(profileRef, profile);
        }
        await loadProfile(user);
        if (!state.profile) throw new Error("تم تسجيل Google لكن تعذر تحميل ملف العضو. راجع صلاحيات Firestore.");
        await redirectToOwnTree();
        await loadPrivateMemberDataForCurrentUser();
        startPrivateActivityListeners();
        window.dispatchEvent(new Event("fazara-auth-state"));
      } catch (error) {
        console.error("Google sign-in failed:", error);
        authScreen("login", friendlyError(error));
      }
    } else if (action === "auth-mode") {
      if (button.dataset.mode === "register" && entrySelection) registrationDraft = makeEntryRegistrationDraft(entrySelection);
      authScreen(button.dataset.mode === "register" ? "register" : "login");
    } else if (action === "map-select") {
      updateMapSelection(button.dataset.person);
    } else if (action === "resend-otp") {
      if (pendingPhoneFlow) {
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = "جارٍ إعادة إرسال الرمز…";
        try {
          await requestSmsCode(pendingPhoneFlow.phone, pendingPhoneFlow.mode, pendingPhoneFlow.draft);
        } catch (error) {
          renderPhoneCodeStep(friendlyError(error));
        } finally {
          if (button.isConnected) {
            button.disabled = false;
            button.textContent = originalText;
          }
        }
      }
    } else if (action === "retry-phone-profile") {
      try {
        await resumeVerifiedPhoneSession();
      } catch (error) {
        renderVerifiedSessionRetry(friendlyError(error));
      }
    } else if (action === "go-own-tree") {
      await redirectToOwnTree();
    } else if (action === "start-linked-review") {
      if (state.profile && state.profile.treePersonId) await openPerson(state.profile.treePersonId, "name");
    } else if (action === "hide-login-notice") {
      $("#nrPostLoginNotice")?.classList.add("hidden");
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
      catch (error) { showModal("تعذر اعتماد الطلب", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "correction-reject") {
      try { await handleCorrection(button.dataset.correction, "rejected"); }
      catch (error) { showModal("تعذر رفض الطلب", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "member-add-accept") {
      try { await handleMemberAddRequest(button.dataset.request, "approved"); }
      catch (error) { showModal("تعذر اعتماد إضافة الابن", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "member-add-reject") {
      try { await handleMemberAddRequest(button.dataset.request, "rejected"); }
      catch (error) { showModal("تعذر رفض طلب الإضافة", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "status-save") {
      try { await changePersonStatus(button.dataset.person); }
      catch (error) { showModal("تعذر حفظ الحالة", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div>'); }
    } else if (action === "signout") {
      clearRecaptchaVerifier();
      await signOut(auth);
      state.profile = null;
      state.user = null;
      pendingVerifiedUser = null;
      pendingPhoneFlow = null;
      phoneConfirmation = null;
      registrationDraft = null;
      $("#nrPostLoginNotice")?.classList.add("hidden");
      authScreen("login", "تم تسجيل الخروج.");
    }
  }

  function mountButtons() {
    const profileButton = $("#openProfileBtn");
    if (profileButton && !profileButton.dataset.profileBound) {
      profileButton.dataset.profileBound = "true";
      profileButton.addEventListener("click", async () => {
        profileButton.disabled = true;
        try {
          const currentUser = auth.currentUser || state.user;
          if (currentUser && !state.profile) await loadProfile(currentUser);
          if (currentUser && state.profile) {
            await showUserHome();
          } else {
            authScreen("login", currentUser
              ? "هذا الحساب غير مرتبط بملف عضو موثّق. سجّل الدخول بالحساب المرتبط بالشجرة أو ابدأ الربط من بوابة الموقع."
              : "سجّل الدخول بالموبايل لعرض بيانات حسابك، أو اختر اسمك من بوابة الموقع أولًا إذا كانت هذه أول مرة.");
          }
        } catch (error) {
          authScreen("login", friendlyError(error));
        } finally {
          profileButton.disabled = false;
        }
      });
    }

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
    const migrationButton = $("#privacyMigrationBtn");
    if (migrationButton && !migrationButton.dataset.bound) {
      migrationButton.dataset.bound = "true";
      migrationButton.addEventListener("click", async () => {
        if (!isAdmin()) {
          showModal("لا توجد صلاحية", "", '<div class="nr-notice">أداة نقل البيانات متاحة للمسؤول المعتمد فقط.</div>');
          return;
        }
        const approved = confirm(
          "سيتم تنزيل نسخة احتياطية محلية أولًا، ثم نقل كل الحقول غير الخاصة بالنسب إلى مجموعة خاصة وحذفها من سجلات الشجرة العامة. لا تغلق الصفحة حتى تظهر رسالة اكتمال النقل. هل تبدأ؟"
        );
        if (!approved) return;
        migrationButton.disabled = true;
        const oldText = migrationButton.textContent;
        migrationButton.textContent = "جارٍ فصل البيانات…";
        try {
          const result = await runPrivacyMigration();
          showModal(
            "اكتمل فصل البيانات",
            "",
            '<div class="nr-notice">تمت معالجة ' + result.migrated + ' سجلًا. بيانات الاتصال والملاحظات أصبحت في مجموعة خاصة، وتم التحقق من أن سجلات الشجرة العامة تحتوي على بيانات النسب فقط.</div><p class="nr-muted">احتفظ بملف النسخة الاحتياطية الذي تم تنزيله. بعد ذلك يجب نشر قواعد Firestore الجديدة حتى لا تظل المجموعة الخاصة متاحة بالقواعد القديمة.</p>'
          );
        } catch (error) {
          showModal("تعذر إكمال النقل", "", '<div class="nr-notice">' + esc(friendlyError(error)) + '</div><p class="nr-muted">احتفظ بالنسخة الاحتياطية التي نزلت قبل بدء النقل، وأعد المحاولة بعد معالجة الخطأ.</p>');
        } finally {
          migrationButton.disabled = false;
          migrationButton.textContent = oldText;
        }
      });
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
        if (authButton) authButton.textContent = "دخول / Google";
        if (dashboardButton) dashboardButton.classList.add("hidden");
        $("#privacyMigrationBtn")?.classList.add("hidden");
        stopPrivateActivityListeners();
        if (typeof window.applyRemoteLogs === "function") window.applyRemoteLogs([]);
        if (typeof window.applyAuditEvents === "function") window.applyAuditEvents([]);
        if (typeof window.clearPrivateMemberData === "function") window.clearPrivateMemberData();
        window.dispatchEvent(new Event("fazara-auth-state"));
        window.dispatchEvent(new Event("fazara-show-entry-gate"));
        return;
      }
      if (pendingPhoneFlow && pendingPhoneFlow.mode === "register") {
        stopPrivateActivityListeners();
        if (typeof window.clearPrivateMemberData === "function") window.clearPrivateMemberData();
        if (authButton) authButton.textContent = "إكمال إنشاء الحساب";
        if (dashboardButton) dashboardButton.classList.add("hidden");
        $("#privacyMigrationBtn")?.classList.add("hidden");
        return;
      }
      try {
        await loadProfile(user);
      } catch (error) {
        console.warn("تعذر تحميل ملف المراجع:", error);
      }
      if (authButton) authButton.textContent = state.profile ? (state.profile.displayName || "حسابي") : "إكمال ربط الحساب";
      if (dashboardButton) dashboardButton.classList.toggle("hidden", !isReviewer());
      $("#privacyMigrationBtn")?.classList.toggle("hidden", !isAdmin());
      await loadPrivateMemberDataForCurrentUser();
      startPrivateActivityListeners();
      window.dispatchEvent(new Event("fazara-auth-state"));
      if (state.profile && state.profile.linkMode === "father" && state.profile.linkStatus !== "linked") showUserHome();
      else if (state.profile && state.profile.phoneVerified) await redirectToOwnTree();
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

  // Direct edits to the canonical family tree are administrator-only.
  // Regular linked members can still evaluate names and submit correction requests.
  window.fazaraCanEditTree = () => isAdmin();
  window.fazaraIsVerifiedUser = () => isVerifiedUser();
  window.fazaraOpenPhoneLogin = selection => {
    entrySelection = selection && selection.personId ? { ...selection, linkMode: "self" } : null;
    registrationDraft = null;
    authScreen("login", "سجّل رقم الموبايل. لو لم يكن لديك حساب، سنكمل إنشاءه ونحتفظ بالاسم الذي اخترته.");
  };
  window.fazaraStartRegistration = selection => {
    entrySelection = selection && selection.personId ? { ...selection } : null;
    registrationDraft = makeEntryRegistrationDraft(entrySelection);
    if (!registrationDraft) { showModal("اختر اسم الأب أولًا", "", '<div class="nr-notice">ابحث عن اسم الأب وحدد السجل الصحيح أولًا.</div>'); return; }
    authScreen("register", "أكمل اسمك الرباعي أو الخماسي ثم أكّد رقم الموبايل برسالة SMS.");
  };
  window.fazaraOpenLogin = () => {
    if (state.user && state.profile && !isAdmin()) {
      showModal(
        "التعديل تحت إشراف المسؤول",
        "",
        '<div class="nr-notice">حسابك موثّق ويمكنك تقييم الأسماء وتقديم طلبات التصحيح. تعديل بيانات شجرة النسب نفسها متاح للمسؤول المعتمد فقط.</div>'
      );
      return;
    }
    authScreen("login", "يلزم تسجيل الدخول بحساب المسؤول المعتمد لتعديل بيانات الشجرة.");
  };

  mountButtons();
  installReviewActionButton();
  installAuthListener();
  window.fazaraNameReview = {
    openPerson,
    openDashboard,
    get ready() { return true; }
  };
})();
