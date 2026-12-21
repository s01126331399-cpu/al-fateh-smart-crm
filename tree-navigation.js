// Wire bottom frosted nav pill, quick search icon, and floating golden + Add button
    document.querySelectorAll('.bnav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = btn.getAttribute('data-bnav');
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
        const targetPanel = document.getElementById('panel-' + t);
        if (targetPanel) targetPanel.classList.remove('hidden');
        if (t === 'lineage') {
          requestAnimationFrame(() => {
            if (typeof window.refreshLineagePanel === 'function') window.refreshLineagePanel();
          });
        }
        document.querySelectorAll('.bnav-btn').forEach(b => b.classList.toggle('active', b === btn));
        const fab = document.getElementById('fabAddPerson');
        if (fab) fab.classList.toggle('hidden', t !== 'tree');
        document.querySelector('.side-ctrl-pill')?.classList.toggle('hidden', t !== 'tree');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    document.getElementById('fabAddPerson')?.addEventListener('click', () => {
      document.getElementById('btnAddPersonTop')?.click();
    });
    document.getElementById('quickSearchBtn')?.addEventListener('click', () => {
      document.querySelector('.bnav-btn[data-bnav="tree"]')?.click();
      setTimeout(() => {
        const inp = document.getElementById('treeSearch');
        if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }, 60);
    });
