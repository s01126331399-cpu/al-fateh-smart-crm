(() => {
  'use strict';

  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  // Align every visible cell with the same generation across the entire tree.
  // Only positive top-spacing is added: a complete branch moves with its parent.
  const selectors = [
    '#fluidTreeRoot.whole-tree-root > .whole-tree-branch[data-layout-generation]',
    '#fluidTreeRoot .branch-node[data-layout-generation]',
    '#fluidTreeRoot .alt-tree-branch[data-layout-generation]',
    '#fluidTreeRoot .smart10-section[data-layout-generation]',
    '#fluidTreeRoot .smart10-card[data-layout-generation]'
  ].join(',');

  const baseMargins = new WeakMap();
  let frame = 0;
  let lastSignature = '';

  function getBaseMargin(node) {
    let base = baseMargins.get(node);
    if (!base) {
      const style = node.style;
      base = {
        value: style.getPropertyValue('margin-top'),
        priority: style.getPropertyPriority('margin-top'),
        computed: Number.parseFloat(getComputedStyle(node).marginTop) || 0
      };
      baseMargins.set(node, base);
    }
    return base;
  }

  function restoreBaseMargin(node) {
    const base = getBaseMargin(node);
    if (base.value) node.style.setProperty('margin-top', base.value, base.priority);
    else node.style.removeProperty('margin-top');
    return base;
  }

  function measureElement(node) {
    if (node.matches('.smart10-card')) return node;
    if (node.matches('.alt-tree-branch')) {
      return node.querySelector(':scope > details > summary');
    }
    if (node.matches('.smart10-section')) {
      return node.querySelector(':scope > summary');
    }
    return node.querySelector(':scope > .person-card, :scope > .mini-chip');
  }

  function nearestGenerationParent(node, entriesByNode) {
    let parent = node.parentElement;
    while (parent && parent !== root) {
      if (entriesByNode.has(parent)) return parent;
      parent = parent.parentElement;
    }
    return null;
  }

  function alignVisibleGenerations() {
    const nodes = [...root.querySelectorAll(selectors)];
    if (!nodes.length) return;

    // First remove only this engine's previous adjustment and measure the natural tree.
    const baseByNode = new Map();
    nodes.forEach(node => baseByNode.set(node, restoreBaseMargin(node)));

    const entriesByNode = new Map();
    const entries = nodes.map(node => {
      const generation = Number(node.dataset.layoutGeneration);
      const measure = measureElement(node);
      if (!Number.isFinite(generation) || generation < 1 || !measure) return null;

      const rect = measure.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;

      const entry = {
        node,
        generation,
        top: rect.top,
        height: rect.height,
        baseMargin: baseByNode.get(node),
        parent: null
      };
      entriesByNode.set(node, entry);
      return entry;
    }).filter(Boolean);

    if (!entries.length) return;

    entries.forEach(entry => {
      const parentNode = nearestGenerationParent(entry.node, entriesByNode);
      entry.parent = parentNode ? entriesByNode.get(parentNode) : null;
    });

    const inner = document.getElementById('radialInner');
    const zoomValue = inner ? Number.parseFloat(getComputedStyle(inner).zoom) : 1;
    const zoom = Number.isFinite(zoomValue) && zoomValue > 0 ? zoomValue : 1;
    const minimumGap = 18 * zoom;

    const byGeneration = new Map();
    entries.forEach(entry => {
      if (!byGeneration.has(entry.generation)) byGeneration.set(entry.generation, []);
      byGeneration.get(entry.generation).push(entry);
    });

    const generations = [...byGeneration.keys()].sort((a, b) => a - b);
    const cumulativeShift = new Map();
    let previousTarget = null;
    let previousHeight = 0;

    generations.forEach(generation => {
      const group = byGeneration.get(generation);

      // Include all already-applied ancestor shifts before choosing this row's level.
      const positioned = group.map(entry => {
        const inherited = entry.parent ? (cumulativeShift.get(entry.parent) || 0) : 0;
        return { entry, inherited, naturalTop: entry.top + inherited };
      });

      const naturalTarget = Math.max(...positioned.map(item => item.naturalTop));
      const target = previousTarget === null
        ? naturalTarget
        : Math.max(naturalTarget, previousTarget + previousHeight + minimumGap);

      let rowHeight = 0;
      positioned.forEach(item => {
        const { entry, inherited, naturalTop } = item;
        const extraScreenPixels = Math.max(0, target - naturalTop);
        const totalMargin = entry.baseMargin.computed + extraScreenPixels / zoom;

        // Margin participates in normal flow, so descendants and connector paths move too.
        entry.node.style.setProperty('margin-top', totalMargin.toFixed(2) + 'px', 'important');
        cumulativeShift.set(entry, inherited + extraScreenPixels);
        rowHeight = Math.max(rowHeight, entry.height);
      });

      previousTarget = target;
      previousHeight = rowHeight;
    });

    // Redraw connectors after the browser has applied the new natural-flow positions.
    if (root.classList.contains('whole-tree-root') &&
        typeof window.drawSmartConnectors === 'function') {
      requestAnimationFrame(() => window.drawSmartConnectors());
    }
  }

  function scheduleAlignment() {
    if (frame) return;
    frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      frame = 0;
      alignVisibleGenerations();
    }));
  }

  const observer = new MutationObserver(records => {
    const meaningful = records.some(record => {
      if (record.target.closest && record.target.closest('.smart-connector-svg')) return false;
      return [...record.addedNodes, ...record.removedNodes].some(node =>
        !(node.nodeType === 1 && node.classList.contains('smart-connector-svg'))
      );
    });
    if (meaningful) scheduleAlignment();
  });

  observer.observe(root, { childList: true, subtree: true });
  root.addEventListener('toggle', scheduleAlignment, true);
  window.addEventListener('resize', scheduleAlignment, { passive: true });
  window.addEventListener('load', scheduleAlignment, { once: true });

  // Re-align if a card changes height after fonts, responsive sizing, or content updates.
  if (typeof ResizeObserver === 'function') {
    const resizeObserver = new ResizeObserver(() => scheduleAlignment());
    resizeObserver.observe(root);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleAlignment).catch(() => {});
  }

  window.alignTreeGenerations = scheduleAlignment;
  scheduleAlignment();
})();