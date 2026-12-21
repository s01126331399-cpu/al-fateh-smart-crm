(() => {
  "use strict";
  const EDIT_SELECTOR = [
    "[data-edit]", "[data-del]",
    "[data-open-add-menu]", "[data-add-under]", "[data-inline-open-add]",
    "[data-inline-edit]", "[data-inline-add]", "#fabAddPerson", "#btnAddPersonTop",
    "#bulkSeedBtn", "#btnClearLogs"
  ].join(",");
  const canEdit = () => typeof window.fazaraCanEditTree === "function" && window.fazaraCanEditTree();
  const openLogin = () => {
    if (typeof window.fazaraOpenLogin === "function") window.fazaraOpenLogin();
    else {
      const authBtn = document.getElementById("reviewAuthBtn");
      if (authBtn) authBtn.click();
      else alert("تعديل شجرة النسب متاح للمسؤول المعتمد فقط.");
    }
  };
  const block = event => {
    if (canEdit()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const control = target.closest(EDIT_SELECTOR);
    const form = target.closest("#personForm, .smart-inline-add-form, #inlineEditForm, #inlineAddForm");
    if (!control && !form) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    openLogin();
  };
  document.addEventListener("click", block, true);
  document.addEventListener("submit", block, true);
  document.addEventListener("change", event => {
    if (canEdit()) return;
    if (event.target && event.target.id === "importJsonInput") {
      event.preventDefault();
      event.stopPropagation();
      openLogin();
      event.target.value = "";
    }
  }, true);

  const style = document.createElement("style");
  style.textContent = `
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-edit],
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-del],
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-inline-open-add],
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-open-add-menu],
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-add-under],
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-inline-edit],
    body:not(.fazara-edit-authenticated) .smart-card-actions [data-inline-add],
    body:not(.fazara-edit-authenticated) .smart-card-actions:not(:has([data-review-person])),
    body:not(.fazara-edit-authenticated) #fabAddPerson,
    body:not(.fazara-edit-authenticated) #btnAddPersonTop,
    body:not(.fazara-edit-authenticated) #bulkSeedBtn,
    body:not(.fazara-edit-authenticated) #btnClearLogs,
    body:not(.fazara-edit-authenticated) #btnExportCsv,
    body:not(.fazara-edit-authenticated) #privacyMigrationBtn,
    body:not(.fazara-edit-authenticated) label[for="importJsonInput"] { display:none !important; }
    #fazaraReadOnlyNotice{margin:10px auto;padding:10px 14px;max-width:980px;border:1px solid #f1d28a;border-radius:12px;background:#fff8e7;color:#7b4a09;font-size:13px;font-weight:700;text-align:center}
    body.fazara-edit-authenticated #fazaraReadOnlyNotice{display:none!important}
  `;
  document.head.appendChild(style);
  const notice = document.createElement("div");
  notice.id = "fazaraReadOnlyNotice";
  notice.textContent = "🔒 عرض الشجرة والبحث متاحان للجميع. تقييم الأسماء وطلبات التصحيح بعد توثيق رقم الموبايل. تعديل بيانات النسب للمسؤول المعتمد فقط.";
  const main = document.querySelector("main.container");
  if (main) main.parentNode.insertBefore(notice, main);
  const sync = () => document.body.classList.toggle("fazara-edit-authenticated", canEdit());
  window.addEventListener("fazara-auth-state", sync);
  document.addEventListener("DOMContentLoaded", sync);
  sync();
})();
