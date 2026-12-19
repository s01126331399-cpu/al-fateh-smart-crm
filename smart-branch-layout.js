(() => {
  function balanceSmartBranches() {
    const root = document.querySelector('#fluidTreeRoot.whole-tree-root');
    if (!root) return;
    // Each branch's natural width is driven by the real width of its descendant groups;
    // this keeps siblings centered under their parent without fixed oversized gaps.
    root.querySelectorAll('.branch-level, .whole-tree-branches').forEach(level => {
      const nodes = [...level.children].filter(el => el.classList.contains('branch-node') || el.classList.contains('whole-tree-branch'));
      const count = nodes.length;
      level.style.setProperty('--smart-branch-gap', count > 8 ? '4px' : count > 4 ? '7px' : '12px');
      level.style.gap = 'var(--smart-branch-gap)';
      level.style.justifyContent = 'center';
    });
  }
  const root = document.getElementById('fluidTreeRoot');
  if (root) new MutationObserver(() => requestAnimationFrame(balanceSmartBranches)).observe(root, {childList:true,subtree:true});
  window.addEventListener('load', balanceSmartBranches);
  window.addEventListener('resize', balanceSmartBranches);
  setTimeout(balanceSmartBranches, 300);
})();
