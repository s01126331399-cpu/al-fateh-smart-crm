(() => {
  const root = document.getElementById('fluidTreeRoot');
  if (!root) return;

  const cleanName = value => {
    const token = String(value || '').trim().match(/[\\u0600-\\u06FF]+|[A-Za-z]+/);
    return token ? token[0] : '';
  };
  const escapeHtml = value => String(value || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function findPersonCard(trigger, personId) {
    const directCard = trigger ? trigger.closest('.person-card, .mini-chip') : null;
    if (directCard) return directCard;
    const action = root.querySelector('[data-smart-actions="' + CSS.escape(personId) + '"]');
    return action ? action.closest('.person-card, .mini-chip') : null;
  }

  function placePanel(panel, card, kind) {
    const branchNode = card.closest('.branch-node');
    const rootBranch = card.closest('.whole-tree-branch');

    if (kind === 'child') {
      // Keep the quick-add card immediately under its father, before existing descendants.
      if (branchNode) {
        const children = [...branchNode.children].find(el => el.classList.contains('children-stack'));
        branchNode.insertBefore(panel, children || null);
        return;
      }
      if (rootBranch) {
        const branches = [...rootBranch.children].find(el => el.classList.contains('whole-tree-branches'));
        rootBranch.insertBefore(panel, branches || null);
        return;
      }
      card.parentElement.insertBefore(panel, card.nextElementSibling);
      return;
    }

    // A sibling is inserted beside the selected member in the same sibling row.
    if (branchNode && branchNode.parentElement) {
      branchNode.after(panel);
      return;
    }
    if (rootBranch && rootBranch.parentElement) {
      rootBranch.after(panel);
      return;
    }
    const wrapper = card.parentElement;
    if (wrapper && wrapper.parentElement) wrapper.after(panel);
    else card.after(panel);
  }

  function updatePanel(panel, card) {
    const kind = panel.dataset.kind || 'child';
    panel.querySelectorAll('[data-inline-add-kind]').forEach(button => {
      const active = button.dataset.inlineAddKind === kind;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const title = panel.querySelector('[data-inline-add-title]');
    if (title) title.textContent = kind === 'child'
      ? 'إضافة ابن أسفل ' + (panel.dataset.targetName || 'الشخص')
      : 'إضافة أخ بجوار ' + (panel.dataset.targetName || 'الشخص');
    const name = panel.querySelector('[name="inlineMemberName"]');
    if (name) name.placeholder = kind === 'child' ? 'اسم الابن الجديد' : 'اسم الأخ الجديد';
    placePanel(panel, card, kind);
  }

  function openPanel(personId, trigger) {
    const person = members.find(member => member.id === personId);
    if (!person) return;
    const card = findPersonCard(trigger, personId);
    if (!card) {
      showToast('تعذر تحديد مكان البطاقة في العرض الحالي');
      return;
    }

    root.querySelectorAll('.smart-inline-add-card').forEach(item => item.remove());
    const panel = document.createElement('section');
    panel.className = 'smart-inline-add-card no-print';
    panel.dataset.targetId = personId;
    panel.dataset.targetName = cleanName(person.name);
    panel.dataset.kind = trigger && trigger.getAttribute('data-inline-kind') || 'child';
    panel.innerHTML = `
      <div class="smart-inline-add-head">
        <span class="smart-inline-add-mark">＋</span>
        <strong data-inline-add-title>إضافة ابن أسفل ${escapeHtml(cleanName(person.name))}</strong>
        <button type="button" class="smart-inline-add-close" data-inline-add-cancel aria-label="إغلاق">×</button>
      </div>
      <div class="smart-inline-add-kind" role="group" aria-label="نوع الإضافة">
        <button type="button" data-inline-add-kind="child" class="active" aria-pressed="true">ابن ↓</button>
        <button type="button" data-inline-add-kind="sibling" aria-pressed="false">أخ ↔</button>
      </div>
      <form class="smart-inline-add-form">
        <input name="inlineMemberName" type="text" maxlength="60" autocomplete="off" placeholder="اسم الابن الجديد" required />
        <input name="inlineMemberPhone" type="tel" maxlength="25" autocomplete="off" placeholder="أدخل الرقم المحلي" />
        <input name="inlineMemberAddress" type="text" maxlength="100" autocomplete="off" placeholder="القرية / العنوان (اختياري)" />
        <div class="smart-inline-add-actions">
          <button type="submit" class="smart-inline-save">حفظ الفرد ✓</button>
          <button type="button" class="smart-inline-cancel" data-inline-add-cancel>إلغاء</button>
        </div>
      </form>
    `;
    root.appendChild(panel);
    updatePanel(panel, card);
    const input = panel.querySelector('[name="inlineMemberName"]');
    if (input) {
      input.focus({ preventScroll: true });
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }

  root.addEventListener('click', event => {
    const deleteButton = event.target.closest('[data-del]');
    if (deleteButton && root.contains(deleteButton)) {
      event.preventDefault(); event.stopPropagation();
      const targetId = deleteButton.getAttribute('data-del');
      const target = members.find(member => String(member.id) === String(targetId));
      if (!target) { showToast('تعذر العثور على العضو'); return; }
      const descendants = [];
      const collect = id => members.filter(member => String(member.parentId || '') === String(id)).forEach(child => { descendants.push(child); collect(child.id); });
      collect(target.id);
      const total = descendants.length + 1;
      if (!window.confirm('حذف «' + target.name + '»' + (descendants.length ? ' وكل أبنائه وأحفاده (' + total + ' أفراد)' : '') + '؟ لا يمكن التراجع.')) return;
      const removed = members.filter(member => [target.id, ...descendants.map(x => x.id)].includes(member.id));
      const removeIds = new Set(removed.map(member => member.id));
      members = members.filter(member => !removeIds.has(member.id)); window.members = members; saveData();
      if (typeof window.cloudDeleteMember === 'function') removed.forEach(member => window.cloudDeleteMember(member.id));
      addLog('delete', target.name, 'حذف العضو وذريته (' + total + ' أفراد)');
      root.querySelectorAll('.smart-inline-add-card').forEach(panel => { if (removeIds.has(panel.dataset.targetId)) panel.remove(); });
      refreshAll(); showToast('تم الحذف'); return;
    }

    const trigger = event.target.closest('[data-open-add-menu], [data-add-under], [data-inline-open-add]');
    if (trigger && root.contains(trigger)) {
      event.preventDefault();
      const personId = trigger.getAttribute('data-open-add-menu') || trigger.getAttribute('data-add-under') || trigger.getAttribute('data-inline-open-add');
      openPanel(personId, trigger);
      const panel = root.querySelector('.smart-inline-add-card');
      const requestedKind = trigger.getAttribute('data-inline-kind');
      if (panel && requestedKind) {
        panel.dataset.kind = requestedKind;
        updatePanel(panel, findPersonCard(trigger, personId));
      }
      return;
    }

    const kindButton = event.target.closest('[data-inline-add-kind]');
    if (kindButton && root.contains(kindButton)) {
      const panel = kindButton.closest('.smart-inline-add-card');
      const card = panel && findPersonCard(null, panel.dataset.targetId);
      if (!panel || !card) return;
      panel.dataset.kind = kindButton.dataset.inlineAddKind;
      updatePanel(panel, card);
      panel.querySelector('[name="inlineMemberName"]')?.focus({ preventScroll: true });
      return;
    }

    if (event.target.closest('[data-inline-add-cancel]')) {
      event.target.closest('.smart-inline-add-card')?.remove();
    }
  });

  root.addEventListener('submit', event => {
    const form = event.target.closest('.smart-inline-add-form');
    if (!form) return;
    event.preventDefault();

    const panel = form.closest('.smart-inline-add-card');
    const targetId = panel && panel.dataset.targetId;
    const target = members.find(member => member.id === targetId);
    if (!panel || !target) {
      panel?.remove();
      showToast('تعذر العثور على الشخص المرتبط بالإضافة');
      return;
    }

    const name = cleanName(form.querySelector('[name="inlineMemberName"]')?.value);
    const phone = String(form.querySelector('[name="inlineMemberPhone"]')?.value || '').trim();
    const address = String(form.querySelector('[name="inlineMemberAddress"]')?.value || '').trim();
    if (!name) {
      form.querySelector('[name="inlineMemberName"]')?.focus();
      showToast('اكتب اسمًا صحيحًا من فضلك');
      return;
    }

    const kind = panel.dataset.kind || 'child';
    const parentId = kind === 'sibling' ? (target.parentId || 'p_sul') : target.id;
    const createdTs = Date.now();
    const createdAt = new Date(createdTs).toISOString();
    const newMember = {
      id: 'p_' + createdTs + '_' + Math.floor(Math.random() * 999),
      name,
      parentId,
      role: kind === 'sibling' ? 'أخ / فرد جديد' : 'ابن / فرد جديد'
    };
    const privateInfo = {
      id: newMember.id,
      phone,
      address,
      note: '',
      phoneAddedAt: phone ? createdAt : '',
      phoneUpdatedAt: phone ? createdAt : '',
      createdAt,
      createdTs
    };

    members.push(newMember);
    if (typeof window.upsertPrivateMemberData === 'function') window.upsertPrivateMemberData(privateInfo);
    saveData();
    expandedNodes.add(parentId);
    if (typeof window.cloudSaveMember === 'function') {
      window.cloudSaveMember({ ...newMember, ...privateInfo });
    }
    const parent = members.find(member => member.id === parentId);
    addLog('add', name, `أُضيف كـ${kind === 'sibling' ? 'أخ' : 'ابن'} تحت «${parent ? parent.name : 'الجد'}»`);
    panel.remove();
    refreshAll();
    showToast('تمت إضافة «' + name + '» بنجاح ✓');
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') root.querySelectorAll('.smart-inline-add-card').forEach(panel => panel.remove());
  });
})();