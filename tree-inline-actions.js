const rootStage = document.getElementById('fluidTreeRoot');
    if (rootStage) {
      rootStage.addEventListener('click', (e) => {
        if (e.target.closest('[data-inline-edit]')) {
          e.stopPropagation();
          inlineMode = inlineMode === 'edit' ? '' : 'edit';
          renderTree();
          setTimeout(() => document.getElementById('inEditName')?.focus(), 40);
          return;
        }
        if (e.target.closest('[data-inline-add]')) {
          e.stopPropagation();
          inlineMode = inlineMode === 'add' ? '' : 'add';
          renderTree();
          setTimeout(() => document.getElementById('inAddName')?.focus(), 40);
          return;
        }
        if (e.target.closest('[data-inline-cancel]')) {
          e.stopPropagation();
          inlineMode = '';
          renderTree();
          return;
        }
        // Reset inlineMode when navigating to another person
        if (e.target.closest('[data-focus]')) {
          inlineMode = '';
        }
      });

      rootStage.addEventListener('submit', (e) => {
        if (e.target.id === 'inlineEditForm') {
          e.preventDefault();
          const mem = members.find(m => m.id === focusId);
          if (!mem) return;
          const newName = (document.getElementById('inEditName').value || '').trim();
          const newPhone = (document.getElementById('inEditPhone').value || '').trim();
          const newAddr = (document.getElementById('inEditAddr').value || '').trim();
          if (!newName) return;
          const oldPrivate = typeof window.getPrivateMemberFields === 'function' ? window.getPrivateMemberFields(mem.id) : {};
          const privateMeta = {};
          if (String(oldPrivate.phone || '').trim() !== newPhone && newPhone) {
            const phoneChangeTime = new Date().toISOString();
            if (!String(oldPrivate.phone || '').trim()) privateMeta.phoneAddedAt = phoneChangeTime;
            privateMeta.phoneUpdatedAt = phoneChangeTime;
          }
          mem.name = newName;
          delete mem.phone; delete mem.address; delete mem.note;
          const nextPrivate = { ...oldPrivate, id: mem.id, phone: newPhone, address: newAddr, ...privateMeta };
          if (typeof window.upsertPrivateMemberData === 'function') window.upsertPrivateMemberData(nextPrivate);
          saveData();
          if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember({ ...mem, ...nextPrivate });
          addLog('edit', mem.name, 'تعديل سريع من نفس الصفحة');
          inlineMode = '';
          updateStats();
          renderTree();
          renderDirectory();
          showToast('تم حفظ التعديل ✓');
        } else if (e.target.id === 'inlineAddForm') {
          e.preventDefault();
          const name = (document.getElementById('inAddName').value || '').trim();
          const phone = (document.getElementById('inAddPhone').value || '').trim();
          const addr = (document.getElementById('inAddAddr').value || '').trim();
          if (!name) return;
          const createdTs = Date.now();
          const createdAt = new Date(createdTs).toISOString();
          const newObj = {
            id: 'm_' + createdTs + '_' + Math.floor(Math.random() * 999),
            name,
            parentId: focusId,
            role: 'ابن / فرد جديد'
          };
          const privateInfo = {
            id: newObj.id,
            phone,
            address: addr,
            note: '',
            createdAt,
            createdTs,
            phoneAddedAt: phone ? createdAt : '',
            phoneUpdatedAt: phone ? createdAt : ''
          };
          members.push(newObj);
          if (typeof window.upsertPrivateMemberData === 'function') window.upsertPrivateMemberData(privateInfo);
          saveData();
          if (typeof window.cloudSaveMember === 'function') window.cloudSaveMember({ ...newObj, ...privateInfo });
          addLog('add', name, 'إضافة سريعة من نفس الصفحة');
          inlineMode = '';
          updateStats();
          renderTree();
          renderDirectory();
          showToast('تمت إضافة «' + name + '» بنجاح ✓');
        }
      });
    }

    // Floating golden FAB "+ إضافة فرد" opens inline quick-add right on the same page (no modal!)
    document.getElementById('fabAddPerson')?.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      document.querySelector('.bnav-btn[data-bnav="tree"]')?.click();
      const focusedAdd = document.querySelector('#fluidTreeRoot.kinship-focus-root .focus-hero-card [data-inline-open-add][data-inline-kind="child"]');
      if (focusedAdd) {
        focusedAdd.click();
        return;
      }
      inlineMode = 'add';
      renderTree();
      setTimeout(() => {
        const inp = document.getElementById('inAddName');
        if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }, 60);
    }, true);
