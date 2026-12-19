// Wire radial focus navigation (tap any parent/child/sibling/breadcrumb!)
    document.getElementById('fluidTreeRoot')?.addEventListener('click', (e) => {
      const fBtn = e.target.closest('[data-focus]');
      if (fBtn && !e.target.closest('[data-add-under]') && !e.target.closest('[data-edit]') && !e.target.closest('[data-del]')) {
        focusId = fBtn.getAttribute('data-focus');
        renderTree();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    // Interactive tree viewport: transform scale with explicit bounding box so panning reaches EVERY node.
    let treeZoom = 1;
    function applyTreeZoom(next, anchorX, anchorY) {
      const stage = document.querySelector('.radial-stage');
      const box = document.getElementById('radialScaleBox');
      const inner = document.getElementById('radialInner');
      if (!stage || !box || !inner) return;
      const old = treeZoom;
      treeZoom = Math.max(0.12, Math.min(3.4, next));
      const rect = stage.getBoundingClientRect();
      const ax = anchorX == null ? stage.clientWidth / 2 : anchorX - rect.left;
      const ay = anchorY == null ? stage.clientHeight / 2 : anchorY - rect.top;
      const contentX = (stage.scrollLeft + ax) / old;
      const contentY = (stage.scrollTop + ay) / old;
      // CSS zoom scales layout dimensions too; unlike transform it won't leave
      // a tiny unscaled scroll box that clips/hides the tree while zooming.
      inner.style.transform = 'none';
      inner.style.setProperty('zoom', String(treeZoom), 'important');
      box.style.width = 'max-content';
      box.style.height = 'auto';
      const lbl = document.getElementById('zoomResetBtn');
      if (lbl) lbl.textContent = Math.round(treeZoom * 100) + '%';
      requestAnimationFrame(() => {
        stage.scrollLeft = Math.max(0, contentX * treeZoom - ax);
        stage.scrollTop = Math.max(0, contentY * treeZoom - ay);
        requestAnimationFrame(drawSmartConnectors);
      });
    }
    function fitWholeTreeOnScreen() {
      const stage = document.querySelector('.radial-stage');
      const inner = document.getElementById('radialInner');
      if (!stage || !inner) return;
      treeZoom = 1;
      inner.style.setProperty('zoom', '1', 'important');
      inner.style.transform = 'none';
      stage.scrollLeft = 0; stage.scrollTop = 0;
      requestAnimationFrame(() => {
        const natW = Math.max(inner.scrollWidth, inner.offsetWidth);
        const availW = Math.max(260, stage.clientWidth - 48);
        const scale = Math.max(0.18, Math.min(1, availW / natW));
        applyTreeZoom(scale, null, null);
        requestAnimationFrame(() => { stage.scrollLeft = 0; stage.scrollTop = 0; });
      });
    }
    document.getElementById('zoomInBtn')?.addEventListener('click', () => applyTreeZoom(treeZoom * 1.25));
    document.getElementById('zoomOutBtn')?.addEventListener('click', () => applyTreeZoom(treeZoom / 1.25));
    document.getElementById('zoomResetBtn')?.addEventListener('click', fitWholeTreeOnScreen);
    (() => {
      const stage = document.querySelector('.radial-stage');
      if (!stage) return;
      let pinchStart = 0, pinchZoom = 1, panStart = null, moved = false;
      const dist = (a,b) => Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
      stage.addEventListener('touchstart', e => {
        if (e.touches.length === 2) { pinchStart = dist(e.touches[0],e.touches[1]); pinchZoom = treeZoom; panStart = null; }
        else if (e.touches.length === 1) { const t=e.touches[0]; panStart={x:t.clientX,y:t.clientY,left:stage.scrollLeft,top:stage.scrollTop}; moved=false; }
      }, {passive:true});
      stage.addEventListener('touchmove', e => {
        if (e.touches.length === 2 && pinchStart) {
          e.preventDefault(); const midX=(e.touches[0].clientX+e.touches[1].clientX)/2; const midY=(e.touches[0].clientY+e.touches[1].clientY)/2;
          applyTreeZoom(pinchZoom * dist(e.touches[0],e.touches[1]) / pinchStart, midX, midY);
        } else if (e.touches.length === 1 && panStart) {
          const t=e.touches[0], dx=t.clientX-panStart.x, dy=t.clientY-panStart.y;
          if (Math.abs(dx)+Math.abs(dy)>7) moved=true;
          if (moved) { e.preventDefault(); stage.scrollLeft=panStart.left-dx; stage.scrollTop=panStart.top-dy; }
        }
      }, {passive:false});
      stage.addEventListener('touchend', () => { pinchStart=0; panStart=null; }, {passive:true});
      stage.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); applyTreeZoom(treeZoom * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX, e.clientY); } }, {passive:false});
      let mouse=null;
      stage.addEventListener('mousedown', e => { if(e.button!==0 || e.target.closest('button,input,select,textarea,a')) return; mouse={x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop}; stage.classList.add('tree-panning'); });
      window.addEventListener('mousemove', e => { if(!mouse) return; stage.scrollLeft=mouse.left-(e.clientX-mouse.x); stage.scrollTop=mouse.top-(e.clientY-mouse.y); });
      window.addEventListener('mouseup', () => { mouse=null; stage.classList.remove('tree-panning'); });
    })();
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

    // Smart live search suggestions: match partial names, rank exact/start matches first, show parent and generation context.
    const tsInp = document.getElementById('treeSearch');
    const srBox = document.getElementById('searchResultsBox');
    if (tsInp && srBox) {
      const normSearch = value => String(value || '').toLocaleLowerCase('ar').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u064B-\u065F\u0670]/g,'').trim();
      tsInp.addEventListener('input', () => {
        const raw = tsInp.value.trim();
        const q = normSearch(raw);
        if (!q) { srBox.classList.add('hidden'); srBox.innerHTML = ''; return; }
        const byId = new Map(members.map(m => [m.id, m]));
        const hits = members.map(m => {
          const name = normSearch(m.name), details = normSearch([m.phone,m.address,m.role].join(' '));
          let score = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : details.includes(q) ? 3 : 99;
          return {m,score};
        }).filter(x=>x.score<99).sort((a,b)=>a.score-b.score || String(a.m.name).localeCompare(String(b.m.name),'ar')).slice(0,20);
        if (!hits.length) {
          srBox.innerHTML = '<div style="padding:10px;color:#9ab3aa;font-size:12px;text-align:center;">مفيش أسماء مطابقة — جرّب جزء من الاسم</div>';
        } else {
          srBox.innerHTML = hits.map(({m}) => {
            const p = m.parentId ? byId.get(m.parentId) : null;
            const parentTxt = p ? 'الأب: ' + p.name : 'الجذر الأعلى';
            const roleTxt = m.role ? ' · ' + m.role : '';
            return `<div class="sr-item" data-sr-focus="${esc(m.id)}"><span><strong>${esc(m.name)}</strong><small class="sr-parent" style="display:block;text-align:right;margin-top:2px">${esc(parentTxt+roleTxt)}</small></span><span class="sr-parent">فتح ↗</span></div>`;
          }).join('');
        }
        srBox.classList.remove('hidden');
      });
      srBox.addEventListener('click', (e) => {
        const it = e.target.closest('[data-sr-focus]');
        if (!it) return;
        focusId = it.getAttribute('data-sr-focus');
        srBox.classList.add('hidden');
        tsInp.value = '';
        renderTree();
      });
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#searchDrawer')) srBox.classList.add('hidden');
      });
    }
