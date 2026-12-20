(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  const STYLE_ID = 'generation-layout-engine-style';
  const CSS = [
    '#fluidTreeRoot.generation-layout-active{display:block!important;position:relative!important;box-sizing:border-box!important;padding:0!important;margin:0!important;align-items:initial!important;overflow:visible!important;direction:rtl!important}',
    '#fluidTreeRoot.generation-layout-active>.generation-layout-canvas{position:relative!important;display:block!important;box-sizing:border-box!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-links{position:absolute!important;inset:0!important;display:block!important;overflow:visible!important;pointer-events:none!important;z-index:1!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-nodes{position:absolute!important;inset:0!important;z-index:2!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-node{position:absolute!important;display:flex!important;flex-direction:column!important;align-items:stretch!important;box-sizing:border-box!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-node::before{content:none!important;display:none!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-node>.person-card,#fluidTreeRoot.generation-layout-active .generation-layout-node>.mini-chip{display:block!important;width:100%!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important;margin:0!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-node:has(.generation-layout-inline-panel){z-index:80!important}',
    '#fluidTreeRoot.generation-layout-active .generation-layout-inline-panel{position:absolute!important;top:calc(100% + 8px)!important;left:50%!important;transform:translateX(-50%)!important;width:min(320px,calc(100vw - 36px))!important;max-width:320px!important;z-index:99!important}',
    '@media(max-width:600px){#fluidTreeRoot.generation-layout-active .generation-layout-node>.person-card{padding:7px!important}#fluidTreeRoot.generation-layout-active .generation-layout-node .p-name{font-size:12px!important}}'
  ].join('\n');

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const originalRootStyle = root.getAttribute('style') || '';
  let frame = 0;
  let activeLayout = null;
  let building = false;

  const isMainTree = () => root.classList.contains('whole-tree-root');
  const currentCanvas = () => root.querySelector(':scope > .generation-layout-canvas');

  function directCard(wrapper) {
    return [...wrapper.children].find(el => el.matches('.person-card, .mini-chip')) || null;
  }

  function getPersonId(card, wrapper) {
    if (wrapper && wrapper.dataset.treeMember) return String(wrapper.dataset.treeMember);
    const action = card && card.querySelector('[data-smart-actions]');
    if (action && action.dataset.smartActions) return String(action.dataset.smartActions);
    const button = card && card.querySelector('[data-edit], [data-del], [data-inline-open-add]');
    if (!button) return '';
    return String(button.getAttribute('data-edit') || button.getAttribute('data-del') ||
      button.getAttribute('data-inline-open-add') || '');
  }

  function readOriginalRecords() {
    const records = [];
    const seen = new Set();

    function add(wrapper, isRoot) {
      const card = directCard(wrapper);
      if (!card) return;
      const id = getPersonId(card, wrapper);
      if (!id || seen.has(id)) return;
      seen.add(id);
      records.push({ id, card, isRoot: !!isRoot });
    }

    [...root.querySelectorAll(':scope > .whole-tree-branch')].forEach(node => add(node, true));
    [...root.querySelectorAll('.branch-node[data-tree-member]')].forEach(node => add(node, false));
    return records;
  }

  function readCanvasRecords() {
    const canvas = currentCanvas();
    if (!canvas) return null;
    const records = [];
    [...canvas.querySelectorAll('.generation-layout-node[data-tree-member]')].forEach(node => {
      const card = directCard(node);
      if (!card) return;
      records.push({
        id: String(node.dataset.treeMember),
        card,
        isRoot: node.classList.contains('is-root'),
        parentId: String(node.dataset.treeParentId || '')
      });
    });
    return records;
  }

  function restoreRootForOtherViews() {
    if (!root.classList.contains('generation-layout-active')) return;
    const modeMinWidth = root.style.getPropertyValue('min-width');
    const modeMinPriority = root.style.getPropertyPriority('min-width');
    root.classList.remove('generation-layout-active');
    root.removeAttribute('data-generation-layout-active');
    root.setAttribute('style', originalRootStyle);
    if (modeMinWidth && modeMinPriority !== 'important') root.style.setProperty('min-width', modeMinWidth);
    activeLayout = null;
  }

  function buildTreeModel(records) {
    const recordById = new Map(records.map(record => [String(record.id), record]));
    const sourceMembers = Array.isArray(window.members) ? window.members : [];
    const memberById = new Map(sourceMembers.map(member => [String(member.id), member]));
    const children = new Map(records.map(record => [String(record.id), []]));

    records.forEach(record => {
      const member = memberById.get(String(record.id));
      const parentId = record.isRoot
        ? ''
        : String(record.parentId || (member && member.parentId) || '');
      record.parentId = parentId && recordById.has(parentId) && parentId !== record.id ? parentId : '';
      if (record.parentId) children.get(record.parentId).push(String(record.id));
    });

    let roots = records.filter(record => record.isRoot).map(record => String(record.id));
    records.forEach(record => {
      if (!record.parentId && !roots.includes(String(record.id))) roots.push(String(record.id));
    });
    if (!roots.length && records.length) roots = [String(records[0].id)];

    const generation = new Map();
    function walkQueue(seedRoots) {
      const queue = seedRoots.map(id => ({ id, level: 1 }));
      while (queue.length) {
        const item = queue.shift();
        if (generation.has(item.id)) continue;
        generation.set(item.id, item.level);
        (children.get(item.id) || []).forEach(childId => {
          if (!generation.has(childId)) queue.push({ id: childId, level: item.level + 1 });
        });
      }
    }
    walkQueue(roots);

    // Keep every rendered person visible even if imported data contains a cycle.
    records.forEach(record => {
      const id = String(record.id);
      if (generation.has(id)) return;
      roots.push(id);
      walkQueue([id]);
    });

    return { recordById, children, roots, generation };
  }

  function positionTree(records, model) {
    const mobile = window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
    const cardWidth = mobile ? 178 : 210;
    const rootWidth = mobile ? 280 : 300;
    const siblingGap = mobile ? 24 : 36;
    const forestGap = mobile ? 54 : 78;
    const rowGap = mobile ? 44 : 58;
    const sidePad = mobile ? 30 : 48;
    const isRtl = getComputedStyle(root).direction === 'rtl';
    const widthOf = id => {
      const record = model.recordById.get(id);
      return record && record.isRoot ? rootWidth : cardWidth;
    };

    const spanCache = new Map();
    function subtreeSpan(id, path) {
      if (spanCache.has(id)) return spanCache.get(id);
      const chain = path || new Set();
      if (chain.has(id)) return widthOf(id);
      const next = new Set(chain);
      next.add(id);
      const kids = (model.children.get(id) || []).filter(child => !next.has(child));
      const childrenSpan = kids.reduce((sum, child) => sum + subtreeSpan(child, next), 0) +
        Math.max(0, kids.length - 1) * siblingGap;
      const result = Math.max(widthOf(id), childrenSpan);
      spanCache.set(id, result);
      return result;
    }

    const rootSpans = model.roots.map(id => subtreeSpan(id));
    const forestSpan = rootSpans.reduce((sum, width) => sum + width, 0) +
      Math.max(0, rootSpans.length - 1) * forestGap;
    const canvasWidth = Math.ceil(forestSpan + sidePad * 2);

    const measuredHeights = new Map();
    const rowHeights = new Map();
    const zoomStyle = getComputedStyle(document.getElementById('radialInner') || root).zoom;
    const zoomValue = Number.parseFloat(zoomStyle);
    const zoom = Number.isFinite(zoomValue) && zoomValue > 0 ? zoomValue : 1;

    records.forEach(record => {
      const rect = record.node.getBoundingClientRect();
      const height = Math.max(54, rect.height / zoom);
      measuredHeights.set(String(record.id), height);
      const generation = model.generation.get(String(record.id)) || 1;
      rowHeights.set(generation, Math.max(rowHeights.get(generation) || 0, height));
    });

    const maxGeneration = Math.max(1, ...[...model.generation.values()]);
    const rowTop = new Map();
    let currentTop = 28;
    for (let generation = 1; generation <= maxGeneration; generation++) {
      rowTop.set(generation, currentTop);
      currentTop += (rowHeights.get(generation) || 80) + rowGap;
    }
    const canvasHeight = Math.ceil(currentTop - rowGap + 34);

    const positions = new Map();
    const placed = new Set();

    function place(id, left) {
      if (placed.has(id)) return;
      placed.add(id);
      const record = model.recordById.get(id);
      if (!record) return;
      const span = subtreeSpan(id);
      const width = widthOf(id);
      const x = left + (span - width) / 2;
      const generation = model.generation.get(id) || 1;
      const top = rowTop.get(generation) || 28;
      const height = measuredHeights.get(id) || 80;
      positions.set(id, { x, top, width, height, generation });
      record.node.style.left = x.toFixed(2) + 'px';
      record.node.style.top = top.toFixed(2) + 'px';

      const kids = model.children.get(id) || [];
      const visibleKids = kids.filter(child => !placed.has(child));
      const childrenSpan = visibleKids.reduce((sum, child) => sum + subtreeSpan(child), 0) +
        Math.max(0, visibleKids.length - 1) * siblingGap;

      if (isRtl) {
        let childRight = left + (span + childrenSpan) / 2;
        visibleKids.forEach(child => {
          const childSpan = subtreeSpan(child);
          childRight -= childSpan;
          place(child, childRight);
          childRight -= siblingGap;
        });
      } else {
        let childLeft = left + (span - childrenSpan) / 2;
        visibleKids.forEach(child => {
          place(child, childLeft);
          childLeft += subtreeSpan(child) + siblingGap;
        });
      }
    }

    if (isRtl) {
      let rootRight = sidePad + forestSpan;
      model.roots.forEach(id => {
        const span = subtreeSpan(id);
        rootRight -= span;
        place(id, rootRight);
        rootRight -= forestGap;
      });
    } else {
      let rootLeft = sidePad;
      model.roots.forEach(id => {
        place(id, rootLeft);
        rootLeft += subtreeSpan(id) + forestGap;
      });
    }
    records.forEach(record => {
      const id = String(record.id);
      if (!placed.has(id)) place(id, sidePad);
    });

    return { canvasWidth, canvasHeight, rowTop, positions, model };
  }

  function drawLinks(svg, layout) {
    const NS = 'http://www.w3.org/2000/svg';
    svg.replaceChildren();
    svg.setAttribute('width', String(layout.canvasWidth));
    svg.setAttribute('height', String(layout.canvasHeight));
    svg.setAttribute('viewBox', '0 0 ' + layout.canvasWidth + ' ' + layout.canvasHeight);
    svg.setAttribute('preserveAspectRatio', 'none');

    layout.positions.forEach((parentPosition, parentId) => {
      const kids = (layout.model.children.get(parentId) || [])
        .filter(childId => layout.positions.has(childId));
      if (!kids.length) return;

      const parentX = parentPosition.x + parentPosition.width / 2;
      const parentBottom = parentPosition.top + parentPosition.height;
      const childTop = layout.rowTop.get(parentPosition.generation + 1);
      if (!Number.isFinite(childTop)) return;
      const joinY = parentBottom + Math.max(9, (childTop - parentBottom) * 0.52);
      const childXs = kids.map(id => {
        const p = layout.positions.get(id);
        return p.x + p.width / 2;
      });
      let d = '';

      if (kids.length === 1) {
        const childX = childXs[0];
        d = 'M ' + parentX + ' ' + parentBottom +
          ' C ' + parentX + ' ' + (parentBottom + 12) + ', ' +
          childX + ' ' + (childTop - 12) + ', ' + childX + ' ' + childTop;
      } else {
        const firstX = Math.min(...childXs);
        const lastX = Math.max(...childXs);
        d = 'M ' + parentX + ' ' + parentBottom +
          ' C ' + parentX + ' ' + (parentBottom + 10) + ', ' +
          parentX + ' ' + (joinY - 10) + ', ' + parentX + ' ' + joinY +
          ' M ' + firstX + ' ' + joinY + ' H ' + lastX;
        childXs.forEach(childX => {
          d += ' M ' + childX + ' ' + joinY +
            ' C ' + childX + ' ' + (joinY + 10) + ', ' +
            childX + ' ' + (childTop - 10) + ', ' + childX + ' ' + childTop;
        });
      }

      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'rgba(201,151,56,.78)');
      path.setAttribute('stroke-width', '1.6');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(path);
    });
  }

  function applyLayout(records) {
    if (!records.length) {
      restoreRootForOtherViews();
      return;
    }

    building = true;
    const previousVisibility = {
      value: root.style.getPropertyValue('visibility'),
      priority: root.style.getPropertyPriority('visibility')
    };
    root.classList.add('generation-layout-active');
    root.setAttribute('data-generation-layout-active', 'true');
    root.style.setProperty('visibility', 'hidden', 'important');

    try {
      const model = buildTreeModel(records);
      const canvas = document.createElement('div');
      canvas.className = 'generation-layout-canvas';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.classList.add('generation-layout-links');
      svg.setAttribute('aria-hidden', 'true');
      const nodesLayer = document.createElement('div');
      nodesLayer.className = 'generation-layout-nodes';
      canvas.append(svg, nodesLayer);

      const mobile = window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
      records.forEach(record => {
        const id = String(record.id);
        const generation = model.generation.get(id) || 1;
        const tone = ((generation - 1) % 8) + 1;
        const node = document.createElement('div');
        node.className = 'generation-layout-node ' +
          (record.isRoot ? 'whole-tree-branch is-root ' : 'branch-node ') + 'gen-tone-' + tone;
        node.dataset.treeMember = id;
        node.dataset.treeParentId = record.parentId || '';
        node.dataset.layoutGeneration = String(generation);
        node.dataset.generation = String(generation);
        node.style.width = (record.isRoot ? (mobile ? 280 : 300) : (mobile ? 178 : 210)) + 'px';
        node.appendChild(record.card);
        record.node = node;
        nodesLayer.appendChild(node);
      });

      root.replaceChildren(canvas);
      const layout = positionTree(records, model);
      canvas.style.width = layout.canvasWidth + 'px';
      canvas.style.height = layout.canvasHeight + 'px';
      root.style.setProperty('width', layout.canvasWidth + 'px', 'important');
      root.style.setProperty('height', layout.canvasHeight + 'px', 'important');
      root.style.setProperty('min-width', layout.canvasWidth + 'px', 'important');
      root.style.setProperty('min-height', layout.canvasHeight + 'px', 'important');
      drawLinks(svg, layout);
      activeLayout = { records, layout, svg };
    } finally {
      if (previousVisibility.value) {
        root.style.setProperty('visibility', previousVisibility.value, previousVisibility.priority);
      } else {
        root.style.removeProperty('visibility');
      }
      building = false;
    }
  }

  function resetForOtherView() {
    if (isMainTree()) return;
    restoreRootForOtherViews();
  }

  function schedule(force) {
    if (frame) return;
    frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      frame = 0;
      if (building) return;
      if (!isMainTree()) {
        resetForOtherView();
        return;
      }
      const existing = currentCanvas();
      if (existing && !force) return;
      const records = existing ? readCanvasRecords() : readOriginalRecords();
      if (records && records.length) applyLayout(records);
    }));
  }

  const observer = new MutationObserver(() => {
    if (building) return;
    if (!isMainTree()) {
      resetForOtherView();
      return;
    }
    if (!currentCanvas()) schedule(false);
  });

  observer.observe(root, { childList: true, subtree: true });
  window.addEventListener('resize', () => schedule(true), { passive: true });
  window.addEventListener('load', () => schedule(false), { once: true });

  window.relayoutGenerationTree = () => schedule(true);
  window.redrawGenerationTreeLinks = () => {
    if (activeLayout && activeLayout.svg && activeLayout.svg.isConnected) {
      drawLinks(activeLayout.svg, activeLayout.layout);
    }
  };

  schedule(false);
})();