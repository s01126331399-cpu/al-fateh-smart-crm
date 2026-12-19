(() => {
  function balanceSmartBranches() {
    const root = document.querySelector('#fluidTreeRoot.whole-tree-root');
    if (!root) return;

    root.querySelectorAll('.branch-level, .whole-tree-branches').forEach(level => {
      const nodes = [...level.children].filter(el =>
        el.classList.contains('branch-node') || el.classList.contains('whole-tree-branch')
      );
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
  if (root) {
    new MutationObserver(() => requestAnimationFrame(balanceSmartBranches))
      .observe(root, { childList: true, subtree: true });
  }
  window.addEventListener('load', balanceSmartBranches);
  window.addEventListener('resize', balanceSmartBranches, { passive: true });
  setTimeout(balanceSmartBranches, 300);
})();