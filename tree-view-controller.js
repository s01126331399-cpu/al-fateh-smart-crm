(() => {
  const stage = document.getElementById('treeStage');
  const root = document.getElementById('fluidTreeRoot');
  if (!stage || !root || !Array.isArray(members)) return;
  let mode = 'original';
  const bar = document.createElement('div');
  bar.className = 'tree-view-switch no-print';
  bar.innerHTML = '<label for="single-tree-view" style="color:#1d4ed8;font-size:12px;font-weight:800">عرض الشجرة:</label><select id="single-tree-view" style="width:auto;min-width:170px;background:#fff;color:#1e3a5f;border:1px solid #bfdbfe;border-radius:10px;padding:7px 10px;font-weight:700"><option value="original">العرض الرئيسي</option><option value="branches">عرض الفروع المتفرعة</option><option value="generations">عرض الأجيال</option></select>';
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
    return '<div class="alt-tree-branch"><details '+(depth<1?'open':'')+'><summary>'+card(m)+'</summary>'+(kids.length?'<div class="alt-tree-children">'+kids.map(k=>branch(k,next,depth+1)).join('')+'</div>':'')+'</details></div>';
  }
  function draw(which){
    mode=which;
    bar.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===which));
    if(which==='original'){renderTree();return;}
    children=childMap();
    root.classList.remove('whole-tree-root');
    root.style.minWidth='0';
    const roots=children.get('')||members.filter(m=>!m.parentId);
    if(which==='branches'){
      root.innerHTML='<div class="alt-tree-view"><h3 style="text-align:center;color:#f5dfb0">الشجرة حسب الفروع — اضغط ＋ لفتح الأبناء</h3><div class="alt-tree-children">'+roots.map(m=>branch(m)).join('')+'</div></div>';
    }else{
      const levels=new Map();let queue=roots.map(m=>({m,g:1}));const seen=new Set();
      while(queue.length){const {m,g}=queue.shift();if(seen.has(m.id))continue;seen.add(m.id);if(!levels.has(g))levels.set(g,[]);levels.get(g).push(m);(children.get(m.id)||[]).forEach(k=>queue.push({m:k,g:g+1}));}
      root.innerHTML='<div class="alt-tree-view"><h3 style="text-align:center;color:#f5dfb0">عرض الأجيال — كل جيل في صف مستقل</h3>'+[...levels.entries()].map(([g,arr])=>'<section class="alt-generation"><h3>الجيل '+g+' · '+arr.length+' فرد</h3><div class="alt-generation-members">'+arr.map(m=>'<button class="btn-light btn-sm" data-tree-focus="'+escView(m.id)+'">'+escView(m.name)+'</button>').join('')+'</div></section>').join('')+'</div>';
    }
  }
  bar.querySelector('#single-tree-view').addEventListener('change',e=>draw(e.target.value));
  root.addEventListener('click',e=>{const b=e.target.closest('[data-tree-focus]');if(!b)return;focusId=b.dataset.treeFocus;showWholeTree=false;inlineMode='';draw('original');document.querySelector('.tree-canvas')?.scrollIntoView({behavior:'smooth',block:'start'});});
})();
