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

          // Re-run generation alignment and sibling collision spacing after every zoom/fit.
          // The tree's measured geometry changes when fitWholeTreeOnScreen adjusts CSS zoom.
          if (typeof window.alignTreeGenerations === 'function') window.alignTreeGenerations();
          if (typeof window.resolveTreeCellCollisions === 'function') window.resolveTreeCellCollisions();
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

    // Cancellable eased travel and natural inertial panning.
    let treeMotionFrame=0,treeMotionStage=null,treeMotionSavedBehavior='';
    function lockTreeStageScroll(stage){
      if(treeMotionStage===stage)return;
      if(treeMotionStage)treeMotionStage.style.scrollBehavior=treeMotionSavedBehavior;
      treeMotionStage=stage;treeMotionSavedBehavior=stage.style.scrollBehavior;stage.style.scrollBehavior='auto';
    }
    function unlockTreeStageScroll(stage){
      if(!stage||treeMotionStage!==stage)return;
      stage.style.scrollBehavior=treeMotionSavedBehavior;treeMotionStage=null;treeMotionSavedBehavior='';
    }
    function stopTreeMotion(){
      if(treeMotionFrame)cancelAnimationFrame(treeMotionFrame);
      treeMotionFrame=0;if(treeMotionStage)unlockTreeStageScroll(treeMotionStage);
    }
    function animateTreeStageTo(stage,left,top,duration=620){
      if(!stage)return;stopTreeMotion();lockTreeStageScroll(stage);
      const fromL=stage.scrollLeft,fromT=stage.scrollTop;
      const toL=Math.max(0,Math.min(stage.scrollWidth-stage.clientWidth,left));
      const toT=Math.max(0,Math.min(stage.scrollHeight-stage.clientHeight,top));
      const distance=Math.hypot(toL-fromL,toT-fromT);
      if(distance<2){stage.scrollLeft=toL;stage.scrollTop=toT;unlockTreeStageScroll(stage);return;}
      const runtime=Math.max(360,Math.min(900,duration+distance*.12));let start=0;
      const tick=now=>{
        if(!start)start=now;
        const t=Math.min(1,(now-start)/runtime),p=1-Math.pow(1-t,3.2);
        stage.scrollLeft=fromL+(toL-fromL)*p;stage.scrollTop=fromT+(toT-fromT)*p;
        if(t<1)treeMotionFrame=requestAnimationFrame(tick);
        else{treeMotionFrame=0;stage.scrollLeft=toL;stage.scrollTop=toT;unlockTreeStageScroll(stage);}
      };
      treeMotionFrame=requestAnimationFrame(tick);
    }
    function startTreeInertia(stage,vx,vy){
      vx=Math.max(-2.4,Math.min(2.4,vx||0));vy=Math.max(-2.4,Math.min(2.4,vy||0));
      if(Math.hypot(vx,vy)<.055){unlockTreeStageScroll(stage);return;}
      lockTreeStageScroll(stage);let prev=0,elapsed=0;
      const tick=now=>{
        if(!prev)prev=now;const dt=Math.min(32,now-prev);prev=now;elapsed+=dt;
        const oldL=stage.scrollLeft,oldT=stage.scrollTop;stage.scrollLeft+=vx*dt;stage.scrollTop+=vy*dt;
        if(stage.scrollLeft===oldL||stage.scrollLeft<=0||stage.scrollLeft>=stage.scrollWidth-stage.clientWidth)vx=0;
        if(stage.scrollTop===oldT||stage.scrollTop<=0||stage.scrollTop>=stage.scrollHeight-stage.clientHeight)vy=0;
        const decay=Math.pow(.91,dt/16);vx*=decay;vy*=decay;
        if(elapsed<1500&&Math.hypot(vx,vy)>.018)treeMotionFrame=requestAnimationFrame(tick);
        else{treeMotionFrame=0;unlockTreeStageScroll(stage);}
      };
      treeMotionFrame=requestAnimationFrame(tick);
    }
    function centerTreeElement(element,zoomFactor){
      const {stage}=treeZoomElements();if(!stage||!element)return;stopTreeMotion();
      const r=element.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
      if(zoomFactor&&zoomFactor>0)applyTreeZoom(zoomFactor,cx,cy);
      requestAnimationFrame(()=>{
        if(!element.isConnected)return;
        const n=element.getBoundingClientRect(),s=stage.getBoundingClientRect();
        const vx=s.left+stage.clientLeft+stage.clientWidth/2,vy=s.top+stage.clientTop+stage.clientHeight/2;
        animateTreeStageTo(stage,stage.scrollLeft+n.left+n.width/2-vx,stage.scrollTop+n.top+n.height/2-vy,680);
      });
    }
    window.smartCenterTreeElement=centerTreeElement;
    window.smartFocusTreePerson=()=>{
      const selected=findSelectedTreeElement();
      if(selected)centerTreeElement(selected,Math.max(1.05,Math.min(TREE_ZOOM_MAX,treeZoom*1.08)));
    };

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

      let pinchStart=0,pinchZoom=1,panStart=null,moved=false;
      const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      const updateVelocity=(p,x,y)=>{
        const now=performance.now(),dt=Math.max(8,now-p.lastTime);
        p.vx=p.vx*.58+((p.lastX-x)/dt)*.42;p.vy=p.vy*.58+((p.lastY-y)/dt)*.42;
        p.lastX=x;p.lastY=y;p.lastTime=now;
      };
      stage.style.cursor='grab';
      stage.addEventListener('touchstart',e=>{
        if(e.touches.length===2){stopTreeMotion();pinchStart=distance(e.touches[0],e.touches[1]);pinchZoom=treeZoom;panStart=null;moved=false;}
        else if(e.touches.length===1){
          stopTreeMotion();const t=e.touches[0],now=performance.now();lockTreeStageScroll(stage);
          panStart={x:t.clientX,y:t.clientY,left:stage.scrollLeft,top:stage.scrollTop,lastX:t.clientX,lastY:t.clientY,lastTime:now,vx:0,vy:0};moved=false;
        }
      },{passive:true});
      stage.addEventListener('touchmove',e=>{
        if(e.touches.length===2&&pinchStart){
          e.preventDefault();const mx=(e.touches[0].clientX+e.touches[1].clientX)/2,my=(e.touches[0].clientY+e.touches[1].clientY)/2;
          applyTreeZoom(pinchZoom*distance(e.touches[0],e.touches[1])/pinchStart,mx,my);
        }else if(e.touches.length===1&&panStart){
          const t=e.touches[0],dx=t.clientX-panStart.x,dy=t.clientY-panStart.y;updateVelocity(panStart,t.clientX,t.clientY);
          if(Math.abs(dx)+Math.abs(dy)>7)moved=true;
          if(moved){e.preventDefault();stage.scrollLeft=panStart.left-dx;stage.scrollTop=panStart.top-dy;}
        }
      },{passive:false});
      const finishTouch=()=>{
        const ended=panStart;pinchStart=0;panStart=null;
        if(ended){if(moved)startTreeInertia(stage,ended.vx,ended.vy);else unlockTreeStageScroll(stage);}
        moved=false;
      };
      stage.addEventListener('touchend',finishTouch,{passive:true});
      stage.addEventListener('touchcancel',finishTouch,{passive:true});
      stage.addEventListener('wheel',e=>{
        if(e.ctrlKey||e.metaKey){e.preventDefault();applyTreeZoom(treeZoom*Math.exp(-e.deltaY*.0022),e.clientX,e.clientY);}
      },{passive:false});
      stage.addEventListener('dblclick',e=>{
        const card=e.target.closest('.person-card,.mini-chip,.child-card,.parent-pill,.sib-pill,.alt-tree-card,.smart10-card');
        if(card){e.preventDefault();centerTreeElement(card,Math.min(TREE_ZOOM_MAX,Math.max(treeZoom*1.22,1.3)));}
      });
      stage.addEventListener('mousedown',e=>{
        if(e.button!==0||e.target.closest('button,input,select,textarea,a,summary'))return;
        stopTreeMotion();lockTreeStageScroll(stage);const now=performance.now();
        zoomPointerState={x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop,lastX:e.clientX,lastY:e.clientY,lastTime:now,vx:0,vy:0,moved:false};
        stage.classList.add('tree-panning');
      });
      window.addEventListener('mousemove',e=>{
        if(!zoomPointerState)return;
        const p=zoomPointerState,dx=e.clientX-p.x,dy=e.clientY-p.y,now=performance.now(),dt=Math.max(8,now-p.lastTime);
        p.vx=p.vx*.58+((p.lastX-e.clientX)/dt)*.42;p.vy=p.vy*.58+((p.lastY-e.clientY)/dt)*.42;
        p.lastX=e.clientX;p.lastY=e.clientY;p.lastTime=now;
        if(Math.abs(dx)+Math.abs(dy)>4)p.moved=true;
        if(p.moved){stage.scrollLeft=p.left-dx;stage.scrollTop=p.top-dy;}
      });
      const stopPan=glide=>{
        const ended=zoomPointerState;zoomPointerState=null;stage.classList.remove('tree-panning');
        if(!ended)return;
        if(glide!==false&&ended.moved)startTreeInertia(stage,ended.vx,ended.vy);else unlockTreeStageScroll(stage);
      };
      window.addEventListener('mouseup',()=>stopPan(true));
      window.addEventListener('blur',()=>stopPan(false));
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
