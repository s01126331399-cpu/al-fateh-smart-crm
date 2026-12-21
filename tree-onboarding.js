const PROFILE_KEY = 'fazara_user_profile_v1';
    let obSelectedMemberId = '';

    // Build selected-person summaries with isolated RTL names and LTR numeric IDs.
    function onboardingSelectedMarkup(label, member) {
      const memberId = esc(String(member.id).slice(-6));
      return `<span class="ob-selected-label" dir="rtl">${esc(label)}</span><span class="ob-selected-lineage-flow" dir="rtl">${onboardingLineageMarkup(member)}</span><span class="ob-selected-separator" aria-hidden="true">·</span><bdi class="ob-selected-id" dir="ltr">#${memberId}</bdi>`;
    }

    // Remove only invisible Unicode direction controls from displayed text.
    function cleanOnboardingText(value) {
      return Array.from(String(value || '')).filter(ch => {
        const cp = ch.codePointAt(0);
        return cp !== 0x061c && cp !== 0x200e && cp !== 0x200f &&
          !(cp >= 0x202a && cp <= 0x202e) && !(cp >= 0x2066 && cp <= 0x2069);
      }).join('').trim();
    }

    // Normalize Arabic words and digits so all five name fields search the same index.
    function normalizeOnboardingSearch(value) {
      return cleanOnboardingText(value)
        .toLocaleLowerCase('ar')
        .normalize('NFC')
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/[ىئ]/g, 'ي')
        .replace(/[ؤ]/g, 'و')
        .replace(/[ة]/g, 'ه')
        .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
        .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    }

    function getOnboardingSearchPath(member, byId) {
      const path = [];
      const seen = new Set();
      let current = member;
      while (current && !seen.has(current.id) && path.length < 40) {
        seen.add(current.id);
        path.push(current);
        current = current.parentId ? byId.get(current.parentId) : null;
      }
      // Keep the path in display/search order: selected person, father, then ancestors.
      return path;
    }

    function scoreOnboardingMember(member, queryTokens, byId) {
      const path = getOnboardingSearchPath(member, byId);
      const ownWords = normalizeOnboardingSearch(member.name).split(' ').filter(Boolean);
      const ancestorWords = path.slice(1)
        .flatMap(person => normalizeOnboardingSearch(person.name).split(' ').filter(Boolean));
      let score = 0;

      for (const token of queryTokens) {
        const ownMatch = ownWords.some(word => word === token) ? 50
          : ownWords.some(word => word.startsWith(token)) ? 36
          : ownWords.some(word => word.includes(token)) ? 22 : 0;
        const ancestorMatch = ancestorWords.some(word => word === token) ? 26
          : ancestorWords.some(word => word.startsWith(token)) ? 18
          : ancestorWords.some(word => word.includes(token)) ? 10 : 0;
        const best = Math.max(ownMatch, ancestorMatch);
        if (!best) return 0;
        score += best;
      }

      if (queryTokens.every(token => ownWords.some(word => word === token))) score += 35;
      if (normalizeOnboardingSearch(member.name).includes(queryTokens.join(' '))) score += 24;
      return score;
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
      // Keep one isolated RTL phrase so the first item (the selected person)
      // is always placed at the right edge, followed by father and ancestors to the left.
      return '<bdi class="ob-lineage-chain" dir="rtl" lang="ar">' +
        esc(chain.slice(0, 6).join(' ← ')) +
        '</bdi>';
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

    // One shared smart search across all five name fields.
    // Each filled field contributes independent terms; all terms must match the
    // person's own name and/or any linked ancestor, regardless of field order.
    const obNameFields = ['obName', 'obName2', 'obName3', 'obName4', 'obName5']
      .map(id => document.getElementById(id)).filter(Boolean);
    const obNameInp = document.getElementById('obName');
    const obMatches = document.getElementById('obMatches');
    const obSelWrap = document.getElementById('obSelectedWrap');
    const obSelTxt = document.getElementById('obSelectedTxt');

    function runOnboardingSmartSearch() {
      if (!obMatches) return;
      obSelectedMemberId = '';
      obSelWrap?.classList.add('hidden');

      const queryTokens = [...new Set(obNameFields
        .flatMap(field => normalizeOnboardingSearch(field.value).split(' '))
        .filter(Boolean))];

      if (!queryTokens.length) {
        obMatches.classList.add('hidden');
        obMatches.innerHTML = '';
        return;
      }

      const byId = new Map(members.map(member => [member.id, member]));
      const hits = members.map(member => ({
        member: member,
        score: scoreOnboardingMember(member, queryTokens, byId)
      })).filter(result => result.score > 0)
        .sort((a, b) => b.score - a.score ||
          String(a.member.name).localeCompare(String(b.member.name), 'ar'))
        .slice(0, 10);

      if (!hits.length) {
        obMatches.innerHTML = '<div class="tree-search-empty" dir="rtl">لا توجد نتائج تجمع كل الأسماء المكتوبة. جرّب اسمًا آخر أو احذف كلمة من إحدى الخانات.</div>';
        obMatches.classList.remove('hidden');
        return;
      }

      obMatches.innerHTML = hits.map(({ member }) => {
        const displayName = cleanOnboardingText(member.name);
        const shortName = displayName.length > 26 ? displayName.slice(0, 26) + '…' : displayName;
        const lineageMarkup = onboardingLineageMarkup(member);
        return '<div class="ob-match" dir="rtl" data-ob-pick="' + esc(member.id) + '">' +
          '<div class="ob-match-name-wrap" dir="rtl"><bdi class="ob-match-name" dir="rtl" lang="ar">' + esc(shortName) + '</bdi></div>' +
          '<div class="ob-match-meta ob-member-match-meta" dir="rtl">' +
            '<div class="ob-match-lineage ob-match-lineage-flow" dir="rtl">' + lineageMarkup + '</div>' +
            '<div class="ob-match-id-line" dir="rtl"><span class="ob-match-separator" aria-hidden="true">·</span><bdi class="ob-match-id" dir="ltr">#' + esc(String(member.id).slice(-6)) + '</bdi></div>' +
          '</div></div>';
      }).join('');
      obMatches.classList.remove('hidden');
    }

    if (obNameInp && obMatches) {
      obNameFields.forEach(field => {
        field.setAttribute('dir', 'rtl');
        field.style.setProperty('direction', 'rtl', 'important');
        field.style.setProperty('text-align', 'right', 'important');
        field.addEventListener('input', runOnboardingSmartSearch);
      });

      obMatches.addEventListener('click', (e) => {
        const item = e.target.closest('[data-ob-pick]');
        if (!item) return;
        const id = item.getAttribute('data-ob-pick');
        const mem = members.find(member => member.id === id);
        if (!mem) return;
        obSelectedMemberId = mem.id;
        const parts = String(mem.name || '').trim().split(/\s+/).slice(0, 5);
        obNameFields.forEach((field, index) => { field.value = parts[index] || ''; });
        if (mem.phone) document.getElementById('obPhone').value = mem.phone;
        if (mem.address) document.getElementById('obAddr').value = mem.address;
        obSelTxt.innerHTML = onboardingSelectedMarkup('✓ تم تحديد:', mem);
        obSelWrap.classList.remove('hidden');
        obMatches.classList.add('hidden');
      });

      document.getElementById('obClearSel')?.addEventListener('click', () => {
        obSelectedMemberId = '';
        obSelWrap.classList.add('hidden');
        obNameInp.focus();
      });
    }

    // Enter Tree button -> update existing OR create new under chosen father -> focus directly on user!
    document.getElementById('obEnterBtn')?.addEventListener('click', () => {
      if (!obSelectedMemberId) {
        showToast('اختر اسمًا موجودًا في الشجرة أولًا. إنشاء حساب جديد وتأكيد الهاتف يتم من زر «دخول بالموبايل».');
        document.getElementById('reviewAuthBtn')?.click();
        return;
      }

      const targetMember = members.find(member => String(member.id) === String(obSelectedMemberId));
      if (!targetMember) {
        showToast('تعذر العثور على الاسم المختار. ابحث عنه مرة أخرى.');
        return;
      }

      // This legacy form is now navigation-only. It must never create or update cloud records.
      focusId = targetMember.id;
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({
          memberId: targetMember.id,
          name: targetMember.name
        }));
      } catch (e) {}

      hideOnboarding();
      updateStats();
      renderTree();
      renderDirectory();
      showToast('أهلًا بك يا ' + targetMember.name + ' — تم فتح الشجرة على اسمك. لتقييم الأسماء استخدم دخول الموبايل.');
    });

    document.getElementById('obSkipBtn')?.addEventListener('click', () => {
      hideOnboarding();
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ memberId: 'f_412339', name: 'زائر', skipped: true }));
      } catch (e) {}
    });

    // FAB behavior is handled once by the inline quick-add controller below.
