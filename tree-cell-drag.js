(() => {
  'use strict';

  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  const STORAGE_KEY = 'fazara-tree-cell-order-v1';
  const ROW_SELECTOR = '.branch-sibling-row, .terminal-sibling-group';
  let savedOrders = readOrders();
  let activeDrag = null;

  function readOrders() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch (_) {
      return {};
    }
  }

  function writeOrders() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedOrders));
    } catch (error) {
      console.warn('تعذر حفظ ترتيب الخلايا محليًا:', error);
    }
  }

  function memberId(node) {
    if (!node) return '';
    if (node.dataset.treeMember) return String(node.dataset.treeMember);
    const action = node.querySelector(
      ':scope > .person-card .smart-card-actions[data-smart-actions], :scope > .mini-chip .smart-card-actions[data-smart-actions]'
    );
    const id = action && action.dataset.smartActions;
    if (id) node.dataset.treeMember = id;
    return id ? String(id) : '';
  }

  function orderKey(container) {
    const parent = container && container.parentElement;
    const parentId = parent && parent.dataset.parentId ? parent.dataset.parentId : 'root';
    const kind = container && container.matches('.branch-sibling-row') ? 'branches' : 'leaves';
    return parentId + '::' + kind;
  }

  function directCells(container) {
    return [...container.children].filter(node => node.matches('.branch-node'));
  }

  function currentOrder(container) {
    return directCells(container).map(memberId).filter(Boolean);
  }

  function applySavedOrder(container) {
    const order = savedOrders[orderKey(container)];
    if (!Array.isArray(order) || !order.length) return;

    const cells = directCells(container);
    if (cells.length < 2) return;

    const rank = new Map(order.map((id, index) => [String(id), index]));
    const originalIndex = new Map(cells.map((node, index) => [node, index]));
    const sorted = cells.slice().sort((a, b) => {
      const ai = rank.has(memberId(a)) ? rank.get(memberId(a)) : Number.MAX_SAFE_INTEGER;
      const bi = rank.has(memberId(b)) ? rank.get(memberId(b)) : Number.MAX_SAFE_INTEGER;
      return ai - bi || originalIndex.get(a) - originalIndex.get(b);
    });

    if (sorted.every((node, index) => node === cells[index])) return;
    sorted.forEach((node, index) => {
      const current = container.children[index];
      if (current !== node) container.insertBefore(node, current || null);
    });
  }

  function ensureHandle(node) {
    if (!node || !node.matches('.branch-node')) return;
    if (!node.parentElement || !node.parentElement.matches(ROW_SELECTOR)) return;
    if (!memberId(node)) return;
    if (node.querySelector(':scope > .tree-cell-drag-handle')) return;

    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'tree-cell-drag-handle no-print';
    handle.textContent = '⠿';
    handle.title = 'اسحب لتحريك الخلية داخل صف الجيل نفسه';
    handle.setAttribute('aria-label', 'اسحب لإعادة ترتيب الخلية داخل صف الجيل نفسه');
    handle.setAttribute('aria-roledescription', 'مقبض تحريك');
    handle.setAttribute('draggable', 'false');
    node.appendChild(handle);
  }

  function refreshTreeCells() {
    if (activeDrag && activeDrag.started) {
      root.querySelectorAll('.branch-node').forEach(ensureHandle);
      return;
    }
    root.querySelectorAll(ROW_SELECTOR).forEach(applySavedOrder);
    root.querySelectorAll('.branch-node').forEach(ensureHandle);
  }

  function directCellFromElement(element, container) {
    let node = element && element.closest ? element.closest('.branch-node') : null;
    while (node && node.parentElement !== container) {
      const parent = node.parentElement;
      node = parent && parent.closest ? parent.closest('.branch-node') : null;
    }
    return node && node.parentElement === container ? node : null;
  }

  function findTarget(container, dragged, x, y) {
    const cells = directCells(container).filter(node => node !== dragged);
    if (!cells.length) return null;

    const stack = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
    for (const element of stack) {
      const candidate = directCellFromElement(element, container);
      if (candidate && candidate !== dragged) return candidate;
    }

    const bounds = container.getBoundingClientRect();
    if (y < bounds.top - 18 || y > bounds.bottom + 18 ||
        x < bounds.left - 18 || x > bounds.right + 18) return null;

    let closest = null;
    let distance = Infinity;
    cells.forEach(node => {
      const rect = node.getBoundingClientRect();
      const current = Math.abs(x - (rect.left + rect.width / 2));
      if (current < distance) {
        distance = current;
        closest = node;
      }
    });
    return closest;
  }

  function startVisualDrag(state, event) {
    const card = state.node.querySelector(':scope > .person-card, :scope > .mini-chip');
    if (!card) return false;

    const rect = card.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'tree-cell-drag-ghost no-print';
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';

    const clone = card.cloneNode(true);
    clone.querySelectorAll('.smart-card-actions, .tree-cell-drag-handle').forEach(item => item.remove());
    ghost.appendChild(clone);
    document.body.appendChild(ghost);

    state.card = card;
    state.ghost = ghost;
    state.offsetX = state.startX - rect.left;
    state.offsetY = state.startY - rect.top;
    state.node.classList.add('tree-cell-dragging');
    moveGhost(state, event);
    return true;
  }

  function moveGhost(state, event) {
    if (!state.ghost) return;
    state.ghost.style.left = (event.clientX - state.offsetX) + 'px';
    state.ghost.style.top = (event.clientY - state.offsetY) + 'px';
  }

  function markDropTarget(state, candidate, before) {
    state.container.querySelectorAll('.tree-cell-drop-before, .tree-cell-drop-after')
      .forEach(node => node.classList.remove('tree-cell-drop-before', 'tree-cell-drop-after'));
    if (candidate) candidate.classList.add(before ? 'tree-cell-drop-before' : 'tree-cell-drop-after');
  }

  function placeBeforeOrAfter(state, candidate, x) {
    const rect = candidate.getBoundingClientRect();
    const midpoint = rect.left + rect.width / 2;
    const cells = directCells(state.container);
    let rtl = getComputedStyle(state.container).direction === 'rtl';

    if (cells.length > 1) {
      const firstRect = cells[0].getBoundingClientRect();
      const secondRect = cells[1].getBoundingClientRect();
      if (Math.abs(firstRect.left - secondRect.left) > 1) {
        rtl = firstRect.left > secondRect.left;
      }
    }

    const before = rtl ? x >= midpoint : x <= midpoint;
    markDropTarget(state, candidate, before);

    if (before) {
      if (state.node.nextElementSibling !== candidate) {
        state.container.insertBefore(state.node, candidate);
        state.changed = true;
      }
    } else if (candidate.nextElementSibling !== state.node) {
      state.container.insertBefore(state.node, candidate.nextElementSibling);
      state.changed = true;
    }
  }

  function restoreInitialOrder(state) {
    const cells = new Map(directCells(state.container).map(node => [memberId(node), node]));
    state.initialOrder.forEach(id => {
      const node = cells.get(id);
      if (node) state.container.appendChild(node);
    });
  }

  function refreshConnectors() {
    if (typeof window.resolveTreeCellCollisions === 'function') window.resolveTreeCellCollisions();
    if (typeof window.alignTreeGenerations === 'function') window.alignTreeGenerations();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (typeof window.drawSmartConnectors === 'function') window.drawSmartConnectors();
    }));
  }

  function finishDrag(cancelled) {
    const state = activeDrag;
    if (!state) return;
    activeDrag = null;

    if (state.started) {
      if (cancelled) {
        restoreInitialOrder(state);
      } else {
        const finalOrder = currentOrder(state.container);
        if (finalOrder.join('|') !== state.initialOrder.join('|')) {
          savedOrders[orderKey(state.container)] = finalOrder;
          writeOrders();
        }
      }
    }

    state.node.classList.remove('tree-cell-dragging');
    state.container.querySelectorAll('.tree-cell-drop-before, .tree-cell-drop-after')
      .forEach(node => node.classList.remove('tree-cell-drop-before', 'tree-cell-drop-after'));
    if (state.ghost) state.ghost.remove();

    try {
      if (state.handle.hasPointerCapture && state.handle.hasPointerCapture(state.pointerId)) {
        state.handle.releasePointerCapture(state.pointerId);
      }
    } catch (_) {}

    if (state.started) {
      refreshConnectors();
      if (!cancelled && typeof window.showToast === 'function') {
        window.showToast('تم ترتيب الخلية داخل جيلها دون تغيير النسب');
      }
    }
  }

  function onPointerDown(event) {
    const handle = event.target && event.target.closest ? event.target.closest('.tree-cell-drag-handle') : null;
    if (!handle || event.button !== 0 || event.isPrimary === false) return;

    const node = handle.parentElement;
    const container = node && node.parentElement;
    if (!node || !container || !container.matches(ROW_SELECTOR) || directCells(container).length < 2) return;

    event.preventDefault();
    event.stopPropagation();

    if (activeDrag) finishDrag(true);

    activeDrag = {
      pointerId: event.pointerId,
      handle,
      node,
      container,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: 0,
      offsetY: 0,
      initialOrder: currentOrder(container),
      started: false,
      changed: false,
      ghost: null
    };

    try {
      handle.setPointerCapture(event.pointerId);
    } catch (_) {}
  }

  function onPointerMove(event) {
    const state = activeDrag;
    if (!state || state.pointerId !== event.pointerId) return;

    const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (!state.started) {
      if (distance < 5) return;
      state.started = startVisualDrag(state, event);
      if (!state.started) {
        finishDrag(true);
        return;
      }
    }

    event.preventDefault();
    moveGhost(state, event);

    const candidate = findTarget(state.container, state.node, event.clientX, event.clientY);
    if (candidate) placeBeforeOrAfter(state, candidate, event.clientX);
    else markDropTarget(state, null, false);
  }

  function onPointerUp(event) {
    if (activeDrag && activeDrag.pointerId === event.pointerId) finishDrag(false);
  }

  function onPointerCancel(event) {
    if (activeDrag && activeDrag.pointerId === event.pointerId) finishDrag(true);
  }

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('touchstart', event => {
    if (event.target && event.target.closest && event.target.closest('.tree-cell-drag-handle')) {
      event.stopPropagation();
    }
  }, { passive: true });

  document.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
  document.addEventListener('pointerup', onPointerUp, true);
  document.addEventListener('pointercancel', onPointerCancel, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && activeDrag) finishDrag(true);
  });

  const observer = new MutationObserver(() => {
    if (activeDrag && activeDrag.started) return;
    refreshTreeCells();
  });
  observer.observe(root, { childList: true, subtree: true });

  refreshTreeCells();
  window.addEventListener('resize', refreshTreeCells, { passive: true });
  window.addEventListener('load', refreshTreeCells, { once: true });
})();