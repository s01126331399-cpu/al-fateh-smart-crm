(() => {
  let timer = 0, raf = 0;
  function requestConnectorDraw() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (typeof window.drawSmartConnectors === 'function') window.drawSmartConnectors();
      });
    }, 100);
  }
  window.requestSmartConnectorDraw = requestConnectorDraw;
  window.addEventListener('resize', requestConnectorDraw, { passive: true });
  window.addEventListener('load', () => requestConnectorDraw(), { once: true });
  document.getElementById('zoomInBtn')?.addEventListener('click', requestConnectorDraw);
  document.getElementById('zoomOutBtn')?.addEventListener('click', requestConnectorDraw);
  document.getElementById('zoomResetBtn')?.addEventListener('click', requestConnectorDraw);
})();