(()=> {
 const stage=document.getElementById('treeStage'), root=document.getElementById('fluidTreeRoot');
 const bar=document.querySelector('.tree-view-switch');
 if(!stage||!root||!bar||!Array.isArray(members))return;
 const names=['عرض البطاقات الذكي','خريطة أفقية','قائمة مدمجة','بطاقات العائلات','عرض الأجيال الملون','جدول الأب والابن','سلسلة النسب','الفروع القابلة للطي','شبكة الأبناء','دليل أبجدي'];
 const ids=['cards','horizontal','list','families','generations-color','table','lineage','accordion','children-grid','alphabet'];
 names.forEach((n,i)=>{const b=document.createElement('button');b.className='view-btn smart10-view-btn';b.dataset.smart10=ids[i];b.textContent=n;bar.appendChild(b)});
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const map=new Map();members.forEach(m=>{const p=m.parentId||'';if(!map.has(p))map.set(p,[]);map.get(p).push(m)});
 const kids=m=>map.get(m.id)||[], roots=map.get('')||members.filter(m=>!m.parentId);
 const firstName=name=>String(name||'').trim().split(/\s+/)[0]||'—';
 const card=(m,generation)=>'<button class="smart10-card" '+(generation?'data-layout-generation="'+generation+'" ':'')+'title="'+esc(m.name)+'" data-s10-focus="'+esc(m.id)+'">'+esc(firstName(m.name))+'<small>'+(kids(m).length)+' أبناء</small></button>';
 const panel=s=>'<div class="smart10-panel">'+s+'</div>';
 const sections=(arr,title)=>'<section class="smart10-section"><h3>'+title+'</h3><div class="smart10-grid">'+arr.map(m=>card(m)).join('')+'</div></section>';
 function ancestors(m){let a=[],seen=new Set(),p=m;while(p&&p.parentId&&!seen.has(p.parentId)){seen.add(p.parentId);p=members.find(x=>x.id===p.parentId);if(p)a.unshift(p)}return a}
 function descendants(m,depth=0,seen=new Set()){if(depth>12||seen.has(m.id))return card(m);let s=new Set(seen);s.add(m.id);return '<details class="smart10-section" data-layout-generation="'+(depth+1)+'" '+(depth===0?'open':'')+'><summary>'+card(m)+'</summary><div class="smart10-grid">'+kids(m).map(k=>descendants(k,depth+1,s)).join('')+'</div></details>'}
 function draw(id){
 bar.querySelectorAll('[data-smart10]').forEach(b=>b.classList.toggle('active',b.dataset.smart10===id));
 root.classList.remove('whole-tree-root');root.style.minWidth='0';
 let html='';
 if(id==='cards')html=sections(members,'كل الأفراد — بطاقات ذكية');
 if(id==='horizontal')html='<div class="smart10-flow">'+roots.map(m=>'<div>'+card(m,1)+'<div class="smart10-flow">'+kids(m).map(k=>'<span class="smart10-arrow">←</span>'+card(k,2)).join('')+'</div></div>').join('')+'</div>';
 if(id==='list')html='<div class="smart10-panel">'+members.map(m=>'<div class="smart10-row">'+card(m)+'<span class="smart10-arrow">↳ الأب:</span>'+card(members.find(p=>p.id===m.parentId)||m)+'</div>').join('')+'</div>';
 if(id==='families')html=roots.map(m=>sections([m,...kids(m)],'عائلة '+firstName(m.name))).join('');
 if(id==='generations-color'){let lv=new Map(),q=roots.map(m=>({m,g:1})),seen=new Set();while(q.length){let x=q.shift();if(seen.has(x.m.id))continue;seen.add(x.m.id);if(!lv.has(x.g))lv.set(x.g,[]);lv.get(x.g).push(x.m);kids(x.m).forEach(k=>q.push({m:k,g:x.g+1}))}html=[...lv].map(([g,a])=>sections(a,'الجيل '+g+' · '+a.length+' فرد')).join('')}
 if(id==='table')html='<table class="smart10-table"><thead><tr><th>الاسم</th><th>الأب</th><th>عدد الأبناء</th></tr></thead><tbody>'+members.map(m=>'<tr><td>'+card(m)+'</td><td>'+esc(firstName((members.find(p=>p.id===m.parentId)||{}).name||'—'))+'</td><td>'+kids(m).length+'</td></tr>').join('')+'</tbody></table>';
 if(id==='lineage')html=sections(members.filter(m=>!kids(m).length||!m.parentId),'الأصول ونهايات الفروع')+'<div class="smart10-grid">'+members.map(m=>'<div class="smart10-section">'+ancestors(m).map(card).join('<span class="smart10-arrow"> ← </span>')+'<span class="smart10-arrow"> ← </span>'+card(m)+'</div>').join('')+'</div>';
 if(id==='accordion')html='<div class="smart10-panel">'+roots.map(m=>descendants(m)).join('')+'</div>';
 if(id==='children-grid')html=members.filter(m=>kids(m).length).map(m=>sections(kids(m),'أبناء '+m.name)).join('');
 if(id==='alphabet'){let groups=new Map();members.slice().sort((a,b)=>a.name.localeCompare(b.name,'ar')).forEach(m=>{let k=(m.name||'').trim().charAt(0)||'؟';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m)});html=[...groups].map(([k,a])=>sections(a,'حرف '+k)).join('')}
 root.innerHTML=panel(html);
 }
 bar.addEventListener('click',e=>{let b=e.target.closest('[data-smart10]');if(b)draw(b.dataset.smart10)});
 root.addEventListener('click',e=>{let b=e.target.closest('[data-s10-focus]');if(!b)return;focusId=b.dataset.s10Focus;showWholeTree=false;inlineMode='';renderTree();document.querySelector('.tree-canvas')?.scrollIntoView({behavior:'smooth',block:'start'})});
})();
