(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  const selector = [
    '#fluidTreeRoot.whole-tree-root > .whole-tree-branch[data-layout-generation]',
    '#fluidTreeRoot .branch-node[data-layout-generation]',
    '#fluidTreeRoot .alt-tree-branch[data-layout-generation]',
    '#fluidTreeRoot .smart10-section[data-layout-generation]',
    '#fluidTreeRoot .smart10-card[data-layout-generation]'
  ].join(',');

  const baseMargins = new WeakMap();
  let frame = 0;

  function restoreBaseMargin(node) {
    let base = baseMargins.get(node);
    if (!base) {
      base = {
        inlineValue: node.style.getPropertyValue('margin-top'),
        inlinePriority: node.style.getPropertyPriority('margin-top'),
        computed: Number.parseFloat(getComputedStyle(node).marginTop) || 0
      };
      baseMargins.set(node, base);
    }
    if (base.inlineValue) {
      node.style.setProperty('margin-top', base.inlineValue, base.inlinePriority);
    } else {
      node.style.removeProperty('margin-top');
    }
    return base;
  }

  function scheduleAlignment() {
    if (frame) return;
    frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      frame = 0;
      alignVisibleGenerations();
    }));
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

  function alignVisibleGenerations() {
    const nodes = [...root.querySelectorAll(selector)];
    if (!nodes.length) return;

    // Restore original in-flow margins before measuring a clean layout.
    const margins = new Map();
    nodes.forEach(node => {
      node.style.removeProperty('translate');
      margins.set(node, restoreBaseMargin(node));
    });

    const entries = nodes.map(node => {
      const generation = Number(node.dataset.layoutGeneration);
      const measure = measureElement(node);
      if (!Number.isFinite(generation) || generation < 1 || !measure) return null;
      const rect = measure.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        node,
        generation,
        top: rect.top,
        height: rect.height,
        baseMargin: margins.get(node).computed,
        parent: null
      };
    }).filter(Boolean);

    if (!entries.length) return;

    const entryNodes = new Set(entries.map(entry => entry.node));
    entries.forEach(entry => {
      let parent = entry.node.parentElement;
      while (parent && !entryNodes.has(parent)) parent = parent.parentElement;
      entry.parent = parent || null;
    });

    const inner = document.getElementById('radialInner');
    const zoomValue = inner ? Number.parseFloat(getComputedStyle(inner).zoom) : 1;
    const zoom = Number.isFinite(zoomValue) && zoomValue > 0 ? zoomValue : 1;
    const minimumGap = 18 * zoom;
    const generations = [...new Set(entries.map(entry => entry.generation))].sort((a, b) => a - b);
    const targets = new Map();
    let previousTarget = null;
    let previousHeight = 0;

    generations.forEach(generation => {
      const group = entries.filter(entry => entry.generation === generation);
      const naturalTop = Math.max(...group.map(entry => entry.top));
      const target = previousTarget === null
        ? naturalTop
        : Math.max(naturalTop, previousTarget + previousHeight + minimumGap);
      targets.set(generation, target);
      previousTarget = target;
      previousHeight = Math.max(...group.map(entry => entry.height));
    });

    // Apply the adjustment as real top margin, not a visual transform.
    // This reserves space in the layout so sibling branches cannot overlap.
    const cumulativeShift = new Map();
    entries.sort((a, b) => a.generation - b.generation);
    entries.forEach(entry => {
      const inheritedShift = entry.parent ? (cumulativeShift.get(entry.parent) || 0) : 0;
      const screenOffset = targets.get(entry.generation) - entry.top - inheritedShift;
      const extraMargin = screenOffset / zoom;
      const totalMargin = entry.baseMargin + extraMargin;
      entry.node.style.setProperty('margin-top', totalMargin.toFixed(2) + 'px', 'important');
      cumulativeShift.set(entry.node, inheritedShift + extraMargin * zoom);
    });

    if (root.classList.contains('whole-tree-root') && typeof window.drawSmartConnectors === 'function') {
      requestAnimationFrame(() => window.drawSmartConnectors());
    }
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
  window.alignTreeGenerations = scheduleAlignment;
  scheduleAlignment();
})();