(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  const MIN_EDGE_GAP = 9;
  const containerSelector = [
    '#fluidTreeRoot.whole-tree-root .branch-level',
    '#fluidTreeRoot.whole-tree-root .branch-sibling-row',
    '#fluidTreeRoot.whole-tree-root .terminal-sibling-group',
    '#fluidTreeRoot .alt-tree-children',
    '#fluidTreeRoot .alt-generation-members',
    '#fluidTreeRoot .smart10-flow'
  ].join(',');

  const baseMargins = new WeakMap();
  let frame = 0;

  function marginBase(node) {
    let base = baseMargins.get(node);
    if (!base) {
      const style = node.style;
      base = {
        value: style.getPropertyValue('margin-inline-start'),
        priority: style.getPropertyPriority('margin-inline-start'),
        computed: Number.parseFloat(getComputedStyle(node).marginInlineStart) || 0
      };
      baseMargins.set(node, base);
    }
    return base;
  }

  function restoreMargin(node) {
    const base = marginBase(node);
    if (base.value) node.style.setProperty('margin-inline-start', base.value, base.priority);
    else node.style.removeProperty('margin-inline-start');
  }

  function directCells(container) {
    const children = [...container.children];
    if (container.matches('.branch-level')) {
      return children.filter(node => node.matches('.branch-node, .terminal-sibling-group, .branch-sibling-row'));
    }
    if (container.matches('.branch-sibling-row, .terminal-sibling-group')) {
      return children.filter(node => node.matches('.branch-node'));
    }
    if (container.matches('.alt-tree-children')) {
      return children.filter(node => node.matches('.alt-tree-branch'));
    }
    if (container.matches('.alt-generation-members')) {
      return children.filter(node => node.matches('.generation-person'));
    }
    if (container.matches('.smart10-flow')) {
      return children.filter(node => node.nodeType === 1);
    }
    return [];
  }

  function groupVisualRows(items, tolerance) {
    const rows = [];
    items.forEach(node => {
      const rect = node.getBoundingClientRect();
      let row = rows.find(candidate => Math.abs(candidate.top - rect.top) <= tolerance);
      if (!row) {
        row = { top: rect.top, items: [] };
        rows.push(row);
      }
      row.items.push(node);
    });
    return rows;
  }

  function setExtraMargin(node, extra, scale) {
    const base = marginBase(node);
    const value = base.computed + (extra / scale);
    node.style.setProperty('margin-inline-start', value.toFixed(2) + 'px', 'important');
  }

  function resolveContainer(container, scale) {
    const cells = directCells(container);
    if (cells.length < 2) return false;

    const style = getComputedStyle(container);
    if (style.display !== 'flex' && style.display !== 'inline-flex') return false;
    if (!style.flexDirection.startsWith('row')) return false;

    const rowReverse = style.flexDirection.endsWith('reverse');
    const reverseFlow = (style.direction === 'rtl') !== rowReverse;
    const rows = groupVisualRows(cells, 5 * scale);
    let changed = false;

    rows.forEach(row => {
      row.items.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return reverseFlow ? rb.right - ra.right : ra.left - rb.left;
      });

      for (let i = 1; i < row.items.length; i++) {
        const previous = row.items[i - 1];
        const current = row.items[i];
        const prevRect = previous.getBoundingClientRect();
        const currentRect = current.getBoundingClientRect();
        const verticalOverlap = Math.min(prevRect.bottom, currentRect.bottom) -
          Math.max(prevRect.top, currentRect.top);
        if (verticalOverlap <= 0) continue;

        const edgeGap = reverseFlow
          ? prevRect.left - currentRect.right
          : currentRect.left - prevRect.right;

        if (edgeGap < MIN_EDGE_GAP * scale) {
          const extra = (MIN_EDGE_GAP * scale) - edgeGap;
          setExtraMargin(current, marginBase(current).computed + extra, scale);
          changed = true;
        }
      }
    });

    return changed;
  }

  function resolveCellCollisions() {
    const containers = [...root.querySelectorAll(containerSelector)];
    containers.sort((a, b) => {
      const depth = node => {
        let count = 0, parent = node;
        while (parent && parent !== root) { count++; parent = parent.parentElement; }
        return count;
      };
      return depth(a) - depth(b);
    });

    const inner = document.getElementById('radialInner');
    const zoomValue = inner ? Number.parseFloat(getComputedStyle(inner).zoom) : 1;
    const scale = Number.isFinite(zoomValue) && zoomValue > 0 ? zoomValue : 1;

    const touched = new Set();
    containers.forEach(container => directCells(container).forEach(node => touched.add(node)));
    touched.forEach(restoreMargin);

    let moved = false;
    // A second pass catches cells exposed by the first neighbor's displacement.
    for (let pass = 0; pass < 2; pass++) {
      let passMoved = false;
      containers.forEach(container => {
        if (resolveContainer(container, scale)) passMoved = true;
      });
      moved = moved || passMoved;
    }

    if (moved && root.classList.contains('whole-tree-root') &&
        typeof window.drawSmartConnectors === 'function') {
      requestAnimationFrame(() => window.drawSmartConnectors());
    }
  }

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      frame = 0;
      resolveCellCollisions();
    }));
  }

  const observer = new MutationObserver(records => {
    const changed = records.some(record => {
      if (record.target.closest && record.target.closest('.smart-connector-svg')) return false;
      return [...record.addedNodes, ...record.removedNodes].some(node =>
        !(node.nodeType === 1 && node.classList.contains('smart-connector-svg'))
      );
    });
    if (changed) schedule();
  });

  observer.observe(root, { childList: true, subtree: true });
  root.addEventListener('toggle', schedule, true);
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('load', schedule, { once: true });
  schedule();
  window.resolveTreeCellCollisions = schedule;
})();