(function () {
  "use strict";

  const VIEW_KEY = "fazara_saved_tree_view";

  function persistTreeView() {
    const select = document.getElementById("single-tree-view");
    if (!select) return;

    const saved = localStorage.getItem(VIEW_KEY);
    if (saved && Array.from(select.options).some(o => o.value === saved)) {
      if (select.value !== saved) {
        select.value = saved;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    select.addEventListener("change", () => {
      localStorage.setItem(VIEW_KEY, select.value);
    });
  }

  function fixGuestNameInput() {
    const inputs = document.querySelectorAll('input[type="text"], input:not([type])');
    inputs.forEach((input) => {
      if (input.value && input.value.trim() === "زائر") {
        input.value = "";
        input.setAttribute("placeholder", "زائر");
      }
    });
  }

  function addProfileCloseButton() {
    const profileModal = document.getElementById("guide-profile");
    if (!profileModal) return;
    if (profileModal.querySelector(".fazara-modal-close-btn")) return;

    const computedPos = window.getComputedStyle(profileModal).position;
    if (computedPos === "static") {
      profileModal.style.position = "relative";
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fazara-modal-close-btn";
    btn.setAttribute("aria-label", "إغلاق");
    btn.textContent = "×";
    btn.addEventListener("click", () => {
      const skipBtn = Array.from(profileModal.querySelectorAll("button, a")).find(
        (el) => (el.textContent || "").includes("تخطي")
      );
      if (skipBtn) {
        skipBtn.click();
      } else {
        profileModal.style.display = "none";
      }
    });
    profileModal.appendChild(btn);
  }

  function init() {
    persistTreeView();
    fixGuestNameInput();
    addProfileCloseButton();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
