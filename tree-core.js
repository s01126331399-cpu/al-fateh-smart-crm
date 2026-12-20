const LINEAGE_77 = window.LINEAGE_77;
    const DEFAULT_MEMBERS = window.DEFAULT_MEMBERS;



    const MEMBERS_KEY = 'fazara_hub_members_v5_full';
    const LOGS_KEY = 'fazara_hub_logs_v1';
    const EDITOR_KEY = 'fazara_hub_editor_v1';

    let members = [];
    let logs = [];
    let auditEvents = [];
    let lineageFilter = 'all';

    function loadData() {
      try {
        const m = localStorage.getItem(MEMBERS_KEY);
        const storedMembers = m ? JSON.parse(m) : null;
        // Recover from an empty/corrupt local cache: an empty array must not erase the published family tree.
        members = Array.isArray(storedMembers) && storedMembers.length ? storedMembers : DEFAULT_MEMBERS.slice();
      } catch (e) { members = DEFAULT_MEMBERS.slice(); }

      try {
        const l = localStorage.getItem(LOGS_KEY);
        logs = l ? JSON.parse(l) : [
          { id: 'l0', type: 'add', editor: 'سليمان رمضان', target: 'شجرة العائلة', detail: 'استيراد الشجرة الكاملة من ملفات CSV الرسمية لقبيلة فزارة (505 فردًا مترابطًا + عمود النسب الكامل حتى آدم عليه السلام)', time: new Date().toLocaleString('ar-EG') }
        ];
      } catch (e) { logs = []; }

      try {
        const ed = localStorage.getItem(EDITOR_KEY);
        if (ed) document.getElementById('editorNameInput').value = ed;
      } catch (e) {}
    }

    function saveData() {
      try {
        localStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
        localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
      } catch (e) {}
      // Cloud sync now happens per-document (fazara_members & fazara_logs collections)
    }

    window.getSeedMembers = () => (members && members.length ? members : DEFAULT_MEMBERS);
// Never infer a person's father from name similarity or array order.
    // Missing-parent records remain visible as separate roots until their lineage is verified.
    window.applyRemoteData = function(remoteMembers, remoteLogs) {
      members = Array.isArray(remoteMembers) && remoteMembers.length ? remoteMembers : DEFAULT_MEMBERS.slice();
      window.members = members;
      logs = remoteLogs;
      try {
        localStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
        localStorage.setItem(LOGS_KEY, JSON.stringify(logs));
      } catch (e) {}
      updateStats();
      renderTree();
      renderDirectory();
      renderLogs();
    };

    function getEditorName() {
      const val = document.getElementById('editorNameInput').value.trim();
      return val || 'زائر غير مسمى';
    }

    function addLog(type, target, detail) {
      const entry = {
        id: 'l_' + Date.now() + '_' + Math.floor(Math.random()*999),
        type,
        editor: getEditorName(),
        target,
        detail,
        time: new Date().toLocaleString('ar-EG'),
        ts: Date.now()
      };
      logs.unshift(entry);
      const auditEntry = { ...entry, eventType: type, recordedAt: new Date().toISOString(), source: 'tree-ui' };
      auditEvents.unshift(auditEntry);
      try { localStorage.setItem('fazara_audit_events_v1', JSON.stringify(auditEvents)); } catch (e) {}
      if (typeof window.cloudSaveAuditEvent === 'function') window.cloudSaveAuditEvent(auditEntry);
      // Keep the full local audit history; Firestore stores each event as its own document.
      saveData();
      if (typeof window.cloudSaveLog === 'function') window.cloudSaveLog(entry);
      renderLogs();
      updateStats();
    }

    function esc(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function initials(name) {
      const parts = String(name || 'ع').trim().split(/\s+/);
      return (parts[0][0] || 'ع') + (parts[1] ? parts[1][0] : '');
    }

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.remove('hidden');
      clearTimeout(window._tt);
      window._tt = setTimeout(() => t.classList.add('hidden'), 2600);
    }

    function updateStats() {
      document.getElementById('statMembers').textContent = members.length;
      document.getElementById('statPhones').textContent = members.filter(m => m.phone && m.phone.trim()).length;
      document.getElementById('statLineage').textContent = LINEAGE_77.length;
      document.getElementById('statLogs').textContent = logs.length;
      const pm = document.getElementById('pillMembers'); if (pm) pm.textContent = members.length;
      const pp = document.getElementById('pillPhones'); if (pp) pp.textContent = members.filter(m => m.phone && m.phone.trim()).length;
      const pl = document.getElementById('pillLogs'); if (pl) pl.textContent = logs.length;
    }

    const MY_LINEAGE_PATH = ["f_412339", "f_412338", "f_412337", "f_412336", "f_412312", "f_412315", "f_412308", "f_412307", "f_412304", "f_412303", "f_412219", "f_412217", "f_412215", "f_412211", "f_412161", "f_412154", "f_412148", "f_412146"];
    let expandedNodes = new Set(MY_LINEAGE_PATH);
    function getFirstNameOnly(fullName) { const clean = String(fullName || '').trim().replace(/\s+/g, ' '); if (!clean) return ''; const parts = clean.split(' '); if (parts.length >= 2 && /^(عبد|أبو|ابو|أبي|ابي|بن|بنت|آل|ال)$/i.test(parts[0])) return parts[0] + ' ' + parts[1]; return parts[0]; }
    function singleCardName(name) { return String(name || '').trim().split(/\s+/)[0] || '—'; }
    // Highlight the latest add/edit event for each person using the existing audit log.
    function recentChangeClass(name) {
      const latest = logs.find(l => (l.type === 'add' || l.type === 'edit') && l.target === name);
      return latest ? (latest.type === 'add' ? ' recent-added' : ' recent-edited') : '';
    }
    function renderPersonCard(m, colorClass, roleClass, isRoot, childCount, isExpanded) {
      const changeClass = recentChangeClass(m.name); 
      const quickActions = (id) => '<div class="smart-card-actions" data-smart-actions="'+id+'"><button type="button" class="smart-action-edit" data-edit="'+id+'" aria-label="تعديل" title="تعديل">✎</button><button type="button" class="smart-action-delete" data-del="'+id+'" aria-label="حذف" title="حذف">×</button><button type="button" class="smart-action-sibling" data-inline-open-add="'+id+'" data-inline-kind="sibling" aria-label="إضافة أخ" title="إضافة أخ">أخ</button><button type="button" class="smart-action-child" data-inline-open-add="'+id+'" data-inline-kind="child" aria-label="إضافة ابن" title="إضافة ابن">ابن</button></div>';

      // Main whole-tree cards omit avatar markup entirely; other views retain their icons.
      const hideTreeAvatar = !!document.getElementById('fluidTreeRoot')?.classList.contains('whole-tree-root');
      const avatarHtml = hideTreeAvatar ? '' : '<div class="avatar ' + colorClass + '">' + esc(initials(m.name)) + '</div>';

      const hasPhone = m.phone && m.phone.trim();
      const hasAddr = m.address && m.address.trim();

      if (compactMode) {
        const metaParts = [];
        if (hasPhone) metaParts.push('📞 ' + m.phone);
        if (hasAddr) metaParts.push('📍 ' + m.address);
        const displayName = getFirstNameOnly(m.name);
        const clickAttr = childCount > 0 ? `data-toggle-branch="${m.id}"` : `data-edit="${m.id}"`;
        return `
          <div class="mini-chip ${isRoot ? 'root-style' : ''} ${m.isMe ? 'me-highlight' : ''}${changeClass}">
            <div class="mini-chip-main" ${clickAttr} title="${esc(m.name)}">
              ${hideTreeAvatar ? "" : avatarHtml}
              <div style="min-width:0; flex:1 1 auto;">
                <div class="mini-chip-name">${esc(displayName)}</div>
                ${metaParts.length ? `<div class="mini-chip-meta">${esc(metaParts.join(' · '))}</div>` : ''}
              </div>
              ${childCount > 0 ? `<span class="mini-chip-count ${isExpanded ? 'open' : ''}">${isExpanded ? '▾' : '▸'} ${childCount}</span>` : ''}
            </div>
            ${quickActions(m.id)}
          </div>
        `;
      }

      const phoneHtml = hasPhone ? `<span>📞 <a href="tel:${esc(m.phone)}">${esc(m.phone)}</a></span>` : '';
      const addrHtml = hasAddr ? `<span>📍 ${esc(m.address)}</span>` : '';
      const showContactRow = hasPhone || hasAddr || (m.note && m.note.trim());

      return `
        <div class="person-card ${isRoot ? 'root-style' : ''} ${m.isMe ? 'me-highlight' : ''}">
          <div class="person-head" ${isRoot ? 'style="justify-content:center;"' : ''}>
            ${hideTreeAvatar ? "" : avatarHtml}
            <div style="text-align:right; min-width:0;">
              <div class="p-name" title="${esc(m.name)}">${esc(getFirstNameOnly(m.name))}</div>
          ${quickActions(m.id)}
              <span class="p-role ${roleClass}">${esc(m.role || 'فرد في العائلة')}</span>
            </div>
          </div>
          ${showContactRow ? `<div class="p-contact" ${isRoot ? 'style="justify-content:center;"' : ''}>
            ${addrHtml}
            ${phoneHtml}
            ${m.note ? `<span style="color:#0f766e;">📝 ${esc(m.note)}</span>` : ''}
          </div>` : ''}
        </div>
      `;
    }

    function buildChildrenMap() {
      const map = new Map();
      for (const m of members) {
        // Visual-only filter: under سليمان رمضان محمد show أحمد ومحمد فقط.
        // Keep every other member record and its descendants untouched in storage.
        if (m.id === 'f_412482') continue;
        const pid = m.parentId || '';
        if (pid === 'f_412339') {
          const firstName = String(m.name || '').trim().split(/\\s+/)[0]
            .replace(/[أإآ]/g, 'ا');
          if (firstName !== 'احمد' && firstName !== 'محمد') continue;
        }
        if (!map.has(pid)) map.set(pid, []);
        map.get(pid).push(m);
      }
      return map;
    }

    function renderSubtree(parentId, colorClass, roleClass, q, cmap, ancestry = new Set()) {
      if (ancestry.has(parentId)) return '';
      const nextAncestry = new Set(ancestry);
      nextAncestry.add(parentId);
      const kids = cmap.get(parentId) || [];
      if (!kids.length) return '';
      const qLow = q ? q.toLowerCase() : '';
      return kids.map(k => {
        if (nextAncestry.has(k.id)) return '';
        const kKids = cmap.get(k.id) || [];
        const isExpanded = !!qLow || expandedNodes.has(k.id);
        const sub = (kKids.length && isExpanded) ? renderSubtree(k.id, colorClass, roleClass, q, cmap, nextAncestry) : '';
        const hay = (k.name + ' ' + (k.role||'') + ' ' + (k.phone||'') + ' ' + (k.address||'') + ' ' + (k.note||'')).toLowerCase();
        const matches = !qLow || hay.includes(qLow);
        if (!matches && !sub) return '';
        return `
          <div>
            ${renderPersonCard(k, colorClass, roleClass, false, kKids.length, isExpanded)}
            ${sub ? `<div class="children-stack">${sub}</div>` : ''}
          </div>
        `;
      }).join('');
    }

    function renderBranchLevel(parentId, colorClass, roleClass, cmap, ancestry = new Set(), generation = 1) {
      if (ancestry.has(parentId)) return '';
      const nextAncestry = new Set(ancestry);
      nextAncestry.add(parentId);
      const kids = cmap.get(parentId) || [];
      if (!kids.length) return '';

      // Generation marker is presentation-only; it does not change tree structure.
      const generationTone = ((generation - 1) % 8) + 1;
      const generationClass = 'gen-tone-' + generationTone;

      // Split direct children visually only: children with descendants keep their
      // own branches, while childless siblings are grouped in one compact row
      // immediately beneath their shared father.
      const branchSiblings = [];
      const terminalSiblings = [];
      kids.forEach(k => {
        if (nextAncestry.has(k.id)) return;
        const kKids = cmap.get(k.id) || [];
        (kKids.length ? branchSiblings : terminalSiblings).push(k);
      });

      const renderBranchNode = k => {
        const kKids = cmap.get(k.id) || [];
        const nodeClass = kKids.length ? 'has-descendants' : 'terminal-sibling';
        return `<div class="branch-node ${nodeClass} ${generationClass}" data-generation="${generation}" data-layout-generation="${generation + 1}" data-tree-member="${esc(k.id)}">
          ${renderPersonCard(k, colorClass, roleClass, false, kKids.length, true)}
          ${kKids.length ? `<div class="children-stack">${renderBranchLevel(k.id, colorClass, roleClass, cmap, nextAncestry, generation + 1)}</div>` : ''}
        </div>`;
      };

      const branchRowHtml = branchSiblings.length
        ? `<div class="branch-sibling-row">${branchSiblings.map(renderBranchNode).join('')}</div>`
        : '';
      const terminalGroupHtml = terminalSiblings.length
        ? `<div class="terminal-sibling-group" data-terminal-count="${terminalSiblings.length}">${terminalSiblings.map(renderBranchNode).join('')}</div>`
        : '';

      return `<div class="branch-level" data-parent-id="${esc(parentId)}">${terminalGroupHtml}${branchRowHtml}</div>`;
    }

    let focusId = 'f_412339';
    let showWholeTree = true;
    let inlineMode = ''; // '' | 'edit' | 'add'

    function fitRadialTree() {
      const stage = document.querySelector('.radial-stage');
      const inner = document.getElementById('radialInner');
      if (!stage || !inner) return;
      inner.style.setProperty('zoom', '1', 'important');
      inner.style.transform = 'none';
      requestAnimationFrame(() => {
        const available = Math.max(260, stage.clientWidth - 24);
        const naturalWidth = Math.max(inner.scrollWidth, inner.getBoundingClientRect().width);
        const scale = Math.max(0.22, Math.min(1, available / naturalWidth));
        inner.style.setProperty('zoom', String(scale), 'important');
        stage.scrollTo({ left: 0, top: 0, behavior: 'auto' });
      });
    }

    function buildPathUp(id, byId) {
      const path = [];
      let cur = id;
      let guard = 0;
      while (cur && byId.has(cur) && guard++ < 40) {
        path.push(byId.get(cur));
        cur = byId.get(cur).parentId;
      }
      return path.reverse();
    }

    function buildCompleteLineageNames(pathUp) {
      if (!Array.isArray(pathUp) || !pathUp.length) return [];
      const youngestToOldest = pathUp.slice().reverse();
      const names = [];

      youngestToOldest.forEach((person, index) => {
        const rawName = String(person.name || '').trim();
        const isTopRoot = index === youngestToOldest.length - 1;
        if (isTopRoot && person.id === 'f_412146' && /\s+بن\s+/.test(rawName)) {
          rawName.split(/\s+بن\s+/).map(name => name.trim()).filter(Boolean).forEach(name => names.push(singleCardName(name)));
        } else if (rawName) {
          names.push(singleCardName(rawName));
        }
      });

      // The root record contains the line through Ibrahim. Add the remaining
      // heritage sequence from the site's existing 77-generation reference list.
      const root = pathUp[0];
      if (root && root.id === 'f_412146' && Array.isArray(LINEAGE_77)) {
        LINEAGE_77.filter(item => Number(item.g) > 58).forEach(item => {
          if (item.name) names.push(singleCardName(item.name));
        });
      }
      return names;
    }



    function drawSmartConnectorsNow() {
      const root = document.getElementById('fluidTreeRoot');
      if (!root || !root.classList.contains('whole-tree-root')) return;

      const SVG_NS = 'http://www.w3.org/2000/svg';
      root.querySelectorAll('.whole-tree-branches, .branch-level').forEach(level => {
        const groups = [...level.children].filter(el =>
          el.classList.contains('branch-node') ||
          el.classList.contains('whole-tree-branch') ||
          el.classList.contains('terminal-sibling-group') ||
          el.classList.contains('branch-sibling-row')
        );
        const nodes = groups.flatMap(group => {
          if (group.classList.contains('terminal-sibling-group') || group.classList.contains('branch-sibling-row')) {
            return [...group.children].filter(child =>
              child.classList.contains('branch-node') || child.classList.contains('whole-tree-branch')
            );
          }
          return [group];
        }).filter(node => node.querySelector(':scope > .person-card, :scope > .mini-chip'));

        level.querySelectorAll(':scope > .smart-connector-vector').forEach(el => el.remove());
        if (!nodes.length || !level.getClientRects().length) return;

        const bounds = level.getBoundingClientRect();
        const layoutWidth = level.offsetWidth;
        const layoutHeight = level.offsetHeight;
        if (!bounds.width || !bounds.height || !layoutWidth || !layoutHeight) return;

        // Map viewport-space card centers to this level's local CSS pixel coordinates,
        // accounting for smart zoom and any scaled ancestor.
        const scaleX = bounds.width / layoutWidth;
        const scaleY = bounds.height / layoutHeight;
        if (!(scaleX > 0) || !(scaleY > 0)) return;

        const cards = nodes.map(node => {
          const card = node.querySelector(':scope > .person-card, :scope > .mini-chip');
          if (!card) return null;
          const rect = card.getBoundingClientRect();
          return {
            x: (rect.left + rect.width / 2 - bounds.left) / scaleX,
            top: (rect.top - bounds.top) / scaleY,
            bottom: (rect.bottom - bounds.top) / scaleY
          };
        }).filter(Boolean);
        if (!cards.length) return;

        const minX = Math.min(...cards.map(point => point.x));
        const maxX = Math.max(...cards.map(point => point.x));
        const railY = Math.max(0, Math.min(...cards.map(point => point.top)) - 3);

        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.classList.add('smart-connector-vector');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        svg.setAttribute('width', String(layoutWidth));
        svg.setAttribute('height', String(layoutHeight));
        svg.setAttribute('viewBox', `0 0 ${layoutWidth} ${layoutHeight}`);
        svg.setAttribute('preserveAspectRatio', 'none');

        const addLine = (x1, y1, x2, y2) => {
          if (![x1, y1, x2, y2].every(Number.isFinite)) return;
          const line = document.createElementNS(SVG_NS, 'line');
          line.setAttribute('x1', String(x1));
          line.setAttribute('y1', String(y1));
          line.setAttribute('x2', String(x2));
          line.setAttribute('y2', String(y2));
          line.setAttribute('stroke', '#5c8aa3');
          line.setAttribute('stroke-width', '2');
          line.setAttribute('stroke-linecap', 'round');
          svg.appendChild(line);
        };

        const parentNode = level.parentElement?.closest('.branch-node, .whole-tree-branch');
        const parentCard = parentNode?.querySelector(':scope > .person-card, :scope > .mini-chip');
        if (parentCard) {
          const rect = parentCard.getBoundingClientRect();
          const parentX = (rect.left + rect.width / 2 - bounds.left) / scaleX;
          const parentBottom = (rect.bottom - bounds.top) / scaleY;
          addLine(parentX, parentBottom, parentX, railY);
        }

        if (cards.length > 1) addLine(minX, railY, maxX, railY);
        // Every visible child receives its own drop line, including the outermost/leaf cards.
        cards.forEach(point => addLine(point.x, railY, point.x, point.top));
        level.prepend(svg);
      });
    }

    let connectorDrawTimer = 0, connectorDrawRaf = 0;
    function drawSmartConnectors() {
      clearTimeout(connectorDrawTimer);
      connectorDrawTimer = setTimeout(() => {
        const drawAfterLayoutAndFonts = () => {
          if (connectorDrawRaf) cancelAnimationFrame(connectorDrawRaf);
          connectorDrawRaf = requestAnimationFrame(() => {
            connectorDrawRaf = requestAnimationFrame(() => {
              connectorDrawRaf = 0;
              drawSmartConnectorsNow();
            });
          });
        };
        if (document.fonts?.ready) document.fonts.ready.then(drawAfterLayoutAndFonts, drawAfterLayoutAndFonts);
        else drawAfterLayoutAndFonts();
      }, 240);
    }
    window.drawSmartConnectors = drawSmartConnectors;

    function renderTree() {
      const rootEl = document.getElementById('fluidTreeRoot');
      if (!rootEl) return;
      const cmap = buildChildrenMap();
      const byId = new Map(members.map(m => [m.id, m]));

      let focus = byId.get(focusId) || byId.get('f_412339') || byId.get('f_412146') || members[0];
      if (!focus) { rootEl.innerHTML = ''; return; }
      focusId = focus.id;

      if (showWholeTree) {
        const roots = members.filter(m => !m.parentId || !byId.has(m.parentId));
        // If cloud data contains a closed parent cycle, show a safe anchor instead of a blank tree.
        const safeRoots = roots.length ? roots : (members.length ? [members[0]] : []);
        rootEl.classList.add('whole-tree-root');
        rootEl.innerHTML = safeRoots.map(r => {
          const count = (cmap.get(r.id) || []).length;
          const descendants = renderBranchLevel(r.id, 'av-teal', 'role-indigo', cmap);
          return `<div class="whole-tree-branch" data-layout-generation="1">
            ${renderPersonCard(r, 'av-amber', 'role-indigo', true, count, true)}
            ${descendants ? `<div class="whole-tree-branches">${descendants}</div>` : ''}
          </div>`;
        }).join('');
        requestAnimationFrame(() => requestAnimationFrame(drawSmartConnectors));
        if (typeof window.applyTreeViewMode === 'function') window.applyTreeViewMode();
        return;
      }
      rootEl.classList.remove('whole-tree-root');

      const parent = focus.parentId ? byId.get(focus.parentId) : null;
      const siblings = parent ? (cmap.get(parent.id) || []).filter(s => s.id !== focus.id) : [];
      const kids = cmap.get(focus.id) || [];
      const pathUp = buildPathUp(focus.id, byId);
      const completeLineageNames = buildCompleteLineageNames(pathUp);
      const lineagePanelHtml = completeLineageNames.length
        ? '<details class="lineage-generations-panel" open>' +
          '<summary><span>الأجيال</span><small>' + completeLineageNames.length + ' جيلًا في التسلسل المسجل</small></summary>' +
          '<div class="lineage-generations-list">' +
          completeLineageNames.map((name, index) =>
            '<div class="lineage-generation-item" data-generation="' + (index + 1) + '">' +
              '<span class="lineage-generation-number">الجيل ' + (index + 1) + '</span>' +
              '<strong class="lineage-generation-name">' + esc(name) + '</strong>' +
            '</div>'
          ).join('') +
          '</div><p class="lineage-generations-note">يبدأ الترقيم بالشخص المحدد (الجيل الأول)، ثم الأب، فالجد، وتتتابع الأجيال بحسب روابط الشجرة. الأسماء التاريخية مذكورة وفق التسلسل التراثي المحفوظ بالموقع.</p></details>'
        : '';

      const isLongRoot = focus.name.length > 48;
      const focusDisplayName = isLongRoot ? 'سيف' : singleCardName(focus.name);
      const focusSub = isLongRoot
        ? 'تسلسل الأجيال حتى آدم عليه السلام'
        : (focus.role && !focus.role.startsWith('فرد في القبيلة') ? focus.role : (focus.address || (kids.length ? kids.length + ' من الأبناء' : 'اضغط + لإضافة ابن / ابنة')));

      const parentHtml = parent ? `
        <div class="parent-pill-row">
          <button type="button" class="parent-pill" data-focus="${parent.id}">
            <span class="p-label">↑ الأب</span>
            <span title="${esc(parent.name)}">${esc(singleCardName(parent.name))}</span>
          </button>
          <svg class="svg-v-connector" viewBox="0 0 24 30" fill="none">
            <line x1="12" y1="0" x2="12" y2="28" stroke="#c99738" stroke-width="1.8" stroke-opacity="0.8"/>
            <circle cx="12" cy="27" r="3.2" fill="#c99738"/>
          </svg>
        </div>
      ` : '';

      // Inline Edit Form right inside the Focus Card!
      const inlineEditHtml = inlineMode === 'edit' ? `
        <form id="inlineEditForm" class="inline-form-box no-print">
          <input id="inEditName" type="text" placeholder="الاسم" value="${esc(focus.name)}" required />
          <input id="inEditPhone" type="tel" placeholder="أدخل الرقم المحلي" value="${esc(focus.phone || '')}" />
          <input id="inEditAddr" type="text" placeholder="العنوان / القرية (اختياري)" value="${esc(focus.address || '')}" />
          <div class="inline-row-btns">
            <button type="submit" class="btn-primary btn-sm">حفظ ✓</button>
            <button type="button" class="btn-light btn-sm" data-inline-cancel="1">إلغاء</button>
          </div>
        </form>
      ` : '';

      const heroHtml = `
        <div class="focus-band">
          <div class="focus-hero-card ${focus.isMe ? 'is-me' : ''}">
            <div class="hero-orb" data-inline-edit="1" title="تعديل بيانات ${esc(focus.name)}">${esc(initials(focusDisplayName))}</div>
            <div class="hero-name">${esc(focusDisplayName)}</div>
            <div class="hero-subrole">${esc(focusSub)}</div>
            ${focus.phone && inlineMode !== 'edit' ? `<div style="font-size:11.5px;color:#0f766e;margin-bottom:7px;font-weight:700;">📞 <a href="tel:${esc(focus.phone)}" style="color:#0f766e;text-decoration:none;">${esc(focus.phone)}</a></div>` : ''}
            ${inlineMode !== 'edit' ? `<div class="hero-actions no-print">
              <button type="button" class="hero-mini-btn add-gold" data-inline-add="1" title="إضافة ابن مباشرة">+</button>
              <button type="button" class="hero-mini-btn" data-inline-edit="1" title="تعديل في نفس الصفحة">✎</button>
              ${focus.parentId ? `<button type="button" class="hero-mini-btn del-soft" data-del="${focus.id}" title="حذف">×</button>` : ''}
            </div>` : ''}
            ${inlineEditHtml}
          </div>
        </div>
      `;

      // Inline Quick-Add Card right beneath the Focus Card (no popup modal!)
      const inlineAddHtml = inlineMode === 'add' ? `
        <form id="inlineAddForm" class="inline-add-panel no-print">
          <div class="inline-add-title">+ إضافة ابن / فرد تحت «${esc(focusDisplayName)}»</div>
          <input id="inAddName" type="text" placeholder="اكتب اسم الابن الجديد..." required />
          <input id="inAddPhone" type="tel" placeholder="أدخل الرقم المحلي" />
          <input id="inAddAddr" type="text" placeholder="العنوان / القرية (اختياري)" />
          <div class="inline-row-btns">
            <button type="submit" class="btn-primary btn-sm">إضافة وحفظ ✓</button>
            <button type="button" class="btn-light btn-sm" data-inline-cancel="1">إلغاء</button>
          </div>
        </form>
      ` : '';

      let bezierHtml = '';
      if (kids.length >= 2) {
        const count = Math.min(kids.length, 4);
        const step = 360 / count;
        const paths = [];
        for (let i = 0; i < count; i++) {
          const ex = Math.round(step * i + step / 2);
          paths.push(`<path d="M180 2 C180 30, ${ex} 24, ${ex} 50" stroke="#c99738" stroke-width="1.8" stroke-opacity="0.78" fill="none"/>`);
          paths.push(`<circle cx="${ex}" cy="50" r="3.2" fill="#c99738"/>`);
        }
        bezierHtml = `
          <svg class="bezier-svg" viewBox="0 0 360 54" preserveAspectRatio="none">
            <circle cx="180" cy="3" r="3.5" fill="#c99738"/>
            ${paths.join('')}
          </svg>`;
      } else {
        bezierHtml = `
          <svg class="svg-v-connector" viewBox="0 0 24 34" fill="none">
            <circle cx="12" cy="3" r="3.2" fill="#c99738"/>
            <line x1="12" y1="3" x2="12" y2="30" stroke="#c99738" stroke-width="1.8" stroke-opacity="0.78"/>
            <circle cx="12" cy="31" r="3" fill="#c99738"/>
          </svg>`;
      }

      const kidsHtml = kids.length ? `
        <div class="children-grid ${kids.length === 1 ? 'single' : ''}">
          ${kids.map(k => {
            const kCount = (cmap.get(k.id) || []).length;
            return `
              <div class="child-card" data-focus="${k.id}">
                <div class="child-orb">${esc(initials(k.name))}</div>
                <div class="child-name" title="${esc(k.name)}">${esc(singleCardName(k.name))}</div>
                <div class="child-sub">${kCount > 0 ? kCount + ' من الأبناء ▾' : (k.phone ? '📞 ' + esc(k.phone) : 'اضغط للفتح')}</div>
              </div>
            `;
          }).join('')}
          <div class="child-card ghost-add no-print" data-inline-add="1">
            <div class="child-orb">+</div>
            <div class="child-name" style="color:#8a6116;">إضافة ابن / ابنة</div>
          </div>
        </div>
      ` : `
        <div class="children-grid single">
          <div class="child-card ghost-add no-print" data-inline-add="1">
            <div class="child-orb">+</div>
            <div class="child-name" style="color:#8a6116;">إضافة ابن / ابنة</div>
          </div>
        </div>
      `;

      const sibHtml = siblings.length ? `
        <div style="margin-top:16px; text-align:center;">
          <div style="font-size:10.5px; color:#527067; font-weight:800; margin-bottom:5px;">الإخوة (${siblings.length}) — اضغط للانتقال</div>
          <div class="siblings-wrap">
            ${siblings.slice(0, 12).map(s => `
              <button type="button" class="sib-pill" data-focus="${s.id}">
                <span class="sib-dot">${esc(initials(s.name).slice(0,1))}</span>
                <span title="${esc(s.name)}">${esc(singleCardName(s.name))}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : '';

      const trailHtml = pathUp.length > 1 ? `
        <div class="path-strip">
          ${pathUp.map(p => `<span class="path-chip" data-focus="${p.id}" title="${esc(p.name)}">${esc(singleCardName(p.name))}</span>`).join('<span style="color:#c99738;font-size:10px;">‹</span>')}
        </div>
      ` : '';

      rootEl.innerHTML = parentHtml + heroHtml + lineagePanelHtml + inlineAddHtml + bezierHtml + kidsHtml + sibHtml + trailHtml;
      if (typeof window.applyTreeViewMode === 'function') window.applyTreeViewMode();
    }

    function renderLineage() {
      const q = document.getElementById('lineageSearch').value.trim();
      const grid = document.getElementById('lineageGrid');
      if (grid) grid.setAttribute('dir', 'rtl');
      const list = LINEAGE_77.filter(x => {
        if (lineageFilter !== 'all' && x.tier !== lineageFilter) return false;
        return !q || x.name.includes(q) || x.note.includes(q);
      });
      grid.innerHTML = list.map(x => {
        const badge = x.tier === 'family' ? 'النسب العائلي' : x.tier === 'tribe' ? 'فزارة وعدنان' : 'تسلسل تراثي';
        return `
          <div class="lin-card t-${x.tier}">
            <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-bottom:3px;">
              <span>${badge}</span>
              <strong>الجيل ${x.g}</strong>
            </div>
            <div style="font-size:16px; font-weight:800;">${esc(x.name)}</div>
            <div style="font-size:12px; color:#475569; margin-top:2px;">${esc(x.note)}</div>
          </div>
        `;
      }).join('');
    }

    function renderDirectory() {
      const q = document.getElementById('dirSearch').value.trim();
      const grid = document.getElementById('directoryGrid');
      if (grid) grid.setAttribute('dir', 'rtl');
      const list = members.filter(m => !q || (m.name + ' ' + m.phone + ' ' + m.address + ' ' + m.role).includes(q));
      grid.innerHTML = list.map((m, idx) => {
        const avs = ['av-teal','av-amber','av-sky','av-indigo','av-rose'];
        return renderPersonCard(m, avs[idx % avs.length], 'role-indigo', false);
      }).join('');
    }

    function logPhoneFor(target) {
      const person = members.find(m => m.name === target && m.phone && String(m.phone).trim());
      return person ? ' · 📞 هاتف: ' + person.phone : '';
    }
    window.applyAuditEvents = function(events) { auditEvents = Array.isArray(events) ? events : []; renderAuditEvents(); };
    function renderAuditEvents() {
      const box = document.getElementById('auditEventsList'); if (!box) return;
      if (!auditEvents.length) { box.innerHTML = '<div style="padding:16px;color:#64748b;text-align:center">السجل الجديد جاهز، وسيظهر هنا أول تعديل يتم بعد تفعيله.</div>'; return; }
      box.innerHTML = auditEvents.map(e => '<div class="log-item"><div><span class="log-badge '+(e.type==='add'?'log-add':e.type==='edit'?'log-edit':'log-del')+'">'+(e.type==='add'?'إضافة':e.type==='edit'?'تعديل':'حذف')+'</span> <strong>'+esc(e.editor)+'</strong> · <strong>'+esc(e.target)+'</strong>'+esc(logPhoneFor(e.target))+'<div>'+esc(e.detail)+'</div></div><div class="log-time">'+esc(e.time)+'</div></div>').join('');
    }

    function renderLogs() {
      const list = document.getElementById('logsList');
      if (!logs.length) {
        list.innerHTML = '<div style="text-align:center; color:#64748b; padding:18px;">لا توجد تعديلات مسجلة بعد.</div>';
        return;
      }
      list.innerHTML = logs.map(l => {
        const cls = l.type === 'add' ? 'log-add' : l.type === 'edit' ? 'log-edit' : 'log-del';
        const lbl = l.type === 'add' ? 'إضافة' : l.type === 'edit' ? 'تعديل' : 'حذف';
        return `
          <div class="log-item">
            <div>
              <span class="log-badge ${cls}">${lbl}</span>
              <strong style="margin:0 6px;">${esc(l.editor)}</strong>
              <span>← <strong>${esc(l.target)}</strong>${esc(logPhoneFor(l.target))}: ${esc(l.detail)}</span>
            </div>
            <div class="log-time">${esc(l.time)}</div>
          </div>
        `;
      }).join('');
    }

    function openModal(mode, personId, parentId) {
      const sel = document.getElementById('fParent');
      const parentById = new Map(members.map(m => [m.id, m]));
      sel.innerHTML = '<option value="">— اختر الأب / الجد —</option>' + members.map(m => {
        const lineage = buildPathUp(m.id, parentById).map(person => person.name).reverse().join(' ← ');
        const label = (lineage || m.name) + ' · #' + String(m.id).slice(-6);
        return `<option value="${esc(m.id)}">${esc(label)}</option>`;
      }).join('');

      document.getElementById('personForm').reset();
      document.getElementById('editId').value = '';

      if (mode === 'edit') {
        const p = members.find(m => m.id === personId);
        if (!p) return;
        document.getElementById('modalTitle').textContent = 'تعديل بيانات الفرد';
        document.getElementById('editId').value = p.id;
        document.getElementById('fName').value = p.name || '';
        document.getElementById('fParent').value = p.parentId || 'p_root';
        document.getElementById('fRole').value = p.role || '';
        document.getElementById('fPhone').value = p.phone || '';
        document.getElementById('fAddress').value = p.address || '';
        document.getElementById('fNote').value = p.note || '';
      } else {
        document.getElementById('modalTitle').textContent = 'إضافة فرد جديد للشجرة';
        document.getElementById('fParent').value = parentId || 'p_sul';
      }
      document.getElementById('personModal').classList.remove('hidden');
      document.getElementById('fName').focus();
    }

    function closeModal() {
      document.getElementById('personModal').classList.add('hidden');
    }

    function refreshAll() {
      window.members = members;
      saveData();
      updateStats();
      renderTree();
      renderDirectory();
      renderLogs();
    }

    // Tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.getAttribute('data-tab');
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById('panel-' + t).classList.remove('hidden');
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    // Save editor name
    document.getElementById('editorNameInput').addEventListener('input', e => {
      try { localStorage.setItem(EDITOR_KEY, e.target.value); } catch (err) {}
    });

    // Smart search: update only the suggestion panel while typing. Do not redraw the full tree.
    const treeSearchInput = document.getElementById('treeSearch');
    const searchResultsBox = document.getElementById('searchResultsBox');

    function setSearchResultsVisible(visible) {
      if (!searchResultsBox) return;
      searchResultsBox.classList.toggle('hidden', !visible);
      searchResultsBox.style.setProperty('display', visible ? 'block' : 'none', 'important');
      searchResultsBox.style.setProperty('visibility', visible ? 'visible' : 'hidden', 'important');
      searchResultsBox.style.setProperty('pointer-events', visible ? 'auto' : 'none', 'important');
      if (treeSearchInput) treeSearchInput.setAttribute('aria-expanded', visible ? 'true' : 'false');
    }

    function showTreeSearchSuggestions() {
      if (!treeSearchInput || !searchResultsBox) return;
      // Lock the live search panel and all Arabic result labels to RTL at the DOM level.
      searchResultsBox.setAttribute('dir', 'rtl');
      searchResultsBox.style.setProperty('direction', 'rtl', 'important');
      searchResultsBox.style.setProperty('text-align', 'right', 'important');
      const q = treeSearchInput.value.trim();
      if (!q) {
        searchResultsBox.innerHTML = '';
        setSearchResultsVisible(false);
        return;
      }

      // Normalize Arabic characters and digits so equivalent spellings match.
      const normalizeSearch = value => String(value || '')
        .toLocaleLowerCase('ar')
        .normalize('NFC')
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/[ىئ]/g, 'ي')
        .replace(/[ؤ]/g, 'و')
        .replace(/[ة]/g, 'ه')
        .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
        .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
        .replace(/[\s-]+/g, ' ')
        .trim();

      const nq = normalizeSearch(q);
      const queryTokens = [...new Set(nq.split(' ').filter(Boolean))];
      const sourceMembers = Array.isArray(members) ? members : [];
      const byId = new Map(sourceMembers.map(m => [m.id, m]));

      const scored = sourceMembers.map(member => {
        // Include the person's full name, contact details, and every linked ancestor.
        const path = buildPathUp(member.id, byId).map(person => person.name).join(' ');
        const fullName = normalizeSearch(member.name);
        const nameTokens = fullName.split(' ').filter(Boolean);
        const haystack = normalizeSearch([
          member.name, member.phone, member.address, member.role, member.note, path
        ].join(' '));
        const corpusTokens = haystack.split(' ').filter(Boolean);

        // Every typed word must match somewhere in the person's name or ancestry.
        // This supports "first second" even when the words are stored on different
        // linked family records rather than in one continuous full-name string.
        const tokenMatches = queryTokens.map(token =>
          corpusTokens.some(word => word.startsWith(token) || word.includes(token))
        );
        if (!tokenMatches.every(Boolean)) return { member, score: 0 };

        let score = queryTokens.length * 100;
        queryTokens.forEach(token => {
          if (nameTokens.some(name => name === token)) score += 30;
          else if (nameTokens.some(name => name.startsWith(token))) score += 20;
          else if (nameTokens.some(name => name.includes(token))) score += 12;
          else if (haystack.includes(token)) score += 5;
        });

        if (fullName.includes(nq)) score += 45;
        if (queryTokens.length > 1 && queryTokens.every(token => nameTokens.some(name => name.includes(token)))) score += 35;
        return { member, score };
      }).filter(item => item.score > 0)
        .sort((a, b) => b.score - a.score || String(a.member.name).localeCompare(String(b.member.name), 'ar'))
        .slice(0, 15);

      searchResultsBox.innerHTML = scored.length ? scored.map(({ member }) => {
        const lineageNames = buildPathUp(member.id, byId).map(person => singleCardName(person.name)).reverse();
        const lineageMarkup = lineageNames.map((name, index) =>
          (index ? '<span class="tree-search-lineage-arrow" dir="ltr" aria-hidden="true">←</span>' : '') +
          '<bdi class="tree-search-lineage-part" dir="rtl" lang="ar">' + esc(name) + '</bdi>'
        ).join('');
        const meta = [member.phone, member.address].filter(Boolean).join(' · ');
        return `<button type="button" dir="rtl" class="tree-search-suggestion" data-jump-person="${esc(member.id)}">
          <bdi dir="rtl" lang="ar" class="suggestion-name" title="${esc(member.name)}">${esc(singleCardName(member.name))}</bdi>
          <span class="tree-search-lineage" dir="rtl">${lineageMarkup || '<bdi dir="rtl">' + esc(member.role || 'فرد في القبيلة') + '</bdi>'}</span>
          ${meta ? `<span dir="auto" class="unified-search-meta">${esc(meta)}</span>` : ''}
          <span class="tree-search-action" dir="rtl">فتح مكانه في الشجرة · <bdi dir="ltr">#${esc(String(member.id).slice(-6))}</bdi></span>
        </button>`;
      }).join('') : '<div class="tree-search-empty" dir="rtl">لا توجد نتائج مطابقة؛ جرّب جزءًا من الاسم أو اسم الأب أو الجد أو رقم الهاتف</div>';

      setSearchResultsVisible(true);
    }

    function jumpToTreePerson(id) {
      const person = members.find(member => member.id === id);
      if (!person) return;

      const byId = new Map(members.map(member => [member.id, member]));
      const fullPath = buildPathUp(id, byId);
      const lineageText = buildCompleteLineageNames(fullPath).join(' بن ');
      const lineageDisplay = document.getElementById('searchSelectedLineage');

      if (lineageDisplay) {
        lineageDisplay.classList.remove('hidden');
        lineageDisplay.textContent = lineageText;
        lineageDisplay.setAttribute('dir', 'rtl');
        lineageDisplay.style.setProperty('direction', 'rtl', 'important');
        lineageDisplay.style.setProperty('text-align', 'right', 'important');
        lineageDisplay.title = lineageText;
      }

      focusId = id;
      showWholeTree = false;
      expandedNodes = new Set(fullPath.map(member => member.id));
      treeSearchInput.value = person.name;
      setSearchResultsVisible(false);
      renderTree();

      requestAnimationFrame(() => requestAnimationFrame(() => {
        const cards = [...document.querySelectorAll('#fluidTreeRoot .person-card')];
        const target = cards.find(card =>
          card.querySelector('[data-edit="' + CSS.escape(id) + '"]') ||
          card.querySelector('[data-toggle-branch="' + CSS.escape(id) + '"]') ||
          card.querySelector('[data-person="' + CSS.escape(id) + '"]')
        );
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
          target.classList.add('search-jump-highlight');
          setTimeout(() => target.classList.remove('search-jump-highlight'), 2200);
        }
      }));
    }

    if (treeSearchInput && searchResultsBox) {
      treeSearchInput.setAttribute('role', 'combobox');
      treeSearchInput.setAttribute('dir', 'rtl');
      treeSearchInput.style.setProperty('direction', 'rtl', 'important');
      treeSearchInput.style.setProperty('text-align', 'right', 'important');
      searchResultsBox.setAttribute('dir', 'rtl');
      treeSearchInput.setAttribute('aria-autocomplete', 'list');
      treeSearchInput.setAttribute('aria-controls', 'searchResultsBox');
      treeSearchInput.setAttribute('aria-expanded', 'false');

      treeSearchInput.addEventListener('input', showTreeSearchSuggestions);
      treeSearchInput.addEventListener('focus', () => {
        if (treeSearchInput.value.trim()) showTreeSearchSuggestions();
      });
      treeSearchInput.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          setSearchResultsVisible(false);
          return;
        }
        if (event.key === 'ArrowDown') {
          const first = searchResultsBox.querySelector('.tree-search-suggestion');
          if (first && !searchResultsBox.classList.contains('hidden')) {
            event.preventDefault();
            first.focus();
          }
        }
      });
      searchResultsBox.addEventListener('click', event => {
        const item = event.target.closest('[data-jump-person]');
        if (item) jumpToTreePerson(item.getAttribute('data-jump-person'));
      });
      searchResultsBox.addEventListener('keydown', event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const items = [...searchResultsBox.querySelectorAll('.tree-search-suggestion')];
        const current = items.indexOf(document.activeElement);
        const next = event.key === 'ArrowDown'
          ? Math.min(items.length - 1, current + 1)
          : Math.max(0, current - 1);
        if (items[next]) {
          event.preventDefault();
          items[next].focus();
        }
      });
      document.addEventListener('click', event => {
        if (!event.target.closest('#searchDrawer')) setSearchResultsVisible(false);
      });
    }

    ['lineageSearch', 'dirSearch'].forEach(id => {
      const input = document.getElementById(id);
      if (!input) return;
      input.setAttribute('dir', 'rtl');
      input.style.setProperty('direction', 'rtl', 'important');
      input.style.setProperty('text-align', 'right', 'important');
      input.addEventListener('input', id === 'lineageSearch' ? renderLineage : renderDirectory);
    });
    document.getElementById('lineageGrid')?.setAttribute('dir', 'rtl');
    document.getElementById('directoryGrid')?.setAttribute('dir', 'rtl');
    document.querySelectorAll('.lfilter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        lineageFilter = btn.getAttribute('data-lfilter');
        document.querySelectorAll('.lfilter-btn').forEach(b => {
          b.className = b === btn ? 'btn-primary lfilter-btn' : 'btn-light lfilter-btn';
        });
        renderLineage();
      });
    });

    // Delegated actions on tree & directory
    function handleCardAction(e) {
      // Clicking a name reveals its quick icons; it must not also toggle or edit the card.
      if (e.target.closest('.p-name, .mini-chip-name')) return;

      const toggleBtn = e.target.closest('[data-toggle-branch]');
      if (toggleBtn) {
        const id = toggleBtn.getAttribute('data-toggle-branch');
        if (expandedNodes.has(id)) expandedNodes.delete(id);
        else expandedNodes.add(id);
        renderTree();
        return;
      }
      // The inline member-card module handles add buttons inside the tree.
      const editBtn = e.target.closest('[data-edit]');
      if (editBtn) { openModal('edit', editBtn.getAttribute('data-edit')); return; }
      const delBtn = e.target.closest('[data-del]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-del');
        const target = members.find(m => m.id === id);
        if (!target) return;
        const hasKids = members.some(m => m.parentId === id);
        if (hasKids) {
          showToast('لا يمكن حذف فرد تحته أبناء، احذف الأبناء أو انقلهم أولًا');
          return;
        }
        members = members.filter(m => m.id !== id);
        if (typeof window.cloudDeleteMember === 'function') window.cloudDeleteMember(id);
        addLog('del', target.name, 'تم حذفه من الشجرة');
        refreshAll();
        showToast(`تم حذف «${target.name}» وتسجيل العملية`);
      }
    }
    document.getElementById('fluidTreeRoot').addEventListener('click', handleCardAction);
    document.getElementById('directoryGrid').addEventListener('click', handleCardAction);

    // Form submit
    document.getElementById('personForm').addEventListener('submit', e => {
      e.preventDefault();
      const editId = document.getElementById('editId').value;
      const rawName = document.getElementById('fName').value.trim();
      // Enforce one Arabic/Latin name token; even if entered without spaces,
      // split common joined full names into their first recognizable token.
      const name = rawName.replace(/[\\u0600-\\u06FF]+|[A-Za-z]+/g, match => match).match(/[\\u0600-\\u06FF]+|[A-Za-z]+/)?.[0] || '';
      document.getElementById('fName').value = name;
      const parentId = document.getElementById('fParent').value;
      const role = document.getElementById('fRole').value.trim() || 'فرد في العائلة';
      const phone = document.getElementById('fPhone').value.trim();
      const address = document.getElementById('fAddress').value.trim();
      const note = document.getElementById('fNote').value.trim();
      if (!name) return;

      if (editId) {
        const idx = members.findIndex(m => m.id === editId);
        if (idx !== -1) {
          const old = members[idx];
          const changes = [];
          if (old.name !== name) changes.push(`الاسم: «${old.name}» ← «${name}»`);
          if ((old.phone || '') !== phone) changes.push(`الهاتف: «${old.phone || 'فارغ'}» ← «${phone || 'فارغ'}»`);
          if ((old.address || '') !== address) changes.push(`العنوان: «${old.address || 'فارغ'}» ← «${address || 'فارغ'}»`);
          if ((old.note || '') !== note) changes.push(`الملاحظة: تم تحديثها`);
          members[idx] = { ...old, name, parentId: old.id === 'p_root' ? '' : parentId, role, phone, address, note };
          if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember(members[idx]);
          addLog('edit', name, changes.length ? changes.join(' · ') : 'تم حفظ البيانات دون تغيير ظاهر');
        }
        showToast('تم حفظ التعديل وتسجيله في السجل');
      } else {
        const newId = 'p_' + Date.now();
        const newMemberObj = { id: newId, name, parentId, role, phone, address, note };
        members.push(newMemberObj);
        expandedNodes.add(parentId);
        if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember(newMemberObj);
        const parentObj = members.find(m => m.id === parentId);
        addLog('add', name, `أُضيف تحت «${parentObj ? parentObj.name : 'الجد'}»${phone ? ` · هاتف: ${phone}` : ''}`);
        showToast('تمت إضافة الفرد وتسجيل العملية في السجل');
      }
      closeModal();
      refreshAll();
    });

    // Buttons
    document.getElementById('btnAddPersonTop').addEventListener('click', () => openModal('add', null, 'p_sul'));
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('btnCancelModal').addEventListener('click', closeModal);
    document.getElementById('btnPrint').addEventListener('click', () => window.print());
    document.getElementById('btnClearLogs')?.addEventListener('click', () => {
      logs = [];
      saveData();
      renderLogs();
      updateStats();
      showToast('تم مسح سجل التعديلات');
    });

    document.getElementById('btnExportJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ members, logs }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'fazara_family_hub_backup.json'; a.click();
      URL.revokeObjectURL(url);
      showToast('تم تنزيل نسخة احتياطية كاملة');
    });

    document.getElementById('importJsonInput').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(r.result);
          if (Array.isArray(parsed.members)) members = parsed.members;
          if (Array.isArray(parsed.logs)) logs = parsed.logs;
          addLog('edit', 'استيراد بيانات', `تم استيراد نسخة احتياطية (${file.name})`);
          refreshAll();
          showToast('تم استيراد التحديثات بنجاح');
        } catch (err) {
          showToast('الملف غير صالح');
        }
      };
      r.readAsText(file);
    });

    document.getElementById('btnExportCsv').addEventListener('click', () => {
      const rows = [['الاسم','صلة القرابة','رقم التليفون','العنوان','ملاحظات']];
      members.forEach(m => rows.push([m.name, m.role, m.phone, m.address, m.note]));
      const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'fazara_directory.csv'; a.click();
      URL.revokeObjectURL(url);
      showToast('تم تصدير دليل الهاتف كملف Excel/CSV');
    });

    const IS_MOBILE = window.innerWidth <= 760;
    let compactMode = false;
    let showFullLineageInTree = !IS_MOBILE;

    const compactBtn = document.getElementById('btnToggleCompact');
    function syncCompactUI() {
      if (!compactBtn) return;
      compactBtn.textContent = compactMode ? '🪪 عرض بطاقات' : '🔘 أيقونات مطوية';
      compactBtn.className = compactMode ? 'btn-light btn-sm' : 'btn-primary btn-sm';
      const ancBtn = document.getElementById('btnToggleAncestors');
      if (ancBtn) ancBtn.textContent = showFullLineageInTree ? 'إخفاء الأجداد' : 'إظهار الأجداد';
    }
    syncCompactUI();
    if (compactBtn) {
      compactBtn.addEventListener('click', () => {
        compactMode = !compactMode;
        syncCompactUI();
        renderTree();
      });
    }

    document.getElementById('btnToggleAncestors')?.addEventListener('click', () => {
      showFullLineageInTree = !showFullLineageInTree;
      document.getElementById('btnToggleAncestors').textContent = showFullLineageInTree ? 'إخفاء الأجداد' : 'إظهار الأجداد (آدم ← السيد)';
      renderTree();
    });

    document.getElementById('btnExpandAll')?.addEventListener('click', () => {
      expandedNodes = new Set(members.map(m => m.id));
      renderTree();
    });
    document.getElementById('btnCollapseAll')?.addEventListener('click', () => {
      expandedNodes = new Set(['f_412146']);
      renderTree();
    });

    // Init
    loadData();
    window.members = members;
    window.logs = logs;
    updateStats();
    expandedNodes = new Set(members.map(m => m.id));
    showWholeTree = true;
    renderTree();
    setTimeout(fitWholeTreeOnScreen, 120);
    renderLineage();
    renderDirectory();
    renderLogs();
    document.getElementById('focusMeBtn')?.addEventListener('click', () => {
      expandedNodes = new Set(MY_LINEAGE_PATH);
      document.getElementById('treeSearch').value = '';
      renderTree();
      setTimeout(() => {
        const me = document.querySelector('.person-card.me-highlight');
        if (me) me.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    });
    document.getElementById('bulkSeedBtn')?.addEventListener('click', async () => {
      if (!confirm('سيتم رفع جميع الأفراد الحاليين (' + members.length + ' فردًا) إلى قاعدة بيانات Firestore (fazarafamli). هل تريد المتابعة؟')) return;
      if (typeof window.cloudBulkSeedDefault === 'function') {
        showToast('جارٍ رفع ' + members.length + ' فردًا إلى السحابة...');
        try {
          await window.cloudBulkSeedDefault();
          showToast('تم رفع الـ ' + members.length + ' فردًا إلى Firestore بنجاح ✓');
        } catch (e) {
          showToast('تعذّر الرفع — تأكد من قواعد Firestore والاتصال');
        }
      } else {
        showToast('الاتصال بـ Firebase غير مفعّل حاليًا');
      }
    });
