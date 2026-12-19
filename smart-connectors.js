(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;
  let raf = 0;
  const redraw = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => requestAnimationFrame(() => {
      if (typeof window.drawSmartConnectors === 'function') window.drawSmartConnectors();
    }));
  };
  // Ignore mutations inside connector SVGs: drawing paths/defs must not retrigger redraw forever.
  const observer = new MutationObserver(records => {
    const structural = records.some(record => {
      if (record.target.closest && record.target.closest('.smart-connector-svg')) return false;
      const changed = [...record.addedNodes, ...record.removedNodes];
      return changed.some(node => !(node.nodeType === 1 && node.classList.contains('smart-connector-svg')));
    });
    if (structural) redraw();
  });
  observer.observe(root, { childList:true, subtree:true });
  window.addEventListener('resize', redraw, {passive:true});
  window.addEventListener('load', redraw, {once:true});
  document.getElementById('zoomInBtn')?.addEventListener('click', redraw);
  document.getElementById('zoomOutBtn')?.addEventListener('click', redraw);
  document.getElementById('zoomResetBtn')?.addEventListener('click', () => setTimeout(redraw, 80));
  redraw();
})();
