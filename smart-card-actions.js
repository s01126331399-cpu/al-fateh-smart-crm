(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  // The two quick actions are visible for exactly one second after a name click.
  const AUTO_HIDE_MS = 4000;
  let hideTimer = null;

  function closeAll() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = null;
    root.querySelectorAll('.card-actions-open, .actions-open').forEach(card => {
      card.classList.remove('card-actions-open', 'actions-open');
    });
  }

  function scheduleHide() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(closeAll, AUTO_HIDE_MS);
  }

  root.addEventListener('click', event => {
    const actionButton = event.target.closest('.smart-card-actions button');
    if (actionButton) {
      // Clicking an action still performs it; the shortcut row closes after one second.
      scheduleHide();
      return;
    }

    const clickedName = event.target.closest('.p-name, .mini-chip-name');
    const card = clickedName && clickedName.closest('.person-card, .mini-chip');

    if (!card || !root.contains(card)) {
      closeAll();
      return;
    }

    const wasOpen = card.classList.contains('card-actions-open') ||
      card.classList.contains('actions-open');

    closeAll();
    if (!wasOpen) {
      card.classList.add('card-actions-open');
      scheduleHide();
    }
  });

  // Never pause the one-second timer for hover or keyboard focus.
  document.addEventListener('click', event => {
    if (!root.contains(event.target)) closeAll();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeAll();
  });
})();