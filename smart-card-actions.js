(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  // Hide the edit/add shortcuts automatically after inactivity.
  const AUTO_HIDE_MS = 1000;
  const ADD_MENU_HIDE_MS = 1000;
  let hideTimer = null;

  const openedCards = () => [...root.querySelectorAll(
    '.person-card.card-actions-open, .person-card.actions-open, .mini-chip.card-actions-open, .mini-chip.actions-open'
  )];

  function closeAll() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = null;
    root.querySelectorAll('.card-actions-open, .actions-open').forEach(card => {
      card.classList.remove('card-actions-open', 'actions-open');
    });
    root.querySelectorAll('.smart-add-menu').forEach(menu => menu.classList.add('hidden'));
  }

  function scheduleHide(delay = AUTO_HIDE_MS) {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(closeAll, delay);
  }

  function keepOpenBriefly() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = null;
  }

  root.addEventListener('click', event => {
    const actionButton = event.target.closest('.smart-card-actions button');
    if (actionButton) {
      // The add menu needs a little extra time so the user can choose child/sibling.
      if (actionButton.hasAttribute('data-open-add-menu')) scheduleHide(ADD_MENU_HIDE_MS);
      else scheduleHide(180);
      return;
    }

    const addChoice = event.target.closest('[data-add-kind]');
    if (addChoice) {
      scheduleHide(180);
      return;
    }

    const card = event.target.closest('.person-card, .mini-chip');
    if (!card || !root.contains(card)) {
      closeAll();
      return;
    }

    const wasOpen = card.classList.contains('card-actions-open') ||
      card.classList.contains('actions-open');
    closeAll();
    if (!wasOpen) {
      card.classList.add('card-actions-open');
      scheduleHide(AUTO_HIDE_MS);
    }
  });

  // Keep shortcuts visible while the pointer is over them on desktop.
  root.addEventListener('pointerover', event => {
    if (event.target.closest('.smart-card-actions')) keepOpenBriefly();
  });
  root.addEventListener('pointerout', event => {
    const panel = event.target.closest('.smart-card-actions');
    if (!panel || panel.contains(event.relatedTarget)) return;
    scheduleHide(AUTO_HIDE_MS);
  });

  root.addEventListener('focusin', event => {
    if (event.target.closest('.smart-card-actions')) keepOpenBriefly();
  });
  root.addEventListener('focusout', event => {
    if (event.target.closest('.smart-card-actions')) scheduleHide(AUTO_HIDE_MS);
  });

  document.addEventListener('click', event => {
    if (!root.contains(event.target) && !event.target.closest('.smart-card-actions')) closeAll();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeAll();
  });
})();