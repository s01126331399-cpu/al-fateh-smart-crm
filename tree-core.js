const LINEAGE_77 = window.LINEAGE_77;
    const DEFAULT_MEMBERS = window.DEFAULT_MEMBERS;



    const MEMBERS_KEY = 'fazara_hub_members_v5_full';
    const LOGS_KEY = 'fazara_hub_logs_v1';
    const EDITOR_KEY = 'fazara_hub_editor_v1';

    let members = [];
    let logs = [];
    let auditEvents = [];
    let privateMemberData = new Map();
    let lineageFilter = 'all';

    // Public tree records intentionally contain genealogy only, never contact data.
    function publicMemberRecord(member) {
      return {
        id: String(member.id || ''),
        name: String(member.name || ''),
        parentId: String(member.parentId || ''),
        role: String(member.role || '')
      };
    }

    function redactLogText(value) {
      return String(value || '').replace(/(?:\+?[0-9٠-٩۰-۹][0-9٠-٩۰-۹\s().-]{6,}[0-9٠-٩۰-۹])/g, '[بيانات خاصة]');
    }

    function getPrivateMemberFields(personId) {
      return privateMemberData.get(String(personId)) || {};
    }

    window.getPrivateMemberFields = getPrivateMemberFields;
    window.upsertPrivateMemberData = function(record) {
      if (!record || !record.id) return;
      privateMemberData.set(String(record.id), { ...record, id: String(record.id) });
      updateStats();
      renderDirectory();
    };
    window.applyPrivateMemberData = function(records) {
      privateMemberData = new Map((Array.isArray(records) ? records : []).map(item => {
        const data = item && item.data ? item.data : item;
        const id = String((data && (data.id || data.memberId)) || (item && item.id) || '');
        return [id, { ...data, id }];
      }).filter(([id]) => !!id));
      updateStats();
      renderTree();
      renderDirectory();
    };
    window.clearPrivateMemberData = function() {
      privateMemberData.clear();
      updateStats();
      renderTree();
      renderDirectory();
    };

    function loadData() {
      try {
        const m = localStorage.getItem(MEMBERS_KEY);
        const storedMembers = m ? JSON.parse(m) : null;
        // Recover from an empty/corrupt local cache: an empty array must not erase the published family tree.
        members = (Array.isArray(storedMembers) && storedMembers.length ? storedMembers : DEFAULT_MEMBERS)
          .map(publicMemberRecord);
      } catch (e) { members = DEFAULT_MEMBERS.map(publicMemberRecord); }

      try {
        const l = localStorage.getItem(LOGS_KEY);
        logs = l ? JSON.parse(l).map(item => ({ ...item, detail: redactLogText(item.detail) })) : [
          { id: 'l0', type: 'add', editor: 'سليمان رمضان', target: 'شجرة العائلة', detail: 'استيراد الشجرة الكاملة من ملفات CSV الرسمية لقبيلة فزارة (505 فردًا مترابطًا + عمود النسب الكامل حتى آدم عليه السلام)', time: new Date().toLocaleString('ar-EG') }
        ];
      } catch (e) { logs = []; }

      // Replace any legacy local cache with genealogy-only records and redacted logs.
      try { localStorage.setItem(MEMBERS_KEY, JSON.stringify(members)); } catch (e) {}
      try { localStorage.setItem(LOGS_KEY, JSON.stringify(logs)); } catch (e) {}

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
    window.applyRemoteData = function(remoteMembers) {
      members = (Array.isArray(remoteMembers) && remoteMembers.length ? remoteMembers : DEFAULT_MEMBERS)
        .map(publicMemberRecord);
      window.members = members;
      try { localStorage.setItem(MEMBERS_KEY, JSON.stringify(members)); } catch (e) {}
      updateStats();
      renderTree();
      renderDirectory();
    };

    window.applyRemoteLogs = function(remoteLogs) {
      logs = Array.isArray(remoteLogs) ? remoteLogs.map(item => ({ ...item, detail: redactLogText(item.detail) })) : [];
      try { localStorage.setItem(LOGS_KEY, JSON.stringify(logs)); } catch (e) {}
      updateStats();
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
      // Never put phone numbers or contact details into activity logs.
      const safeDetail = String(detail || '').replace(/(?:\+?[0-9٠-٩۰-۹][0-9٠-٩۰-۹\s().-]{6,}[0-9٠-٩۰-۹])/g, '[بيانات خاصة]');
      entry.detail = safeDetail;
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
      const formatCount = value => Number(value || 0).toLocaleString('ar-EG');
      const privatePhoneCount = Array.from(privateMemberData.values()).filter(m => String(m.phone || '').trim()).length;
      document.getElementById('statMembers').textContent = formatCount(members.length);
      document.getElementById('statPhones').textContent = privateMemberData.size ? formatCount(privatePhoneCount) : '—';
      document.getElementById('statLineage').textContent = formatCount(Array.isArray(LINEAGE_77) ? LINEAGE_77.length : 0);
      document.getElementById('statLogs').textContent = formatCount(logs.length);
      const pm = document.getElementById('pillMembers'); if (pm) pm.textContent = formatCount(members.length);
      const pg = document.getElementById('pillLineage'); if (pg) pg.textContent = formatCount(Array.isArray(LINEAGE_77) ? LINEAGE_77.length : 0);
      const pp = document.getElementById('pillPhones'); if (pp) pp.textContent = 'للمسؤول فقط';
      const pl = document.getElementById('pillLogs'); if (pl) pl.textContent = formatCount(logs.length);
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
    function renderSmartCardActions(id) {
      return '<div class="smart-card-actions" data-smart-actions="'+id+'"><button type="button" class="smart-action-edit" data-edit="'+id+'" aria-label="تعديل" title="تعديل">✎</button><button type="button" class="smart-action-delete" data-del="'+id+'" aria-label="حذف" title="حذف">×</button><button type="button" class="smart-action-sibling" data-inline-open-add="'+id+'" data-inline-kind="sibling" aria-label="إضافة أخ" title="إضافة أخ">أخ</button><button type="button" class="smart-action-child" data-inline-open-add="'+id+'" data-inline-kind="child" aria-label="إضافة ابن" title="إضافة ابن">ابن</button></div>';
    }

    function renderPersonCard(m, colorClass, roleClass, isRoot, childCount, isExpanded, displayNameOverride = '', directoryMode = false) {
      const changeClass = recentChangeClass(m.name); 
      // Main whole-tree cards omit avatar markup entirely; other views retain their icons.
      const hideTreeAvatar = !!document.getElementById('fluidTreeRoot')?.classList.contains('whole-tree-root');
      const avatarHtml = hideTreeAvatar ? '' : '<div class="avatar ' + colorClass + '">' + esc(initials(m.name)) + '</div>';

      const privateInfo = getPrivateMemberFields(m.id);
      const hasPhone = privateInfo.phone && String(privateInfo.phone).trim();
      const hasAddr = privateInfo.address && String(privateInfo.address).trim();
      const cardDisplayName = displayNameOverride || getFirstNameOnly(m.name);
      const cardDisplayTitle = displayNameOverride || m.name;

      if (compactMode) {
        const metaParts = [];
        if (hasPhone) metaParts.push('📞 ' + privateInfo.phone);
        if (hasAddr) metaParts.push('📍 ' + privateInfo.address);
        const displayName = cardDisplayName;
        const clickAttr = directoryMode ? '' : (childCount > 0 ? `data-toggle-branch="${m.id}"` : `data-edit="${m.id}"`);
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
            ${renderSmartCardActions(m.id)}
          </div>
        `;
      }

      const phoneHtml = hasPhone ? `<span>📞 <a href="tel:${esc(privateInfo.phone)}">${esc(privateInfo.phone)}</a></span>` : '';
      const addrHtml = hasAddr ? `<span>📍 ${esc(privateInfo.address)}</span>` : '';
      const showContactRow = hasPhone || hasAddr || (privateInfo.note && String(privateInfo.note).trim());

      return `
        <div class="person-card ${isRoot ? 'root-style' : ''} ${m.isMe ? 'me-highlight' : ''}">
          <div class="person-head" ${isRoot ? 'style="justify-content:center;"' : ''}>
            ${hideTreeAvatar ? "" : avatarHtml}
            <div style="text-align:right; min-width:0;">
              <div class="p-name" title="${esc(cardDisplayTitle)}">${esc(cardDisplayName)}</div>
          ${renderSmartCardActions(m.id)}
              <span class="p-role ${roleClass}">${esc(m.role || 'فرد في العائلة')}</span>
            </div>
          </div>
          ${showContactRow ? `<div class="p-contact" ${isRoot ? 'style="justify-content:center;"' : ''}>
            ${addrHtml}
            ${phoneHtml}
            ${privateInfo.note ? `<span style="color:#0f766e;">📝 ${esc(privateInfo.note)}</span>` : ''}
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
        const privateInfo = getPrivateMemberFields(k.id);
        const hay = (k.name + ' ' + (k.role||'') + ' ' + (privateInfo.phone||'') + ' ' + (privateInfo.address||'') + ' ' + (privateInfo.note||'')).toLowerCase();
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




    function buildKinshipChildrenMap() {
      const map = new Map();
      members.forEach(person => {
        const parentId = person.parentId || '';
        if (!map.has(parentId)) map.set(parentId, []);
        map.get(parentId).push(person);
      });
      return map;
    }
    function countKinshipSubtree(rootId, childrenMap) {
      const seen = new Set(), queue = [rootId];
      while (queue.length) {
        const id = queue.shift();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        (childrenMap.get(id) || []).forEach(child => queue.push(child.id));
      }
      return seen.size;
    }
    function buildKinshipDescendantDepths(rootId, childrenMap) {
      const depths = new Map([[rootId, 0]]), queue = [rootId];
      while (queue.length) {
        const id = queue.shift(), nextDepth = (depths.get(id) || 0) + 1;
        (childrenMap.get(id) || []).forEach(child => {
          if (depths.has(child.id)) return;
          depths.set(child.id, nextDepth);
          queue.push(child.id);
        });
      }
      return depths;
    }

    function renderKinshipCard(person, context, relation, hasChildren, isOpen, isRoot = false) {
      const selectedClass = person.id === context.focus.id ? ' kinship-selected-card' : '';
      const card = `
        <div class="person-card kinship-tree-card${selectedClass}" data-tree-member="${esc(person.id)}">
          <div class="person-head" style="justify-content:center;">
            <div style="min-width:0;text-align:center;">
              <div class="p-name" data-focus="${esc(person.id)}" title="${esc(person.name)}">${esc(singleCardName(person.name))}</div>
              <div class="kinship-relation-label">${esc(relation || (isRoot ? 'الأصل المشترك' : 'من العائلة'))}</div>
            </div>
          </div>
          ${renderSmartCardActions(person.id)}
        </div>`;
      const toggle = hasChildren && !isRoot ? `
        <button type="button" class="kinship-toggle" data-kin-toggle aria-expanded="${isOpen?'true':'false'}" title="${isOpen?'طي الأبناء':'فتح الأبناء'}">
          ${isOpen?'−':'+'}
        </button>` : '';
      return card + toggle;
    }

    function renderKinshipBranchNode(person, context, generation, ancestry = new Set(), branchId = '') {
      if (!person || ancestry.has(person.id)) return '';
      const nextAncestry = new Set(ancestry);
      nextAncestry.add(person.id);
      const children = context.childrenMap.get(person.id) || [];
      const depth = generation - 1;
      const currentBranchId = depth === 1 ? person.id : branchId;
      const ancestorIndex = context.pathIndexById.get(person.id);
      const descendantDepth = context.descendantDepths.get(person.id);
      const isSelected = person.id === context.focus.id;
      let relation = 'من العائلة';
      if (isSelected) relation = 'الشخص المحدد';
      else if (context.parent && person.id === context.parent.id) relation = 'الأب';
      else if (ancestorIndex !== undefined) {
        const distance = context.pathUp.length - 1 - ancestorIndex;
        relation = distance === 2 ? 'الجد' : (distance === 1 ? 'الأب' : 'جد أعلى');
      } else if (descendantDepth === 1) relation = 'ابن';
      else if (descendantDepth === 2) relation = 'حفيد';
      else if (descendantDepth === 3) relation = 'حفيد الحفيد';
      else if (descendantDepth > 3) relation = 'من الذرية';
      else if (context.uncleIds.has(person.id)) relation = 'عم';
      else if (context.siblingIds.has(person.id)) relation = 'أخ';
      else if (context.uncleIds.has(currentBranchId)) relation = depth === 2 ? 'ابن العم' : 'من ذرية فرع العم';
      else if (context.siblingIds.has(currentBranchId)) relation = 'ابن الأخ';

      // Show two additional descendant generations by default, while keeping
      // distant branches collapsible for large families.
      const open = context.focusPathIds.has(person.id) ||
        (descendantDepth !== undefined && descendantDepth <= 2);
      const card = renderKinshipCard(person, context, relation, children.length > 0, open, false);
      const childrenHtml = children.length ? `
        <div class="children-stack" ${open?'':'hidden'}>
          ${renderKinshipBranchLevel(person.id, context, nextAncestry, generation, currentBranchId)}
        </div>` : '';
      const generationTone = ((generation - 2) % 8) + 1;
      return `
        <div class="branch-node gen-tone-${generationTone} ${children.length?'has-descendants':'terminal-sibling'} ${isSelected?'kinship-current-person':''}"
             data-generation="${generation - 1}" data-layout-generation="${generation}" data-tree-member="${esc(person.id)}">
          ${card}${childrenHtml}
        </div>`;
    }

    function renderKinshipBranchLevel(parentId, context, ancestry, parentGeneration, lineageRootId = parentId) {
      const children = context.childrenMap.get(parentId) || [];
      if (!children.length) return '';
      const branchChildren = [];
      const terminalChildren = [];
      children.forEach(child => {
        if (ancestry.has(child.id)) return;
        ((context.childrenMap.get(child.id) || []).length ? branchChildren : terminalChildren).push(child);
      });
      const generation = parentGeneration + 1;
      const renderNode = person => renderKinshipBranchNode(
        person, context, generation, new Set(ancestry), lineageRootId
      );
      const terminalHtml = terminalChildren.length
        ? `<div class="terminal-sibling-group">${terminalChildren.map(renderNode).join('')}</div>`
        : '';
      const branchHtml = branchChildren.length
        ? `<div class="branch-sibling-row">${branchChildren.map(renderNode).join('')}</div>`
        : '';
      return `<div class="branch-level" data-parent-id="${esc(parentId)}">${terminalHtml}${branchHtml}</div>`;
    }

    function buildFocusKinshipPanel(focus, pathUp, byId) {
      const childrenMap = buildKinshipChildrenMap();
      const parent = focus.parentId ? byId.get(focus.parentId) : null;
      const grandparent = parent && parent.parentId ? byId.get(parent.parentId) : null;
      const branchRoot = grandparent || parent || focus;
      let branchRootIndex = pathUp.findIndex(person => person.id === branchRoot.id);
      if (branchRootIndex < 0) branchRootIndex = Math.max(0, pathUp.length - 1);
      const ancestorsAboveRoot = pathUp.slice(0, branchRootIndex);
      const focusPathIds = new Set(pathUp.slice(branchRootIndex).map(person => person.id));
      const pathIndexById = new Map(pathUp.map((person, index) => [person.id, index]));
      const descendantDepths = buildKinshipDescendantDepths(focus.id, childrenMap);
      const siblingIds = new Set(parent
        ? (childrenMap.get(parent.id) || []).filter(person => person.id !== focus.id).map(person => person.id)
        : []);
      const uncleIds = new Set(parent && parent.parentId
        ? (childrenMap.get(parent.parentId) || []).filter(person => person.id !== parent.id).map(person => person.id)
        : []);
      const familyCount = countKinshipSubtree(branchRoot.id, childrenMap);
      const context = {
        focus,parent,branchRoot,childrenMap,pathUp,pathIndexById,focusPathIds,
        descendantDepths,siblingIds,uncleIds,openAllByDefault:false
      };
      const ancestorsHtml = ancestorsAboveRoot.length ? `
        <div class="kinship-ancestor-area">
          <div class="kinship-ancestor-title">الأجداد الأعلى</div>
          <div class="kinship-ancestor-track">
            ${ancestorsAboveRoot.map(person => `
              <button type="button" class="kinship-ancestor-chip" data-focus="${esc(person.id)}" title="${esc(person.name)}">
                ${esc(singleCardName(person.name))}
              </button>`).join('<span class="kinship-ancestor-arrow" aria-hidden="true">←</span>')}
          </div>
        </div>` : '';
      const openAllButton = familyCount > 24
        ? '<button type="button" class="kinship-open-all" data-kin-open-all>فتح كل الفروع (' + familyCount.toLocaleString('ar-EG') + ')</button>'
        : '';
      const rootChildren = childrenMap.get(branchRoot.id) || [];
      const rootCard = renderKinshipCard(branchRoot, context, 'الأصل المشترك', rootChildren.length > 0, true, true);
      const rootBranch = `
        <div class="whole-tree-branch kinship-root-branch" data-layout-generation="1" data-tree-member="${esc(branchRoot.id)}">
          ${rootCard}
          ${rootChildren.length ? `<div class="whole-tree-branches">${renderKinshipBranchLevel(branchRoot.id, context, new Set([branchRoot.id]), 1)}</div>` : ''}
        </div>`;
      const headingHtml = `
        <section class="kinship-family-panel" dir="rtl" aria-label="شجرة العائلة حول الشخص المحدد">
          <div class="kinship-panel-head">
            <div><h3>شجرة العائلة والأقارب</h3><p>كل بطاقة موضح أسفلها نوع صلة القرابة بالشخص المحدد</p></div>
            <span class="kinship-member-count">${familyCount.toLocaleString('ar-EG')} فردًا في نطاق القرابة المعروض</span>
          </div>
          ${ancestorsHtml}
          <div class="kinship-toolbar"><span>اضغط على الاسم للانتقال إليه، وعلى (+) لفتح ذريته.</span>${openAllButton}</div>
        </section>`;
      const noteHtml = '<p class="kinship-family-note">تُبنى صلات القرابة من روابط الأب المسجلة. محاذاة الأجيال وخطوط التوصيل تستخدم نظام الشجرة الرئيسية.</p>';
      return headingHtml + rootBranch + noteHtml;
    }

    function bindKinshipTreeControls(rootEl) {
      if (!rootEl || rootEl.dataset.kinshipControlsBound) return;
      rootEl.addEventListener('click', event => {
        const openAllButton = event.target.closest('[data-kin-open-all]');
        if (openAllButton) {
          event.preventDefault();
          rootEl.querySelectorAll('.children-stack').forEach(container => { container.hidden = false; });
          rootEl.querySelectorAll('[data-kin-toggle]').forEach(button => {
            button.setAttribute('aria-expanded','true');
            button.textContent = '−';
            button.title = 'طي الأبناء';
          });
          if (typeof window.scheduleTreeLayout === 'function') window.scheduleTreeLayout(120);
          return;
        }
        const toggleButton = event.target.closest('[data-kin-toggle]');
        if (!toggleButton) return;
        event.preventDefault();
        event.stopPropagation();
        const node = toggleButton.closest('.branch-node');
        const children = node && node.querySelector(':scope > .children-stack');
        if (!children) return;
        children.hidden = !children.hidden;
        const isOpen = !children.hidden;
        toggleButton.setAttribute('aria-expanded',isOpen?'true':'false');
        toggleButton.textContent = isOpen?'−':'+';
        toggleButton.title = isOpen?'طي الأبناء':'فتح الأبناء';
        if (typeof window.scheduleTreeLayout === 'function') window.scheduleTreeLayout(120);
        else if (typeof window.drawSmartConnectors === 'function') window.drawSmartConnectors();
      });
      rootEl.dataset.kinshipControlsBound = '1';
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
        rootEl.classList.remove('kinship-focus-root');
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

      const kids = cmap.get(focus.id) || [];
      const pathUp = buildPathUp(focus.id, byId);
      const kinshipPanelHtml = buildFocusKinshipPanel(focus, pathUp, byId);

      const isLongRoot = focus.name.length > 48;
      const focusDisplayName = isLongRoot ? 'سيف' : singleCardName(focus.name);
      const focusPrivate = getPrivateMemberFields(focus.id);
      const focusSub = isLongRoot
        ? (focus.role || 'الجد الجامع للشجرة')
        : (focus.role && !focus.role.startsWith('فرد في القبيلة') ? focus.role : (focusPrivate.address || (kids.length ? kids.length + ' من الأبناء' : 'اضغط + لإضافة ابن / ابنة')));

      // Focus card uses the same click-to-reveal quick actions as every main-tree card.
      const heroHtml = `
        <div class="focus-band">
          <div class="focus-hero-card person-card ${focus.isMe ? 'is-me' : ''}" data-tree-member="${esc(focus.id)}">
            <div class="hero-orb" aria-hidden="true">${esc(initials(focusDisplayName))}</div>
            <div class="hero-name p-name" title="${esc(focus.name)}">${esc(focusDisplayName)}</div>
            <div class="hero-subrole">${esc(focusSub)}</div>
            ${focusPrivate.phone ? `<div class="focus-phone">📞 <a href="tel:${esc(focusPrivate.phone)}">${esc(focusPrivate.phone)}</a></div>` : ''}
            ${renderSmartCardActions(focus.id)}
          </div>
        </div>
      `;

      rootEl.classList.add('whole-tree-root','kinship-focus-root');
      rootEl.innerHTML = heroHtml + kinshipPanelHtml;
      bindKinshipTreeControls(rootEl);
      if (typeof window.applyTreeViewMode === 'function') window.applyTreeViewMode();
      if (typeof window.scheduleTreeLayout === 'function') window.scheduleTreeLayout(120);
      else if (typeof window.drawSmartConnectors === 'function') window.drawSmartConnectors();
    }

    function renderLineage() {
      const input = document.getElementById('lineageSearch');
      const grid = document.getElementById('lineageGrid');
      if (!grid) return;

      const normalizeText = value => String(value || '')
        .normalize('NFKC')
        .replace(/[\\u064B-\\u065F\\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[ـ]/g, '')
        .replace(/\\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('ar');

      const q = normalizeText(input ? input.value : '');
      const source = Array.isArray(LINEAGE_77) ? LINEAGE_77 : [];
      const activeFilter = ['all', 'family', 'tribe', 'heritage'].includes(lineageFilter)
        ? lineageFilter
        : 'all';

      const list = source.filter(item => {
        const tier = String(item && item.tier || '');
        if (activeFilter !== 'all' && tier !== activeFilter) return false;
        if (!q) return true;
        return normalizeText(item && item.name).includes(q) ||
          normalizeText(item && item.note).includes(q);
      });

      grid.setAttribute('dir', 'rtl');
      grid.dataset.activeFilter = activeFilter;
      grid.dataset.renderedCount = String(list.length);
      grid.innerHTML = list.length ? list.map(item => {
        const tier = String(item.tier || 'heritage');
        const badge = tier === 'family' ? 'النسب العائلي' : tier === 'tribe' ? 'فزارة وعدنان' : 'تسلسل تراثي';
        return `
          <div class="lin-card t-${esc(tier)}">
            <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-bottom:3px;">
              <span>${badge}</span>
              <strong>الجيل ${esc(item.g)}</strong>
            </div>
            <div style="font-size:16px; font-weight:800;">${esc(item.name)}</div>
            <div style="font-size:12px; color:#475569; margin-top:2px;">${esc(item.note || '')}</div>
          </div>
        `;
      }).join('') : '<div class="lineage-empty" role="status">لا توجد عناصر مطابقة لهذا البحث أو التصنيف.</div>';
    }

    // Re-render on demand when the tab becomes visible, as well as on every filter/search change.
    window.refreshLineagePanel = renderLineage;

    function getDirectoryNameTokens(value) {
      return String(value || '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/[A-Za-z0-9_@#.-]+/g, ' ')
        .replace(/[،,؛:()[\]{}]/g, ' ')
        .split(/\s+/)
        .map(part => part.trim())
        .filter(part => part && part !== 'بن' && part !== 'ابن');
    }

    // Build the person's name from their own stored name and verified parent links.
    // Repeated names are extended only as far as needed to distinguish separate people.
    function getDirectoryNameParts(member, byId) {
      const parts = [];
      const seen = new Set();
      let current = member;
      while (current && parts.length < 20 && !seen.has(String(current.id))) {
        seen.add(String(current.id));
        const tokens = getDirectoryNameTokens(current.name);
        let overlap = 0;
        const overlapLimit = Math.min(parts.length, tokens.length);
        for (let size = overlapLimit; size > 0; size--) {
          const suffix = parts.slice(parts.length - size);
          if (suffix.every((part, index) => part === tokens[index])) { overlap = size; break; }
        }
        for (const token of tokens.slice(overlap)) {
          if (parts.length >= 20) break;
          parts.push(token);
        }
        current = current.parentId ? byId.get(String(current.parentId)) : null;
      }
      return parts;
    }

    function normalizeDirectoryName(value) {
      return String(value || '')
        .normalize('NFKC')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('ar');
    }

    function getDirectoryDisplayNames(phoneMembers, byId) {
      const entries = phoneMembers.map(member => ({
        member,
        parts: getDirectoryNameParts(member, byId),
        visibleParts: 4
      }));

      // If two people share the same first four parts, extend both names using
      // their actual father/grandfather chain until the labels become distinct.
      for (let pass = 0; pass < 20; pass++) {
        const groups = new Map();
        entries.forEach(entry => {
          const label = entry.parts.slice(0, entry.visibleParts).join(' ') || entry.member.name || '';
          const key = normalizeDirectoryName(label);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(entry);
        });

        let extended = false;
        groups.forEach(group => {
          if (group.length < 2) return;
          group.forEach(entry => {
            if (entry.visibleParts < entry.parts.length) {
              entry.visibleParts++;
              extended = true;
            }
          });
        });
        if (!extended) break;
      }

      // When two legacy records have identical recorded ancestry, use a stable
      // record suffix instead of hiding or merging either family record.
      const finalGroups = new Map();
      entries.forEach(entry => {
        const label = entry.parts.slice(0, entry.visibleParts).join(' ') || entry.member.name || '';
        const key = normalizeDirectoryName(label);
        if (!finalGroups.has(key)) finalGroups.set(key, []);
        finalGroups.get(key).push(entry);
      });
      finalGroups.forEach(group => {
        if (group.length < 2) return;
        group.forEach(entry => {
          const id = String(entry.member.id || '');
          entry.extraSuffix = ' — سجل ' + (id.slice(-5) || 'غير محدد');
        });
      });

      return new Map(entries.map(entry => {
        const label = entry.parts.slice(0, entry.visibleParts).join(' ') || entry.member.name || 'اسم غير مسجل';
        return [String(entry.member.id), label + (entry.extraSuffix || '')];
      }));
    }

    function directoryDateValue(value) {
      if (value == null || value === '') return 0;
      if (typeof value === 'number' && Number.isFinite(value)) return value < 100000000000 ? value * 1000 : value;
      if (typeof value === 'object') {
        if (typeof value.toMillis === 'function') return value.toMillis();
        if (typeof value.seconds === 'number') return value.seconds * 1000;
        if (typeof value._seconds === 'number') return value._seconds * 1000;
        return 0;
      }
      const parsed = Date.parse(String(value));
      return Number.isFinite(parsed) ? parsed : 0;
    }

    function getDirectoryMemberTimestamp(member) {
      const dateFields = ['phoneUpdatedAt','phoneAddedAt','createdAt','created_at','createdTs','created_ts','addedAt','added_at','addedTs','added_ts','registeredAt','registered_at','joinedAt','dateAdded'];
      for (const field of dateFields) {
        const value = directoryDateValue(member[field]);
        if (value) return value;
      }

      // New UI-created IDs embed Date.now(); this also supports records created before date fields were added.
      const idTimestamp = String(member.id || '').match(/^(?:p|m)_(\d{13})(?:_|$)/);
      if (idTimestamp) return Number(idTimestamp[1]);

      // Older change logs can supply the phone-entry date for records that predate timestamps.
      const matchingLogs = logs.filter(entry =>
        entry && entry.target === member.name &&
        (entry.type === 'add' || (entry.type === 'edit' && /هاتف|تليفون|رقم/i.test(String(entry.detail || ''))))
      );
      const loggedTime = matchingLogs.reduce((latest, entry) =>
        Math.max(latest, directoryDateValue(entry.ts || entry.time)), 0);
      if (loggedTime) return loggedTime;

      // Legacy f_ identifiers are sequential source IDs, not calendar dates; use them only as a stable fallback.
      const legacySequence = String(member.id || '').match(/(?:^|_)(\d{5,})(?:$|_)/);
      return legacySequence ? Number(legacySequence[1]) : 0;
    }

    function getDirectoryPhoneMembers() {
      return members
        .map(member => ({ ...member, ...getPrivateMemberFields(member.id) }))
        .filter(member => String(member.phone || '').trim().length > 0)
        .slice()
        .sort((a, b) => getDirectoryMemberTimestamp(b) - getDirectoryMemberTimestamp(a));
    }

    function openDirectoryMemberInTree(memberId) {
      const person = members.find(member => String(member.id) === String(memberId));
      if (!person) { showToast('تعذر العثور على هذا العضو في الشجرة'); return; }

      document.querySelector('.bnav-btn[data-bnav="tree"]')?.click();
      focusId = person.id;
      showWholeTree = false;
      inlineMode = '';

      const viewSelector = document.getElementById('single-tree-view');
      if (viewSelector && viewSelector.value !== 'original') {
        viewSelector.value = 'original';
        viewSelector.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        renderTree();
      }

      requestAnimationFrame(() => requestAnimationFrame(() => {
        const root = document.getElementById('fluidTreeRoot');
        const focusCard = root?.querySelector('.kinship-current-person .kinship-selected-card') ||
          root?.querySelector('.kinship-selected-card') ||
          root?.querySelector('.focus-hero-card') ||
          root?.querySelector('[data-tree-member="' + CSS.escape(String(person.id)) + '"]');
        (focusCard || document.querySelector('.tree-canvas') || document.getElementById('treeStage'))
          ?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }));
    }

    function bindDirectoryMemberNavigation(grid) {
      if (!grid || grid.dataset.directoryNavigationBound === 'true') return;
      grid.dataset.directoryNavigationBound = 'true';

      grid.addEventListener('click', event => {
        const openButton = event.target.closest('[data-directory-open-tree]');
        if (openButton) {
          event.preventDefault();
          event.stopPropagation();
          openDirectoryMemberInTree(openButton.getAttribute('data-directory-open-tree'));
          return;
        }

        if (event.target.closest('button,a,input,select,textarea,[data-edit],[data-del],[data-inline-open-add]')) return;
        const entry = event.target.closest('[data-directory-member-id]');
        if (entry) openDirectoryMemberInTree(entry.getAttribute('data-directory-member-id'));
      });

      grid.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const entry = event.target.closest('[data-directory-member-id]');
        if (!entry || event.target !== entry) return;
        event.preventDefault();
        openDirectoryMemberInTree(entry.getAttribute('data-directory-member-id'));
      });
    }

    function renderDirectory() {
      const q = document.getElementById('dirSearch').value.trim().toLocaleLowerCase('ar');
      const grid = document.getElementById('directoryGrid');
      const summary = document.getElementById('directorySummary');
      if (grid) grid.setAttribute('dir', 'rtl');
      if (!grid) return;
      bindDirectoryMemberNavigation(grid);

      const byId = new Map(members.map(member => [String(member.id), member]));
      const phoneMembers = getDirectoryPhoneMembers();
      const displayNames = getDirectoryDisplayNames(phoneMembers, byId);
      if (!privateMemberData.size) {
        grid.innerHTML = '';
        if (summary) summary.textContent = 'دليل الهواتف والعناوين خاص بالمسؤول المعتمد فقط.';
        return;
      }
      const list = phoneMembers.filter(member => {
        const fullName = displayNames.get(String(member.id)) || member.name;
        const haystack = [fullName, member.name, member.phone, member.address, member.role].join(' ').toLocaleLowerCase('ar');
        return !q || haystack.includes(q);
      });

      if (summary) summary.textContent = list.length
        ? 'يعرض ' + list.length + ' عضوًا لديهم أرقام هواتف — الأحدث تسجيلًا أولًا. اضغط على البطاقة لفتح فرعه في الشجرة.'
        : 'لا توجد نتائج لأعضاء لديهم أرقام هواتف مطابقة للبحث';

      const avs = ['av-teal','av-amber','av-sky','av-indigo','av-rose'];
      grid.innerHTML = list.map((member, idx) => {
        const displayName = displayNames.get(String(member.id)) || member.name;
        const card = renderPersonCard(member, avs[idx % avs.length], 'role-indigo', false, 0, false, displayName, true);
        return '<div class="directory-member-entry" data-directory-member-id="' + esc(member.id) + '" tabindex="0" role="group" aria-label="فتح شجرة ' + esc(displayName) + '">' +
          card +
          '<button type="button" class="directory-open-tree" data-directory-open-tree="' + esc(member.id) + '">عرض فرعه في الشجرة <span aria-hidden="true">↗</span></button>' +
          '</div>';
      }).join("");
    }
    function logPhoneFor(target) {
      // Contact data is never appended to activity messages.
      return '';
    }
    window.applyAuditEvents = function(events) {
      auditEvents = Array.isArray(events) ? events.map(item => ({ ...item, detail: redactLogText(item.detail) })) : [];
      renderAuditEvents();
    };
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
              <span>← <strong>${esc(l.target)}</strong>: ${esc(redactLogText(l.detail))}</span>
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
        const privateInfo = getPrivateMemberFields(p.id);
        document.getElementById('fPhone').value = privateInfo.phone || '';
        document.getElementById('fAddress').value = privateInfo.address || '';
        document.getElementById('fNote').value = privateInfo.note || '';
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
        const privateInfo = getPrivateMemberFields(member.id);
        const haystack = normalizeSearch([
          member.name, privateInfo.phone, privateInfo.address, member.role, privateInfo.note, path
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
        const privateInfo = getPrivateMemberFields(member.id);
        const meta = [privateInfo.phone, privateInfo.address].filter(Boolean).join(' · ');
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
      // The selected person's relatives now appear as a connected family tree below.
      const lineageDisplay = document.getElementById('searchSelectedLineage');
      if (lineageDisplay) {
        lineageDisplay.classList.add('hidden');
        lineageDisplay.textContent = '';
        lineageDisplay.removeAttribute('title');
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
        privateMemberData.delete(String(id));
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
          const oldPrivate = getPrivateMemberFields(old.id);
          if (String(oldPrivate.phone || '').trim() !== phone) changes.push('تم تحديث رقم الهاتف');
          if (String(oldPrivate.address || '').trim() !== address) changes.push('تم تحديث العنوان');
          if (String(oldPrivate.note || '').trim() !== note) changes.push('تم تحديث الملاحظات');
          const phoneChanged = String(oldPrivate.phone || '').trim() !== phone;
          const phoneChangeTime = new Date().toISOString();
          const privateMeta = phoneChanged && phone ? {
            phoneAddedAt: String(oldPrivate.phone || '').trim() ? (oldPrivate.phoneAddedAt || phoneChangeTime) : phoneChangeTime,
            phoneUpdatedAt: phoneChangeTime
          } : {};
          members[idx] = publicMemberRecord({ ...old, name, parentId: old.id === 'p_root' ? '' : parentId, role });
          const nextPrivate = { ...oldPrivate, id: old.id, phone, address, note, ...privateMeta };
          privateMemberData.set(String(old.id), nextPrivate);
          if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember({ ...members[idx], ...nextPrivate });
          addLog('edit', name, changes.length ? changes.join(' · ') : 'تم حفظ البيانات دون تغيير ظاهر');
        }
        showToast('تم حفظ التعديل وتسجيله في السجل');
      } else {
        const createdTs = Date.now();
        const createdAt = new Date(createdTs).toISOString();
        const newId = 'p_' + createdTs;
        const newMemberObj = publicMemberRecord({ id: newId, name, parentId, role });
        const privateInfo = {
          id: newId, phone, address, note,
          phoneAddedAt: phone ? createdAt : '',
          phoneUpdatedAt: phone ? createdAt : ''
        };
        members.push(newMemberObj);
        privateMemberData.set(String(newId), privateInfo);
        expandedNodes.add(parentId);
        if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember({ ...newMemberObj, ...privateInfo });
        const parentObj = members.find(m => m.id === parentId);
        addLog('add', name, `أُضيف تحت «${parentObj ? parentObj.name : 'الجد'}»`);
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
      const backup = {
        exportedAt: new Date().toISOString(),
        members: members.map(publicMemberRecord),
        logs: logs.map(item => ({ ...item, detail: redactLogText(item.detail) }))
      };
      const isAdmin = typeof window.fazaraCanEditTree === 'function' && window.fazaraCanEditTree();
      if (isAdmin) backup.privateMembers = Array.from(privateMemberData.values());
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'fazara_family_hub_backup.json'; a.click();
      URL.revokeObjectURL(url);
      showToast(isAdmin ? 'تم تنزيل نسخة احتياطية كاملة تشمل البيانات الخاصة' : 'تم تنزيل نسخة احتياطية لبيانات النسب العامة فقط');
    });

    document.getElementById('importJsonInput').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return;
      if (typeof window.fazaraCanEditTree !== 'function' || !window.fazaraCanEditTree()) {
        showToast('استيراد النسخ الاحتياطية متاح للمسؤول المعتمد فقط');
        e.target.value = '';
        return;
      }
      const r = new FileReader();
      r.onload = async () => {
        try {
          const parsed = JSON.parse(r.result);
          if (!parsed || !Array.isArray(parsed.members)) throw new Error('صيغة النسخة الاحتياطية غير صحيحة');

          const privateFromBackup = new Map(
            (Array.isArray(parsed.privateMembers) ? parsed.privateMembers : [])
              .filter(item => item && item.id)
              .map(item => [String(item.id), item])
          );
          const importedPrivate = new Map(privateMemberData);

          members = parsed.members.map(raw => {
            const publicRecord = publicMemberRecord(raw);
            const id = String(publicRecord.id);
            const existingPrivate = importedPrivate.get(id) || {};
            const embeddedPrivate = { ...raw };
            ['id', 'name', 'parentId', 'role'].forEach(key => delete embeddedPrivate[key]);
            const privateRecord = {
              ...existingPrivate,
              ...embeddedPrivate,
              ...(privateFromBackup.get(id) || {}),
              id
            };
            if (Object.keys(privateRecord).some(key => key !== 'id')) importedPrivate.set(id, privateRecord);
            return publicRecord;
          });

          privateMemberData = importedPrivate;
          if (Array.isArray(parsed.logs)) {
            logs = parsed.logs.map(item => ({ ...item, detail: redactLogText(item.detail) }));
          }
          const cloudWrites = members.map(member => {
            const privateInfo = getPrivateMemberFields(member.id);
            return typeof window.cloudSaveMember === 'function'
              ? window.cloudSaveMember({ ...member, ...privateInfo })
              : Promise.resolve();
          });
          await Promise.all(cloudWrites);
          addLog('edit', 'استيراد بيانات', `تم استيراد نسخة احتياطية (${file.name}) دون كشف بيانات الاتصال في السجل`);
          refreshAll();
          showToast('تم استيراد التحديثات وحفظها سحابيًا');
        } catch (err) {
          console.error('تعذر استيراد النسخة الاحتياطية:', err);
          showToast('تعذر استيراد النسخة الاحتياطية. لم تُحذف البيانات السحابية.');
        } finally {
          e.target.value = '';
        }
      };
      r.readAsText(file);
    });

    document.getElementById('btnExportCsv').addEventListener('click', () => {
      const byId = new Map(members.map(member => [String(member.id), member]));
      const phoneMembers = getDirectoryPhoneMembers();
      const displayNames = getDirectoryDisplayNames(phoneMembers, byId);
      const rows = [['الاسم الرباعي / الاسم المميز','صلة القرابة','رقم التليفون','العنوان','ملاحظات']];
      phoneMembers.forEach(m => rows.push([displayNames.get(String(m.id)) || m.name, m.role, m.phone, m.address, m.note]));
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


/* Public read-only member accessor for isolated modules; returned array is a snapshot. */
window.getTreeMembers = () => members.slice();

/* Only an administrator-approved, unambiguous name/father correction can update the tree. */
window.applyApprovedTreeCorrection = async (personId, fieldKey, proposedValue) => {
  const index = members.findIndex(item => String(item.id) === String(personId));
  if (index < 0) return { applied: false, message: 'الفرد غير موجود في بيانات الشجرة الحالية.' };
  const value = String(proposedValue || '').trim().replace(/\s+/g, ' ');
  if (!value) return { applied: false, message: 'المعلومة المقترحة فارغة.' };

  const original = members[index];
  const updated = { ...original };
  let auditText = '';

  if (fieldKey === 'name') {
    if (original.name === value) return { applied: true, message: 'الاسم مطابق بالفعل.' };
    updated.name = value;
    auditText = 'اعتماد تصحيح الاسم من «' + original.name + '» إلى «' + value + '»';
  } else if (fieldKey === 'father') {
    const normalizeExact = text => String(text || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ar');
    const matches = members.filter(item =>
      String(item.id) !== String(personId) && normalizeExact(item.name) === normalizeExact(value)
    );
    if (matches.length !== 1) {
      return {
        applied: false,
        message: matches.length
          ? 'يوجد أكثر من شخص بالاسم المقترح للأب؛ يجب تحديد معرّف الأب الصحيح يدويًا.'
          : 'لم أجد أبًا مسجلًا بالاسم المقترح. أضف الأب أو حدّد سجله أولًا.'
      };
    }
    const newParent = matches[0];
    let cursor = newParent;
    const seen = new Set();
    while (cursor && !seen.has(String(cursor.id))) {
      if (String(cursor.id) === String(personId)) {
        return { applied: false, message: 'هذا الربط سيُنشئ حلقة في شجرة النسب، لذلك تم منعه.' };
      }
      seen.add(String(cursor.id));
      cursor = cursor.parentId
        ? members.find(item => String(item.id) === String(cursor.parentId))
        : null;
    }
    if (String(original.parentId || '') === String(newParent.id)) {
      return { applied: true, message: 'الأب المقترح هو المسجل بالفعل.' };
    }
    updated.parentId = newParent.id;
    auditText = 'اعتماد تصحيح الأب إلى «' + newParent.name + '»';
  } else {
    return {
      applied: false,
      message: 'هذا المحور لا يقابل حقلًا مباشرًا قابلًا للتعديل في بنية الشجرة. تم إبقاء التصحيح كمقترح معتمد للتنفيذ اليدوي.'
    };
  }

  if (typeof window.cloudSaveMember !== 'function') {
    return { applied: false, message: 'مزامنة Firebase غير جاهزة؛ لم يتم تغيير بيانات الشجرة.' };
  }
  try {
    await window.cloudSaveMember(updated);
  } catch (error) {
    return { applied: false, message: 'فشل حفظ التعديل على Firestore؛ لم يتم اعتماد التغيير محليًا.' };
  }

  const currentIndex = members.findIndex(item => String(item.id) === String(personId));
  if (currentIndex >= 0) members[currentIndex] = updated;
  window.members = members;
  addLog('edit', updated.name, auditText);
  refreshAll();
  showToast('تم تطبيق التصحيح المعتمد وتسجيله في سجل الشجرة.');
  return { applied: true, message: 'تم تطبيق التصحيح.' };
};



/* Approved registrations become tree records only after an admin decision. */
window.addApprovedTreeChild = async function(parentId, fullName) {
 if(typeof window.fazaraCanEditTree!=="function"||!window.fazaraCanEditTree())return{added:false,message:"هذه العملية للمسؤول المعتمد فقط."};
 const parent=members.find(x=>String(x.id)===String(parentId)),name=String(fullName||"").trim().replace(/\s+/g," ");
 if(!parent||!name)return{added:false,message:"اسم الأب أو الابن غير صالح."};
 const norm=v=>String(v||"").normalize("NFKC").replace(/[\u064B-\u065F\u0670]/g,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/\s+/g," ").trim().toLowerCase();
 const duplicate=members.find(x=>String(x.parentId)===String(parentId)&&norm(x.name)===norm(name));
 if(duplicate)return{added:true,id:String(duplicate.id),alreadyExists:true};
 if(typeof window.cloudSaveMember!=="function")return{added:false,message:"مزامنة Firebase غير جاهزة."};
 const id="p_"+Date.now()+"_"+Math.floor(Math.random()*100000),record=publicMemberRecord({id,name,parentId:String(parentId),role:"ابن"});
 try{await window.cloudSaveMember(record);}catch(e){return{added:false,message:"فشل حفظ الابن في Firestore؛ لم يتم اعتماده."};}
 members.push(record);window.members=members;expandedNodes.add(String(parentId));
 addLog("add",name,"تم اعتماد طلب إضافة ابن تحت «"+parent.name+"» بعد مراجعة المسؤول.");
 refreshAll();showToast("تم اعتماد إضافة الابن وربطه بالأب ✓");
 return{added:true,id};
};

/* Navigate directly to the verified member/father branch linked to a phone account. */
window.openTreeAtPerson = function(personId) {
  const target = members.find(member => String(member.id) === String(personId));
  if (!target || typeof jumpToTreePerson !== 'function') return false;
  jumpToTreePerson(String(target.id));
  return true;
};
