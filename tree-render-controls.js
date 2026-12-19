// Wire radial focus navigation (tap any parent/child/sibling/breadcrumb!)
    document.getElementById('fluidTreeRoot')?.addEventListener('click', (e) => {
      const fBtn = e.target.closest('[data-focus]');
      if (fBtn && !e.target.closest('[data-add-under]') && !e.target.closest('[data-edit]') && !e.target.closest('[data-del]')) {
        focusId = fBtn.getAttribute('data-focus');
        renderTree();
        requestAnimationFrame(() => centerTreeElement(findSelectedTreeElement()));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    // Smart tree viewport: anchor-aware zoom, auto-fit, selected-person focus, wheel and pinch.
    let treeZoom = 1;
    let treeZoomFitMode = 'auto';
    let treeZoomResizeTimer = 0;
    let zoomPointerState = null;

    const TREE_ZOOM_MIN = 0.12;
    const TREE_ZOOM_MAX = 3.4;
    const clampTreeZoom = value => Math.max(TREE_ZOOM_MIN, Math.min(TREE_ZOOM_MAX, Number(value) || 1));

    function treeZoomElements() {
      return {
        stage: document.getElementById('treeStage'),
        box: document.getElementById('radialScaleBox'),
        inner: document.getElementById('radialInner')
      };
    }

    function syncTreeZoomUI() {
      const percent = Math.round(treeZoom * 100);
      const fitButton = document.getElementById('zoomResetBtn');
      if (fitButton) {
        fitButton.textContent = percent + '%';
        fitButton.title = 'ملاءمة ذكية للشجرة — التكبير الحالي ' + percent + '%';
        fitButton.setAttribute('aria-label', 'التكبير الحالي ' + percent + ' بالمئة. اضغط للملاءمة الذكية');
      }
      const focusButton = document.getElementById('zoomFocusBtn');
      if (focusButton) focusButton.title = 'تركيز وتكبير على الشخص المحدد';
    }

    function applyTreeZoom(next, anchorX, anchorY, options = {}) {
      const {stage, box, inner} = treeZoomElements();
      if (!stage || !box || !inner) return;

      const oldZoom = treeZoom;
      const newZoom = clampTreeZoom(next);
      if (Math.abs(newZoom - oldZoom) < 0.001) return;

      const stageRect = stage.getBoundingClientRect();
      const defaultX = stageRect.left + stage.clientLeft + stage.clientWidth / 2;
      const defaultY = stageRect.top + stage.clientTop + stage.clientHeight / 2;
      const clientX = anchorX == null ? defaultX : anchorX;
      const clientY = anchorY == null ? defaultY : anchorY;
      const innerBefore = inner.getBoundingClientRect();

      // Remember the exact point under the pointer/finger in the tree's own coordinates.
      const pointX = (clientX - innerBefore.left) / oldZoom;
      const pointY = (clientY - innerBefore.top) / oldZoom;

      treeZoom = newZoom;
      if (options.manual !== false) treeZoomFitMode = null;
      inner.style.transform = 'none';
      inner.style.setProperty('zoom', String(treeZoom), 'important');
      box.style.width = 'max-content';
      box.style.height = 'max-content';
      box.style.marginInline = 'auto';
      syncTreeZoomUI();

      requestAnimationFrame(() => {
        const after = inner.getBoundingClientRect();
        const desiredX = after.left + pointX * treeZoom;
        const desiredY = after.top + pointY * treeZoom;
        const maxLeft = Math.max(0, stage.scrollWidth - stage.clientWidth);
        const maxTop = Math.max(0, stage.scrollHeight - stage.clientHeight);

        stage.scrollLeft = Math.max(0, Math.min(maxLeft, stage.scrollLeft + desiredX - clientX));
        stage.scrollTop = Math.max(0, Math.min(maxTop, stage.scrollTop + desiredY - clientY));
        requestAnimationFrame(() => {
          if (typeof drawSmartConnectors === 'function') drawSmartConnectors();
        });
      });
    }

    function getTreeNaturalSize() {
      const {stage, box, inner} = treeZoomElements();
      if (!stage || !box || !inner) return null;

      const previousZoom = treeZoom;
      inner.style.setProperty('zoom', '1', 'important');
      treeZoom = 1;
      box.style.width = 'max-content';
      box.style.height = 'max-content';
      box.style.marginInline = 'auto';

      // Force layout after restoring 100% scale before measuring the tree.
      const rect = inner.getBoundingClientRect();
      const width = Math.max(rect.width, inner.scrollWidth, inner.offsetWidth, box.scrollWidth);
      const height = Math.max(rect.height, inner.scrollHeight, inner.offsetHeight, box.scrollHeight);
      return {stage, box, inner, width, height, previousZoom};
    }

    function fitWholeTreeOnScreen() {
      const measured = getTreeNaturalSize();
      if (!measured || !measured.width || !measured.height) return;
      const {stage, inner, width, height} = measured;

      const availableWidth = Math.max(240, stage.clientWidth - 34);
      const availableHeight = Math.max(220, stage.clientHeight - 34);
      const widthFit = availableWidth / width;
      const heightFit = availableHeight / height;

      // Whole-tree mode prioritizes readable horizontal fit; focused mode fits the
      // selected branch in both directions, with a readability floor.
      const inWholeTreeMode = typeof showWholeTree === 'undefined' ? true : !!showWholeTree;
      const fitScale = inWholeTreeMode
        ? Math.min(1, widthFit)
        : Math.min(1.15, widthFit, heightFit);
      const target = clampTreeZoom(Math.max(inWholeTreeMode ? 0.12 : 0.28, fitScale));

      treeZoomFitMode = 'auto';
      treeZoom = 1;
      inner.style.setProperty('zoom', '1', 'important');
      stage.scrollLeft = 0;
      stage.scrollTop = 0;

      applyTreeZoom(target, null, null, {manual: false});
      requestAnimationFrame(() => {
        // Center the drawing whenever it is smaller than the viewport.
        const maxLeft = Math.max(0, stage.scrollWidth - stage.clientWidth);
        const maxTop = Math.max(0, stage.scrollHeight - stage.clientHeight);
        stage.scrollLeft = Math.min(maxLeft, Math.max(0, (stage.scrollWidth - stage.clientWidth) / 2));
        stage.scrollTop = Math.min(maxTop, Math.max(0, (stage.scrollHeight - stage.clientHeight) / 2));
        if (typeof drawSmartConnectors === 'function') drawSmartConnectors();
      });
    }
    window.fitWholeTreeOnScreen = fitWholeTreeOnScreen;

    function findSelectedTreeElement() {
      const root = document.getElementById('fluidTreeRoot');
      if (!root) return null;
      const hero = root.querySelector('.focus-hero-card');
      if (hero) return hero;

      if (typeof focusId !== 'undefined' && focusId) {
        const escapedId = CSS.escape(String(focusId));
        const action = root.querySelector('[data-edit="' + escapedId + '"]') ||
          root.querySelector('[data-details="' + escapedId + '"]') ||
          root.querySelector('[data-tree-focus="' + escapedId + '"]') ||
          root.querySelector('[data-s10-focus="' + escapedId + '"]');
        if (action) return action.closest('.person-card, .mini-chip, .alt-tree-card, .smart10-card') || action;
        const focused = root.querySelector('[data-focus="' + escapedId + '"]');
        if (focused) return focused;
      }
      return root.querySelector('.person-card, .mini-chip, .alt-tree-card, .smart10-card');
    }

    function centerTreeElement(element, zoomFactor) {
      const {stage} = treeZoomElements();
      if (!stage || !element) return;
      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      if (zoomFactor && zoomFactor > 0) {
        applyTreeZoom(zoomFactor, centerX, centerY);
      }
      requestAnimationFrame(() => {
        const nextRect = element.getBoundingClientRect();
        const targetX = nextRect.left + nextRect.width / 2;
        const targetY = nextRect.top + nextRect.height / 2;
        const stageRect = stage.getBoundingClientRect();
        const viewportX = stageRect.left + stage.clientLeft + stage.clientWidth / 2;
        const viewportY = stageRect.top + stage.clientTop + stage.clientHeight / 2;
        stage.scrollLeft += targetX - viewportX;
        stage.scrollTop += targetY - viewportY;
      });
    }

    function focusSelectedTreePerson() {
      const element = findSelectedTreeElement();
      if (!element) return;
      const nextZoom = treeZoom < 1.25 ? 1.25 : Math.min(TREE_ZOOM_MAX, treeZoom * 1.18);
      centerTreeElement(element, nextZoom);
    }

    document.getElementById('zoomInBtn')?.addEventListener('click', () => {
      const {stage} = treeZoomElements();
      if (!stage) return;
      applyTreeZoom(treeZoom * 1.16);
    });
    document.getElementById('zoomOutBtn')?.addEventListener('click', () => {
      applyTreeZoom(treeZoom / 1.16);
    });
    document.getElementById('zoomResetBtn')?.addEventListener('click', fitWholeTreeOnScreen);
    document.getElementById('zoomFocusBtn')?.addEventListener('click', focusSelectedTreePerson);

    (() => {
      const {stage} = treeZoomElements();
      if (!stage) return;
      stage.tabIndex = 0;
      stage.setAttribute('aria-label', 'مساحة الشجرة: اسحب للتحريك، استخدم عجلة الفأرة مع Ctrl للتكبير، والنقر المزدوج على بطاقة للتقريب');
      stage.addEventListener('keydown', event => {
        if (event.target !== stage && !stage.contains(event.target)) return;
        if (event.key === '+' || event.key === '=') {
          event.preventDefault();
          applyTreeZoom(treeZoom * 1.12);
        } else if (event.key === '-') {
          event.preventDefault();
          applyTreeZoom(treeZoom / 1.12);
        } else if (event.key === '0') {
          event.preventDefault();
          fitWholeTreeOnScreen();
        } else if (event.key === 'Enter' && event.target === stage) {
          event.preventDefault();
          focusSelectedTreePerson();
        }
      });

      let pinchStart = 0;
      let pinchZoom = 1;
      let panStart = null;
      let moved = false;
      const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

      stage.addEventListener('touchstart', event => {
        if (event.touches.length === 2) {
          pinchStart = distance(event.touches[0], event.touches[1]);
          pinchZoom = treeZoom;
          panStart = null;
          moved = false;
        } else if (event.touches.length === 1) {
          const touch = event.touches[0];
          panStart = {x: touch.clientX, y: touch.clientY, left: stage.scrollLeft, top: stage.scrollTop};
          moved = false;
        }
      }, {passive: true});

      stage.addEventListener('touchmove', event => {
        if (event.touches.length === 2 && pinchStart) {
          event.preventDefault();
          const midpointX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
          const midpointY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
          applyTreeZoom(pinchZoom * distance(event.touches[0], event.touches[1]) / pinchStart, midpointX, midpointY);
        } else if (event.touches.length === 1 && panStart) {
          const touch = event.touches[0];
          const dx = touch.clientX - panStart.x;
          const dy = touch.clientY - panStart.y;
          if (Math.abs(dx) + Math.abs(dy) > 7) moved = true;
          if (moved) {
            event.preventDefault();
            stage.scrollLeft = panStart.left - dx;
            stage.scrollTop = panStart.top - dy;
          }
        }
      }, {passive: false});

      stage.addEventListener('touchend', () => {
        pinchStart = 0;
        panStart = null;
        moved = false;
      }, {passive: true});
      stage.addEventListener('touchcancel', () => {
        pinchStart = 0;
        panStart = null;
        moved = false;
      }, {passive: true});

      // Ctrl/Command + wheel zooms exactly around the pointer; normal wheel still scrolls.
      stage.addEventListener('wheel', event => {
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          const factor = Math.exp(-event.deltaY * 0.0022);
          applyTreeZoom(treeZoom * factor, event.clientX, event.clientY);
        }
      }, {passive: false});

      // Double-click any family card to zoom into that person without losing context.
      stage.addEventListener('dblclick', event => {
        const card = event.target.closest('.person-card, .mini-chip, .child-card, .parent-pill, .sib-pill, .alt-tree-card, .smart10-card');
        if (!card) return;
        event.preventDefault();
        const rect = card.getBoundingClientRect();
        const target = Math.max(treeZoom * 1.25, 1.35);
        applyTreeZoom(Math.min(TREE_ZOOM_MAX, target), rect.left + rect.width / 2, rect.top + rect.height / 2);
      });

      // Desktop drag-to-pan; ignore actual controls and links.
      stage.addEventListener('mousedown', event => {
        if (event.button !== 0 || event.target.closest('button, input, select, textarea, a, summary')) return;
        zoomPointerState = {x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop};
        stage.classList.add('tree-panning');
      });
      window.addEventListener('mousemove', event => {
        if (!zoomPointerState) return;
        const dx = event.clientX - zoomPointerState.x;
        const dy = event.clientY - zoomPointerState.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) {
          stage.scrollLeft = zoomPointerState.left - dx;
          stage.scrollTop = zoomPointerState.top - dy;
        }
      });
      const stopPan = () => {
        zoomPointerState = null;
        stage.classList.remove('tree-panning');
      };
      window.addEventListener('mouseup', stopPan);
      window.addEventListener('blur', stopPan);
    })();

    // Keep automatic fit responsive to orientation and viewport changes, but never
    // override a zoom level the user has manually chosen.
    window.addEventListener('resize', () => {
      if (treeZoomFitMode !== 'auto') return;
      clearTimeout(treeZoomResizeTimer);
      treeZoomResizeTimer = setTimeout(fitWholeTreeOnScreen, 180);
    });

    // Re-centre after switching focus via parent/child/sibling/breadcrumb cards.
    // keep scroll position on resize

    document.getElementById('radGoMe')?.addEventListener('click', () => {
      focusId = 'f_412339';
      showWholeTree = true;
      expandedNodes = new Set(members.map(m => m.id));
      renderTree();
      setTimeout(fitWholeTreeOnScreen, 80);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.getElementById('radGoRoot')?.addEventListener('click', () => {
      focusId = 'f_412146';
      showWholeTree = true;
      expandedNodes = new Set(members.map(m => m.id));
      renderTree();
      setTimeout(fitWholeTreeOnScreen, 80);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
