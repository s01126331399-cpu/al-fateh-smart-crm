(() => {
  const overlay = document.getElementById('memberDetailsOverlay');
  const body = document.getElementById('memberDetailsBody');
  if (!overlay || !body) return;
  let activeId = '';
  const esc = value => String(value || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const getMembers = () => Array.isArray(window.members) ? window.members : [];
  const openDetails = id => {
    const list = getMembers();
    const person = list.find(m => String(m.id) === String(id));
    if (!person) return;
    activeId = person.id;
    const byId = new Map(list.map(m => [m.id,m]));
    const parent = person.parentId ? byId.get(person.parentId) : null;
    const children = list.filter(m => m.parentId === person.id);
    const siblings = person.parentId ? list.filter(m => m.parentId === person.parentId && m.id !== person.id) : [];
    const row = (label,value) => value ? '<div class="member-detail-row"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>' : '';
    const privateInfo = typeof window.getPrivateMemberFields === 'function' ? window.getPrivateMemberFields(person.id) : {};
    const phone = String(privateInfo.phone || '').trim();
    body.innerHTML = '<div class="member-detail-name">'+esc(person.name)+'</div>'+
      '<div class="member-detail-facts">'+row('الاسم الكامل',person.name)+row('الأب / الأصل',parent ? parent.name : 'الجذر الأعلى')+row('الصفة',person.role)+row('الهاتف',phone)+row('العنوان',privateInfo.address)+row('ملاحظات',privateInfo.note)+row('عدد الأبناء',children.length)+row('الإخوة',siblings.length)+'</div>'+
      (phone ? '<a class="member-detail-call" href="tel:'+esc(phone)+'">📞 اتصال مباشر</a>' : '')+
      '<div class="member-detail-relatives">'+(children.length ? '<h3>الأبناء</h3><div class="member-detail-chips">'+children.slice(0,60).map(m=>'<button type="button" data-detail-relative="'+esc(m.id)+'">'+esc(m.name)+'</button>').join('')+'</div>' : '')+
      (siblings.length ? '<h3>الإخوة</h3><div class="member-detail-chips">'+siblings.slice(0,60).map(m=>'<button type="button" data-detail-relative="'+esc(m.id)+'">'+esc(m.name)+'</button>').join('')+'</div>' : '')+'</div>';
    overlay.classList.remove('hidden');
  };
  const close = () => overlay.classList.add('hidden');
  document.getElementById('closeMemberDetails')?.addEventListener('click',close);
  overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!overlay.classList.contains('hidden'))close();});
  body.addEventListener('click',e=>{const b=e.target.closest('[data-detail-relative]');if(b)openDetails(b.getAttribute('data-detail-relative'));});
  document.getElementById('detailsJumpBtn')?.addEventListener('click',()=>{
    if(!activeId)return;
    if(typeof focusId!=='undefined')focusId=activeId;
    if(typeof showWholeTree!=='undefined')showWholeTree=false;
    if(typeof renderTree==='function')renderTree();
    close();
    setTimeout(()=>document.querySelector('#fluidTreeRoot [data-focus="'+CSS.escape(activeId)+'"],#fluidTreeRoot [data-tree-focus="'+CSS.escape(activeId)+'"]')?.scrollIntoView({behavior:'smooth',block:'center',inline:'center'}),80);
  });
  document.getElementById('detailsEditBtn')?.addEventListener('click',()=>{
    if(!activeId)return;
    document.querySelector('#fluidTreeRoot [data-edit="'+CSS.escape(activeId)+'"],#directoryGrid [data-edit="'+CSS.escape(activeId)+'"]')?.click();
    close();
  });
  ['fluidTreeRoot','directoryGrid'].forEach(id=>{
    document.getElementById(id)?.addEventListener('click',e=>{
      const button=e.target.closest('[data-details]');
      if(button){e.preventDefault();e.stopPropagation();openDetails(button.getAttribute('data-details'));return;}
      const card=e.target.closest('.person-card,.mini-chip');
      if(!card||e.target.closest('button,a,input,select,textarea,[data-edit],[data-add-under],[data-del],[data-toggle-branch],[data-open-add-menu]'))return;
      const action=card.querySelector('[data-details]');
      if(action)openDetails(action.getAttribute('data-details'));
    });
  });
})();
