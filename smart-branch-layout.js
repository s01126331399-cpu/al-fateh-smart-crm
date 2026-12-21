(() => {
  function balanceSmartBranches() {
    const root = document.querySelector('#fluidTreeRoot.whole-tree-root');
    if (!root) return;

    root.querySelectorAll('.branch-level, .whole-tree-branches').forEach(level => {
      // Smart kinship branches wrap sibling cards in grouping rows.
      // Flatten only these presentation wrappers before balancing their spacing.
      const nodes = [...level.children].flatMap(el => {
        if (el.matches('.branch-node, .whole-tree-branch')) return [el];
        if (el.matches('.terminal-sibling-group, .branch-sibling-row')) return [...el.children];
        if (el.matches('.branch-level')) return [...el.children].flatMap(group =>
          group.matches('.terminal-sibling-group, .branch-sibling-row') ? [...group.children] : [group]
        );
        return [];
      }).filter(el => el.matches('.branch-node, .whole-tree-branch'));
      if (!nodes.length) return;

      let leafCount = 0;
      nodes.forEach(node => {
        const childStack = [...node.children].find(el => el.classList.contains('children-stack'));
        const hasChildren = !!(childStack && childStack.querySelector('.branch-node, .whole-tree-branch'));
        node.classList.toggle('is-leaf-branch', !hasChildren);

        if (!hasChildren) {
          leafCount += 1;
          // Remove the old 188px empty branch slot: a leaf occupies only its card width.
          // Width is still governed by the existing generation-specific card sizing.
          node.style.setProperty('min-width', '0px', 'important');
          node.style.setProperty('width', 'max-content', 'important');
          node.style.setProperty('max-width', 'none', 'important');
          node.style.setProperty('flex', '0 0 auto', 'important');
        } else {
          node.style.removeProperty('min-width');
          node.style.removeProperty('width');
          node.style.removeProperty('max-width');
          node.style.removeProperty('flex');
        }
      });

      const ratio = leafCount / nodes.length;
      let gap;
      if (leafCount === nodes.length) gap = nodes.length > 8 ? 2 : nodes.length > 4 ? 3 : 4;
      else if (ratio >= 0.5) gap = nodes.length > 8 ? 3 : nodes.length > 4 ? 5 : 7;
      else gap = nodes.length > 8 ? 4 : nodes.length > 4 ? 6 : 9;

      level.style.setProperty('--smart-branch-gap', gap + 'px');
      // Existing stylesheet !important gaps are intentionally overridden here.
      level.style.setProperty('gap', gap + 'px', 'important');
      level.style.setProperty('justify-content', 'center', 'important');
    });
  }

  const root = document.getElementById('fluidTreeRoot');
  let debounceTimer = 0, raf = 0, isRunning = false, pending = false;
  function runTreeLayout() {
    if (isRunning) { pending = true; return; }
    if (!root) return;
    isRunning = true;
    try {
      balanceSmartBranches();
      if (typeof window.alignVisibleGenerationsNow === 'function') window.alignVisibleGenerationsNow();
      if (typeof window.resolveTreeCellCollisionsNow === 'function') window.resolveTreeCellCollisionsNow();
      if (typeof window.drawSmartConnectors === 'function') window.drawSmartConnectors();
    } finally {
      isRunning = false;
      if (pending) { pending = false; scheduleTreeLayout(120); }
    }
  }
  function scheduleTreeLayout(delay = 120) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { raf = 0; runTreeLayout(); });
    }, delay);
  }
  window.balanceSmartBranches = balanceSmartBranches;
  window.scheduleTreeLayout = scheduleTreeLayout;
  if (root) {
    const isConnectorNode = node => node && node.nodeType === 1 && (
      node.classList.contains('smart-connector-svg') ||
      node.classList.contains('smart-connector-vector') ||
      !!node.closest?.('.smart-connector-svg, .smart-connector-vector')
    );
    const observer = new MutationObserver(records => {
      const relevant = records.some(record => {
        if (record.target.closest?.('.smart-connector-svg, .smart-connector-vector')) return false;
        return [...record.addedNodes, ...record.removedNodes].some(node => !isConnectorNode(node));
      });
      if (relevant) scheduleTreeLayout(120);
    });
    observer.observe(root, { childList: true, subtree: true });
    root.addEventListener('toggle', () => scheduleTreeLayout(120), true);
    window.addEventListener('resize', () => scheduleTreeLayout(120), { passive: true });
    window.addEventListener('load', () => scheduleTreeLayout(120), { once: true });
    if (typeof ResizeObserver === 'function') {
      let resizeQueued = false;
      const ro = new ResizeObserver(() => {
        if (resizeQueued) return;
        resizeQueued = true;
        requestAnimationFrame(() => { resizeQueued = false; scheduleTreeLayout(120); });
      });
      ro.observe(root);
    }
    scheduleTreeLayout(180);
  }
})();