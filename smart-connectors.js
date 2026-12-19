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
  // Observe structural changes only; observing SVG attributes would cause a redraw loop.
  new MutationObserver(redraw).observe(root, { childList:true, subtree:true });
  window.addEventListener('resize', redraw, {passive:true});
  window.addEventListener('load', redraw, {once:true});
  document.getElementById('zoomInBtn')?.addEventListener('click', redraw);
  document.getElementById('zoomOutBtn')?.addEventListener('click', redraw);
  document.getElementById('zoomResetBtn')?.addEventListener('click', () => setTimeout(redraw, 80));
  redraw();
})();
