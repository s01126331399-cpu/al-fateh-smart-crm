(() => {
  const stage = document.getElementById('treeStage');
  const root = document.getElementById('fluidTreeRoot');
  if (!stage || !root || !Array.isArray(members)) return;
  let mode = 'original';
  const bar = document.createElement('div');
  bar.className = 'tree-view-switch no-print';
  bar.innerHTML = '<label for="single-tree-view" style="color:#1d4ed8;font-size:12px;font-weight:800">عرض الشجرة:</label><select id="single-tree-view" style="width:auto;min-width:170px;background:#fff;color:#1e3a5f;border:1px solid #bfdbfe;border-radius:10px;padding:7px 10px;font-weight:700"><option value="generations">ترتيب الأجيال — صفوف أفقية</option><option value="original" selected>العرض الرئيسي</option><option value="branches">عرض الفروع المتفرعة</option><option value="radial-sunburst">عرض دائري شعاعي</option><option value="generation-swimlanes">مسارات الأجيال الزمنية</option><option value="outline-explorer">مستكشف الشجرة العمودي</option><option value="branch-spotlight">التركيز على السلالة</option><option value="branch-compare">مقارنة الفروع الكبرى</option><option value="branch-treemap">خريطة كثافة الفروع</option><option value="lineage-chain">سلسلة النسب المباشر</option><option value="nuclear-families">الأسر النووية</option><option value="print-poster">ملصق جاهز للطباعة</option><option value="alphabetical-directory">الفهرس الأبجدي الكامل</option></select>';
  stage.parentNode.insertBefore(bar, stage);
  const escView = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const childMap = () => {
    const map = new Map();
    members.forEach(m=>{const p=m.parentId||'';if(!map.has(p))map.set(p,[]);map.get(p).push(m);});
    return map;
  };
  const card = m => '<button class="alt-tree-card" data-tree-focus="'+escView(m.id)+'">'+escView(m.name)+'<small>'+(children.get(m.id)||[]).length+' أبناء</small></button>';
  let children;
  function branch(m,seen=new Set(),depth=0){
    if(depth>35||seen.has(m.id))return card(m);
    const next=new Set(seen);next.add(m.id);
    const kids=children.get(m.id)||[];
    return '<div class="alt-tree-branch" data-layout-generation="'+(depth+1)+'"><details '+(depth<1?'open':'')+'><summary>'+card(m)+'</summary>'+(kids.length?'<div class="alt-tree-children">'+kids.map(k=>branch(k,next,depth+1)).join('')+'</div>':'')+'</details></div>';
  }
  function draw(which){
    mode=which;
    const selector=bar.querySelector('#single-tree-view');
    if(selector) selector.value=which;
    bar.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===which));
    if(which==='original'){renderTree();return;}
    children=childMap();
    root.classList.remove('whole-tree-root');
    root.style.minWidth='0';
    const roots=children.get('')||members.filter(m=>!m.parentId);
    if(which==='branches'){
      root.innerHTML='<div class="alt-tree-view"><h3 style="text-align:center;color:#f5dfb0">الشجرة حسب الفروع — اضغط ＋ لفتح الأبناء</h3><div class="alt-tree-children">'+roots.map(m=>branch(m)).join('')+'</div></div>';
    }else{
      const knownIds=new Set(members.map(m=>m.id));
      const actualRoots=members.filter(m=>!m.parentId||!knownIds.has(m.parentId));
      const levels=new Map();
      const seen=new Set();
      const queue=(actualRoots.length?actualRoots:(members.length?[members[0]]:[])).map(m=>({m,g:1}));
      while(queue.length){
        const item=queue.shift();
        if(seen.has(item.m.id))continue;
        seen.add(item.m.id);
        if(!levels.has(item.g))levels.set(item.g,[]);
        levels.get(item.g).push(item.m);
        (children.get(item.m.id)||[]).forEach(k=>queue.push({m:k,g:item.g+1}));
      }
      members.forEach(m=>{if(!seen.has(m.id)){const g=Math.max(1,levels.size+1);if(!levels.has(g))levels.set(g,[]);levels.get(g).push(m);seen.add(m.id);}});
      const rows=[...levels.entries()].sort((a,b)=>a[0]-b[0]).map(([g,arr])=>{
        const tone=((g-1)%8)+1;
        const people=arr.map(m=>'<button type="button" class="btn-light btn-sm generation-person" title="'+escView(m.name)+'" data-tree-focus="'+escView(m.id)+'">'+escView(String(m.name||'').trim().split(/\\s+/)[0]||'—')+'</button>').join('');
        return '<section class="alt-generation generation-row gen-tone-'+tone+'" data-generation="'+g+'"><h3>الجيل '+g+' · '+arr.length+' فرد</h3><div class="alt-generation-members">'+people+'</div></section>';
      }).join('');
      root.innerHTML='<div class="alt-tree-view generation-rows"><h3 style="text-align:center;color:#1d4ed8">ترتيب الأجيال — كل جيل في صف أفقي مستقل</h3>'+rows+'</div>';
    }
  }
  bar.querySelector('#single-tree-view').addEventListener('change',e=>{if(window.renderExtraTreeView&&window.renderExtraTreeView(e.target.value))return;draw(e.target.value);});
  window.applyTreeViewMode = () => { if(mode!=='original') draw(mode); };
  root.addEventListener('click',e=>{const b=e.target.closest('[data-tree-focus]');if(!b)return;focusId=b.dataset.treeFocus;showWholeTree=false;inlineMode='';draw('original');document.querySelector('.tree-canvas')?.scrollIntoView({behavior:'smooth',block:'start'});});
  draw('original');
})();
