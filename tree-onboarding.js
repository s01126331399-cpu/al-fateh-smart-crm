const PROFILE_KEY = 'fazara_user_profile_v1';
    let obSelectedMemberId = '';
    let obSelectedParentId = '';

    function onboardingLineage(member) {
      const byId = new Map(members.map(item => [item.id, item]));
      const chain = [];
      let current = member;
      const seen = new Set();
      while (current && !seen.has(current.id) && chain.length < 40) {
        seen.add(current.id);
        chain.push(current.name || '—');
        current = current.parentId ? byId.get(current.parentId) : null;
      }
      return chain.reverse().slice(-6).join(' ← ');
    }

    // Build selected-person summaries with isolated RTL names and LTR numeric IDs.
    function onboardingSelectedMarkup(label, member) {
      const lineage = esc(onboardingLineage(member));
      const memberId = esc(String(member.id).slice(-6));
      return `<span class="ob-selected-label" dir="rtl">${esc(label)}</span><bdi class="ob-selected-lineage" dir="rtl">${lineage}</bdi><span class="ob-selected-separator" aria-hidden="true">·</span><bdi class="ob-selected-id" dir="ltr">#${memberId}</bdi>`;
    }

    // Remove only invisible Unicode direction controls from displayed text.
    function cleanOnboardingText(value) {
      return Array.from(String(value || '')).filter(ch => {
        const cp = ch.codePointAt(0);
        return cp !== 0x061c && cp !== 0x200e && cp !== 0x200f &&
          !(cp >= 0x202a && cp <= 0x202e) && !(cp >= 0x2066 && cp <= 0x2069);
      }).join('').trim();
    }

    // Render ancestry as separate RTL-isolated names; the first ancestor starts at the right edge.
    function onboardingLineageMarkup(member) {
      const byId = new Map(members.map(item => [item.id, item]));
      const chain = [];
      let current = member;
      const seen = new Set();
      while (current && !seen.has(current.id) && chain.length < 40) {
        seen.add(current.id);
        chain.push(cleanOnboardingText(current.name) || '—');
        current = current.parentId ? byId.get(current.parentId) : null;
      }
      return chain.reverse().slice(-6).map((name, index) =>
        (index ? '<span class="ob-lineage-arrow" aria-hidden="true">←</span>' : '') +
        '<bdi class="ob-lineage-part" dir="rtl" lang="ar">' + esc(name) + '</bdi>'
      ).join('');
    }

    function showOnboarding() {
      const ov = document.getElementById('onboardOverlay');
      if (!ov) return;
      // Prefill saved profile if user reopened manually
      try {
        const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
        if (saved && saved.name) {
          (saved.name || '').split(/\s+/).slice(0,5).forEach((part, i) => { const field = document.getElementById(i ? 'obName' + (i + 1) : 'obName'); if (field) field.value = part; });
          document.getElementById('obPhone').value = saved.phone || '';
          document.getElementById('obAddr').value = saved.address || '';
        }
      } catch (e) {}
      ov.classList.remove('hidden');
    }

    function hideOnboarding() {
      document.getElementById('onboardOverlay')?.classList.add('hidden');
    }

    // Apply saved profile on startup (center tree directly on user's name!)
    (function initProfile() {
      try {
        const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
        if (saved && saved.memberId) {
          focusId = saved.memberId;
          const edInp = document.getElementById('editorNameInput');
          if (edInp && saved.name) edInp.value = saved.name;
          renderTree();
        } else {
          // First time opening -> show onboarding!
          setTimeout(showOnboarding, 180);
        }
      } catch (e) {
        setTimeout(showOnboarding, 180);
      }
    })();

    // Wire profile switcher button in header
    document.getElementById('openProfileBtn')?.addEventListener('click', showOnboarding);

    // Search existing names in onboarding
    const obNameInp = document.getElementById('obName');
    const obMatches = document.getElementById('obMatches');
    const obSelWrap = document.getElementById('obSelectedWrap');
    const obSelTxt = document.getElementById('obSelectedTxt');
    const obParentGroup = document.getElementById('obParentGroup');

    if (obNameInp && obMatches) {
      document.querySelectorAll('#obName, #obName2, #obName3, #obName4, #obName5').forEach(field => field.addEventListener('input', () => {
        const q = Array.from(document.querySelectorAll('#obName, #obName2, #obName3, #obName4, #obName5')).map(el => el.value.trim()).filter(Boolean).join(' ').toLowerCase();
        obSelectedMemberId = '';
        obSelWrap.classList.add('hidden');
        obParentGroup.classList.remove('hidden');
        if (!q) { obMatches.classList.add('hidden'); return; }
        const byId = new Map(members.map(m => [m.id, m]));
        const hits = members.filter(m => m.name.toLowerCase().includes(q)).slice(0, 10);
        if (!hits.length) { obMatches.classList.add('hidden'); return; }
        obMatches.innerHTML = hits.map(h => {
          const lineage = onboardingLineage(h);
          return `<div class="ob-match" dir="rtl" data-ob-pick="${h.id}"><span class="ob-match-name" dir="rtl" lang="ar">${esc(h.name.length > 26 ? h.name.slice(0,26)+'…' : h.name)}</span><span class="ob-match-meta" dir="rtl"><bdi class="ob-match-lineage" dir="rtl">${esc(lineage)}</bdi><span class="ob-match-separator" aria-hidden="true">·</span><bdi class="ob-match-id" dir="ltr">#${esc(String(h.id).slice(-6))}</bdi></span></div>`;
        }).join('');
        obMatches.classList.remove('hidden');
      }));

      obMatches.addEventListener('click', (e) => {
        const item = e.target.closest('[data-ob-pick]');
        if (!item) return;
        const id = item.getAttribute('data-ob-pick');
        const mem = members.find(m => m.id === id);
        if (!mem) return;
        obSelectedMemberId = mem.id;
        (mem.name || '').split(/\s+/).slice(0,5).forEach((part, i) => { const field = document.getElementById(i ? 'obName' + (i + 1) : 'obName'); if (field) field.value = part; });
        if (mem.phone) document.getElementById('obPhone').value = mem.phone;
        if (mem.address) document.getElementById('obAddr').value = mem.address;
        obSelTxt.innerHTML = onboardingSelectedMarkup('✓ تم تحديد:', mem);
        obSelWrap.classList.remove('hidden');
        obParentGroup.classList.add('hidden');
        obMatches.classList.add('hidden');
      });

      document.getElementById('obClearSel')?.addEventListener('click', () => {
        obSelectedMemberId = '';
        obSelWrap.classList.add('hidden');
        obParentGroup.classList.remove('hidden');
        obNameInp.focus();
      });
    }

    // Search parent in onboarding (for brand-new relatives)
    const obPInp = document.getElementById('obParentSearch');
    const obPMatches = document.getElementById('obParentMatches');
    const obPSelWrap = document.getElementById('obParentSelectedWrap');
    const obPSelTxt = document.getElementById('obParentSelectedTxt');
    if (obPInp && obPMatches) {
      obPInp.addEventListener('input', () => {
        const q = obPInp.value.trim().toLowerCase();
        obSelectedParentId = '';
        obPSelWrap.classList.add('hidden');
        if (!q) { obPMatches.classList.add('hidden'); return; }
        const byId = new Map(members.map(m => [m.id, m]));
        const hits = members.filter(m => m.name.toLowerCase().includes(q)).slice(0, 10);
        if (!hits.length) { obPMatches.classList.add('hidden'); return; }
        obPMatches.innerHTML = hits.map(h => {
          const lineageMarkup = onboardingLineageMarkup(h);
          // Strip stray Unicode bidi controls from stored names before displaying them.
          const displayName = cleanOnboardingText(h.name);
          const shortName = displayName.length > 26 ? displayName.slice(0, 26) + '…' : displayName;
          return `<div class="ob-match" dir="rtl" data-ob-parent="${h.id}"><div class="ob-match-name-wrap" dir="rtl"><bdi class="ob-match-name" dir="rtl" lang="ar">${esc(shortName)}</bdi></div><div class="ob-match-meta ob-parent-match-meta" dir="rtl"><div class="ob-match-lineage ob-match-lineage-flow" dir="rtl">${lineageMarkup}</div><div class="ob-match-id-line" dir="rtl"><span class="ob-match-separator" aria-hidden="true">·</span><bdi class="ob-match-id" dir="ltr">#${esc(String(h.id).slice(-6))}</bdi></div></div></div>`;
        }).join('');
        obPMatches.classList.remove('hidden');
      });
      obPMatches.addEventListener('click', (e) => {
        const item = e.target.closest('[data-ob-parent]');
        if (!item) return;
        const id = item.getAttribute('data-ob-parent');
        const mem = members.find(m => m.id === id);
        if (!mem) return;
        obSelectedParentId = mem.id;
        obPInp.value = mem.name;
        obPSelTxt.innerHTML = onboardingSelectedMarkup('✓ الأب المحدّد:', mem);
        obPSelWrap.classList.remove('hidden');
        obPMatches.classList.add('hidden');
      });
      document.getElementById('obClearParent')?.addEventListener('click', () => {
        obSelectedParentId = '';
        obPSelWrap.classList.add('hidden');
        obPInp.focus();
      });
    }

    // Enter Tree button -> update existing OR create new under chosen father -> focus directly on user!
    document.getElementById('obEnterBtn')?.addEventListener('click', () => {
      const name = Array.from(document.querySelectorAll('#obName, #obName2, #obName3, #obName4, #obName5')).map(el => el.value.trim()).filter(Boolean).join(' ');
      const phone = (document.getElementById('obPhone').value || '').trim();
      const addr = (document.getElementById('obAddr').value || '').trim();
      if (!name) {
        showToast('اكتب اسمك أولًا');
        document.getElementById('obName').focus();
        return;
      }

      const edInp = document.getElementById('editorNameInput');
      if (edInp) edInp.value = name;
      try { localStorage.setItem(EDITOR_KEY, name); } catch (e) {}

      let targetMember = null;
      if (obSelectedMemberId) {
        targetMember = members.find(m => m.id === obSelectedMemberId);
        if (targetMember) {
          let changed = false;
          if (phone && targetMember.phone !== phone) { targetMember.phone = phone; changed = true; }
          if (addr && targetMember.address !== addr) { targetMember.address = addr; changed = true; }
          if (changed) {
            saveData();
            if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember(targetMember);
            addLog('edit', targetMember.name, 'تحديث بيانات الهاتف / العنوان عند الدخول');
          }
        }
      } else {
        // Not found -> create new member under selected parent (or focusId if not specified)
        const parentId = obSelectedParentId || focusId || 'f_412339';
        const newObj = {
          id: 'm_' + Date.now() + '_' + Math.floor(Math.random() * 999),
          name,
          parentId,
          role: 'عضو مسجّل',
          phone,
          address: addr,
          note: 'أضاف بياناته عند الدخول للموقع'
        };
        members.push(newObj);
        saveData();
        if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember(newObj);
        addLog('add', name, 'تسجيل عضو جديد عند الدخول');
        targetMember = newObj;
      }

      if (targetMember) {
        focusId = targetMember.id;
        try {
          localStorage.setItem(PROFILE_KEY, JSON.stringify({ memberId: targetMember.id, name: targetMember.name, phone, address: addr }));
        } catch (e) {}
      }

      hideOnboarding();
      updateStats();
      renderTree();
      renderDirectory();
      showToast('أهلًا بك يا ' + name + ' — الشجرة مفتوحة على اسمك!');
    });

    document.getElementById('obSkipBtn')?.addEventListener('click', () => {
      hideOnboarding();
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ memberId: 'f_412339', name: 'زائر', skipped: true }));
      } catch (e) {}
    });

    // FAB behavior is handled once by the inline quick-add controller below.
