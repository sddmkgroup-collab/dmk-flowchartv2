// ═══════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════
let _editMode = false;        // global edit mode toggle
let _editingFlowWrap = null;  // current flow-wrap being edited
let _selectedNode = null;     // selected SVG <g> node
let _pendingImgs = {};        // {sid: dataURL}
let _customSteps = {};        // {secId: [{sid,lbl,dsc,img},...]}
let _customCats = [];         // [{id,name,color,guides:[]}]
let _customFlows = {};        // {secId: svgInnerHTML}

// ═══════════════════════════════════════════════
// NAV
// ═══════════════════════════════════════════════
function go(secId) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const sec = document.getElementById('sec-' + secId);
  if (sec) sec.classList.add('active');
  const nav = document.getElementById('nav-' + secId);
  if (nav) nav.classList.add('active');
  // Sync editor module select if going to editor
  if (secId === 'editor') {
    syncEditorModule();
  }
}

// ═══════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════
function showToast(msg) {
  const t = document.getElementById('global-toast');
  t.textContent = msg || '✓ Tersimpan';
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

// ═══════════════════════════════════════════════
// MODAL HELPERS
// ═══════════════════════════════════════════════
function openModal(id) {
  document.getElementById(id).classList.add('open');
}
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}
// Close on overlay click
document.addEventListener('click', function(e) {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});

// ═══════════════════════════════════════════════
// EDIT MODE TOGGLE (global)
// ═══════════════════════════════════════════════
function toggleEditMode() {
  _editMode = !_editMode;
  // Show/hide step action buttons
  document.querySelectorAll('.step-actions').forEach(a => {
    a.classList.toggle('visible', _editMode);
  });
  // Show/hide add-step rows
  document.querySelectorAll('.add-step-row').forEach(r => {
    r.classList.toggle('visible', _editMode);
  });
  // Update flow toggle btn states
  document.querySelectorAll('.flow-toggle-edit').forEach(btn => {
    btn.classList.remove('active');
  });
}

// ═══════════════════════════════════════════════
// FLOW EDIT
// ═══════════════════════════════════════════════
function toggleFlowEdit(btn) {
  const wrap = btn.closest('.flow-wrap');
  const bar = wrap.querySelector('.flow-edit-bar');
  const isActive = btn.classList.contains('active');
  // Deactivate all others
  document.querySelectorAll('.flow-toggle-edit.active').forEach(b => {
    b.classList.remove('active');
    b.closest('.flow-wrap').querySelector('.flow-edit-bar').classList.remove('visible');
  });
  if (!isActive) {
    btn.classList.add('active');
    bar.classList.add('visible');
    _editingFlowWrap = wrap;
    // Make SVG nodes clickable
    enableFlowNodeSelect(wrap);
  } else {
    _editingFlowWrap = null;
  }
}

function enableFlowNodeSelect(wrap) {
  const svg = wrap.querySelector('svg.flow');
  if (!svg) return;
  svg.querySelectorAll('g[class^="fc-"]').forEach(g => {
    g.style.cursor = 'pointer';
    g.onclick = function() {
      // Deselect
      svg.querySelectorAll('g[class^="fc-"]').forEach(n => n.style.outline = '');
      g.style.outline = '2.5px solid var(--dmk-blue)';
      _selectedNode = g;
    };
  });
}

function addFlowNodeUI(btn) {
  const wrap = btn.closest('.flow-wrap');
  const svg = wrap.querySelector('svg.flow');
  if (!svg) return;
  // Store ref for confirmNodeEdit to use
  window._editingNodeSvg = svg;
  window._editingNodeWrap = wrap;
  openAddNodeModal();
}

function openAddNodeModal() {
  document.getElementById('editing-node-g').value = '__new__';
  document.getElementById('node-line1').value = '';
  document.getElementById('node-line2').value = '';
  document.getElementById('node-color').value = 'fc-blue';
  openModal('modal-add-node');
}

function editFlowNodeUI(btn) {
  if (!_selectedNode) { showToast('⚠️ Klik node yang ingin diedit terlebih dahulu'); return; }
  const texts = _selectedNode.querySelectorAll('text');
  document.getElementById('node-line1').value = texts[0] ? texts[0].textContent : '';
  document.getElementById('node-line2').value = texts[1] ? texts[1].textContent : '';
  document.getElementById('node-color').value = _selectedNode.className.baseVal || 'fc-blue';
  document.getElementById('editing-node-g').value = '__edit__';
  window._editingNodeSvg = _selectedNode.closest('svg');
  openModal('modal-add-node');
}

function deleteFlowNodeUI(btn) {
  if (!_selectedNode) { showToast('⚠️ Klik node yang ingin dihapus terlebih dahulu'); return; }
  if (confirm('Hapus node ini dari alur?')) {
    _selectedNode.remove();
    _selectedNode = null;
    showToast('🗑️ Node dihapus');
  }
}

function saveFlowEdits(btn) {
  const wrap = btn.closest('.flow-wrap');
  const sec = wrap.closest('.section');
  if (sec) {
    const secId = sec.id.replace('sec-','');
    const svg = wrap.querySelector('svg.flow');
    if (svg) _customFlows[secId] = svg.innerHTML;
  }
  saveAll();
  showToast('💾 Alur tersimpan');
  // Deactivate
  wrap.querySelector('.flow-toggle-edit').classList.remove('active');
  wrap.querySelector('.flow-edit-bar').classList.remove('visible');
  _editingFlowWrap = null;
}

function confirmNodeEdit() {
  const mode = document.getElementById('editing-node-g').value;
  const line1 = document.getElementById('node-line1').value.trim();
  const line2 = document.getElementById('node-line2').value.trim();
  const color = document.getElementById('node-color').value;
  const svg = window._editingNodeSvg;
  if (!svg || !line1) { closeModal('modal-add-node'); return; }

  if (mode === '__edit__' && _selectedNode) {
    _selectedNode.className.baseVal = color;
    const texts = _selectedNode.querySelectorAll('text');
    if (texts[0]) texts[0].textContent = line1;
    if (texts[1]) texts[1].textContent = line2;
  } else if (mode === '__new__') {
    // Find viewBox to position new node
    const vb = svg.getAttribute('viewBox').split(' ');
    const W = parseFloat(vb[2]);
    const H = parseFloat(vb[3]);
    const x = 20, y = H + 20;
    const w = 120, h = line2 ? 64 : 40;
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', color);
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', x); rect.setAttribute('y', y);
    rect.setAttribute('width', w); rect.setAttribute('height', h);
    rect.setAttribute('rx', '7'); rect.setAttribute('stroke-width', '0.5');
    g.appendChild(rect);
    const t1 = document.createElementNS(ns, 'text');
    t1.setAttribute('x', x + w/2); t1.setAttribute('y', y + (line2 ? h*0.45 : h*0.5));
    t1.setAttribute('text-anchor', 'middle'); t1.setAttribute('dominant-baseline', 'central');
    t1.setAttribute('font-size', '12'); t1.setAttribute('font-weight', '600');
    t1.textContent = line1;
    g.appendChild(t1);
    if (line2) {
      const t2 = document.createElementNS(ns, 'text');
      t2.setAttribute('x', x + w/2); t2.setAttribute('y', y + h*0.72);
      t2.setAttribute('text-anchor', 'middle'); t2.setAttribute('dominant-baseline', 'central');
      t2.setAttribute('font-size', '11');
      t2.textContent = line2;
      g.appendChild(t2);
    }
    // Expand viewBox
    svg.setAttribute('viewBox', `0 0 ${Math.max(W, x+w+20)} ${y+h+20}`);
    svg.appendChild(g);
    g.style.cursor = 'pointer';
    g.onclick = function() {
      svg.querySelectorAll('g[class^="fc-"]').forEach(n => n.style.outline = '');
      g.style.outline = '2.5px solid var(--dmk-blue)';
      _selectedNode = g;
    };
    enableFlowNodeSelect(svg.closest('.flow-wrap'));
  }
  closeModal('modal-add-node');
  showToast('✓ Node diperbarui');
}

// ═══════════════════════════════════════════════
// STEP EDIT / ADD / DELETE
// ═══════════════════════════════════════════════
function openStepEdit(sid) {
  const lbl = document.getElementById('lbl-' + sid);
  const dsc = document.getElementById('dsc-' + sid);
  const img = document.getElementById('img-' + sid);
  document.getElementById('modal-sid').value = sid;
  document.getElementById('modal-lbl').value = lbl ? lbl.textContent : '';
  document.getElementById('modal-dsc').value = dsc ? dsc.innerHTML : '';
  const prev = document.getElementById('modal-prev');
  if (img && img.src) { prev.src = img.src; prev.classList.remove('empty'); }
  else { prev.src = ''; prev.classList.add('empty'); }
  openModal('modal-step-edit');
}

function handleModalImg(input) {
  if (!input.files || !input.files[0]) return;
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('modal-prev').src = e.target.result;
    document.getElementById('modal-prev').classList.remove('empty');
    window._modalImgData = e.target.result;
  };
  reader.readAsDataURL(input.files[0]);
}

function saveModalStep() {
  const sid = document.getElementById('modal-sid').value;
  const lbl = document.getElementById('modal-lbl').value;
  const dsc = document.getElementById('modal-dsc').value;
  // Apply to page
  const lblEl = document.getElementById('lbl-' + sid);
  const dscEl = document.getElementById('dsc-' + sid);
  if (lblEl) lblEl.textContent = lbl;
  if (dscEl) dscEl.innerHTML = dsc;
  // Image
  if (window._modalImgData) {
    _pendingImgs[sid] = window._modalImgData;
    const imgEl = document.getElementById('img-' + sid);
    if (imgEl) imgEl.src = window._modalImgData;
    window._modalImgData = null;
  }
  // Update editor inputs if they exist
  const einLbl = document.getElementById('einput-lbl-' + sid);
  const einDsc = document.getElementById('einput-dsc-' + sid);
  if (einLbl) einLbl.value = lbl;
  if (einDsc) einDsc.value = dsc;
  saveAll();
  closeModal('modal-step-edit');
  showToast('✓ Langkah diperbarui');
}

function deleteStep(sid) {
  if (!confirm('Hapus langkah ini?')) return;
  const row = document.getElementById('sr-' + sid);
  if (row) row.remove();
  // Remove from editor
  const edRow = document.getElementById('ed-sr-' + sid);
  if (edRow) edRow.remove();
  // Clean up saved
  const saved = getSaved();
  delete saved[sid];
  saveToDB(saved);
  showToast('🗑️ Langkah dihapus');
}

function openAddStep(secId) {
  document.getElementById('add-step-secid').value = secId;
  document.getElementById('add-step-lbl').value = '';
  document.getElementById('add-step-dsc').value = '';
  openModal('modal-add-step');
}

function confirmAddStep() {
  const secId = document.getElementById('add-step-secid').value;
  const lbl = document.getElementById('add-step-lbl').value.trim();
  const dsc = document.getElementById('add-step-dsc').value.trim();
  if (!lbl) { closeModal('modal-add-step'); return; }
  
  const sid = secId + '_' + Date.now();
  const num = (document.querySelectorAll('#sec-' + secId + ' .step-row').length + 1);
  
  // Add to page view
  const stepsCard = document.querySelector('#sec-' + secId + ' .steps-card');
  if (stepsCard) {
    const newRow = document.createElement('div');
    newRow.className = 'step-row';
    newRow.id = 'sr-' + sid;
    newRow.innerHTML = `
      <div class="step-top">
        <span class="step-num sn-blue">${num}</span>
        <div class="step-body">
          <div class="step-label" id="lbl-${sid}">${lbl}</div>
          <div class="step-desc" id="dsc-${sid}">${dsc}</div>
        </div>
      </div>
      <div class="step-actions visible">
        <button class="step-action-btn" onclick="openStepEdit('${sid}')">✏️ Edit</button>
        <button class="step-action-btn danger" onclick="deleteStep('${sid}')">✕ Hapus</button>
      </div>`;
    const addRow = stepsCard.querySelector('.add-step-row');
    if (addRow) stepsCard.insertBefore(newRow, addRow);
    else stepsCard.appendChild(newRow);
  }
  
  // Save
  const saved = getSaved();
  saved[sid] = { label: lbl, desc: dsc, isCustom: true, secId };
  saveToDB(saved);
  closeModal('modal-add-step');
  showToast('✓ Langkah baru ditambahkan');
}

// ═══════════════════════════════════════════════
// ADD CATEGORY
// ═══════════════════════════════════════════════
// ═══════════════════════════════════════════════
// ADD MENU TO EXISTING CATEGORY
// ═══════════════════════════════════════════════
function openAddMenuModal(catKey, catName, color) {
  document.getElementById('add-menu-catkey').value = catKey;
  document.getElementById('add-menu-catname').value = catName;
  document.getElementById('add-menu-color').value = color;
  document.getElementById('add-menu-title').textContent = 'Tambah Menu ke ' + catName;
  document.getElementById('add-menu-name').value = '';
  document.getElementById('add-menu-desc').value = '';
  openModal('modal-add-menu');
}

function confirmAddMenu() {
  const catKey   = document.getElementById('add-menu-catkey').value;
  const catName  = document.getElementById('add-menu-catname').value;
  const color    = document.getElementById('add-menu-color').value;
  const menuName = document.getElementById('add-menu-name').value.trim();
  const menuDesc = document.getElementById('add-menu-desc').value.trim();
  if (!menuName) { closeModal('modal-add-menu'); return; }

  const menuId = catKey + '_menu_' + Date.now();
  const dotColor = { blue:'var(--blue-dot)', green:'var(--green-dot)', amber:'var(--amber-dot)', gray:'#5f5e5a' }[color] || '#5f5e5a';
  const tagClass = { blue:'tag-finance', green:'tag-scm', amber:'tag-prod', gray:'tag-master' }[color] || 'tag-master';
  const fcClass  = { blue:'fc-blue', green:'fc-green', amber:'fc-amber', gray:'fc-gray' }[color] || 'fc-blue';

  // Add nav button to correct sidebar section
  const navSec = document.getElementById('nav-sec-' + catKey) ||
                 document.querySelector('.sidebar [data-catkey="'+catKey+'"]');
  if (navSec) {
    const addBtn = navSec.querySelector('.nav-add-menu-btn');
    const newBtn = document.createElement('button');
    newBtn.className = 'nav-item';
    newBtn.id = 'nav-' + menuId;
    newBtn.onclick = () => go(menuId);
    newBtn.innerHTML = `<span class="nav-dot" style="background:${dotColor}"></span>${menuName}`;
    navSec.insertBefore(newBtn, addBtn);
  }

  // Create content section
  const main = document.querySelector('.main');
  const secDiv = document.createElement('div');
  secDiv.className = 'section';
  secDiv.id = 'sec-' + menuId;
  secDiv.innerHTML = `
    <div class="page-header">
      <div class="breadcrumb" style="display:flex;align-items:center;gap:5px;">
        <span style="color:var(--text3)">${catName} </span><span>›</span><span>${menuName}</span>
      </div>
      <h1>${menuName}</h1><p>${menuDesc || 'Panduan ' + menuName + ' di ' + catName + ' Microsoft Dynamics 365 Business Central.'}</p>
    </div>
    <div class="process-block">
      <div class="process-title">Alur Proses <span class="tag ${tagClass}">${catName} › ${menuName}</span></div>
      <div class="flow-wrap">
        <button class="flow-toggle-edit" onclick="toggleFlowEdit(this)" title="Edit alur">✏️ Edit Alur</button>
        <div class="flow-edit-bar"><span>✏️ Mode Edit Alur:</span>
          <button class="fe-btn" onclick="addFlowNodeUI(this)">＋ Node</button>
          <button class="fe-btn" onclick="editFlowNodeUI(this)">✏️ Edit</button>
          <button class="fe-btn danger" onclick="deleteFlowNodeUI(this)">✕ Hapus</button>
          <button class="fe-btn" onclick="saveFlowEdits(this)">💾 Simpan</button>
        </div>
        <svg class="flow" viewBox="0 0 460 90">
          <defs><marker id="ARR_${menuId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
          <g class="fc-gray"><rect x="8" y="24" width="64" height="40" rx="7" stroke-width="0.5"/><text x="40" y="44" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">Mulai</text></g>
          <line x1="72" y1="44" x2="100" y2="44" class="arr" marker-end="url(#ARR_${menuId})"/>
          <g class="${fcClass}"><rect x="100" y="14" width="160" height="60" rx="7" stroke-width="0.5"/><text x="180" y="39" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">${menuName}</text><text x="180" y="57" text-anchor="middle" dominant-baseline="central" font-size="11">${catName}</text></g>
          <line x1="260" y1="44" x2="290" y2="44" class="arr" marker-end="url(#ARR_${menuId})"/>
          <g class="fc-teal"><rect x="290" y="24" width="140" height="40" rx="7" stroke-width="0.5"/><text x="360" y="44" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">Selesai</text></g>
        </svg>
      </div>
    </div>
    <div class="process-block">
      <div class="process-title">Panduan Langkah &amp; Screenshot</div>
      <div class="steps-card">
        <div class="steps-header">Panduan DMK Group — ${catName} › ${menuName}</div>
        <div class="add-step-row visible">
          <button class="add-step-btn" onclick="openAddStep('${menuId}')">＋ Tambah Langkah Pertama</button>
        </div>
      </div>
    </div>`;
  main.appendChild(secDiv);

  // Save
  const saved = getSaved();
  saved['__menu_' + menuId] = { catKey, catName, color, menuName, menuDesc, menuId };
  saveToDB(saved);
  closeModal('modal-add-menu');
  go(menuId);
  showToast('✓ Menu "' + menuName + '" berhasil ditambahkan ke ' + catName + '!');
}

function restoreCustomMenus(saved) {
  for (const key in saved) {
    if (!key.startsWith('__menu_')) continue;
    const { catKey, catName, color, menuName, menuDesc, menuId } = saved[key];
    if (document.getElementById('sec-' + menuId)) continue; // already exists

    const dotColor = { blue:'var(--blue-dot)', green:'var(--green-dot)', amber:'var(--amber-dot)', gray:'#5f5e5a' }[color] || '#5f5e5a';
    const tagClass = { blue:'tag-finance', green:'tag-scm', amber:'tag-prod', gray:'tag-master' }[color] || 'tag-master';
    const fcClass  = { blue:'fc-blue', green:'fc-green', amber:'fc-amber', gray:'fc-gray' }[color] || 'fc-blue';

    // Restore nav button
    const navSec = document.getElementById('nav-sec-' + catKey);
    if (navSec) {
      const addBtn = navSec.querySelector('.nav-add-menu-btn');
      if (!document.getElementById('nav-' + menuId)) {
        const newBtn = document.createElement('button');
        newBtn.className = 'nav-item';
        newBtn.id = 'nav-' + menuId;
        newBtn.onclick = () => go(menuId);
        newBtn.innerHTML = `<span class="nav-dot" style="background:${dotColor}"></span>${menuName}`;
        navSec.insertBefore(newBtn, addBtn);
      }
    }

    // Restore section
    const main = document.querySelector('.main');
    const secDiv = document.createElement('div');
    secDiv.className = 'section';
    secDiv.id = 'sec-' + menuId;
    secDiv.innerHTML = `
      <div class="page-header">
        <div class="breadcrumb" style="display:flex;align-items:center;gap:5px;">
          <span style="color:var(--text3)">${catName} </span><span>›</span><span>${menuName}</span>
        </div>
        <h1>${menuName}</h1><p>${menuDesc || ''}</p>
      </div>
      <div class="process-block">
        <div class="process-title">Alur Proses <span class="tag ${tagClass}">${catName} › ${menuName}</span></div>
        <div class="flow-wrap">
          <button class="flow-toggle-edit" onclick="toggleFlowEdit(this)" title="Edit alur">✏️ Edit Alur</button>
          <div class="flow-edit-bar"><span>✏️ Mode Edit Alur:</span>
            <button class="fe-btn" onclick="addFlowNodeUI(this)">＋ Node</button>
            <button class="fe-btn" onclick="editFlowNodeUI(this)">✏️ Edit</button>
            <button class="fe-btn danger" onclick="deleteFlowNodeUI(this)">✕ Hapus</button>
            <button class="fe-btn" onclick="saveFlowEdits(this)">💾 Simpan</button>
          </div>
          <svg class="flow" viewBox="0 0 460 90">
            <defs><marker id="ARR_${menuId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
            <g class="fc-gray"><rect x="8" y="24" width="64" height="40" rx="7" stroke-width="0.5"/><text x="40" y="44" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">Mulai</text></g>
            <line x1="72" y1="44" x2="100" y2="44" class="arr" marker-end="url(#ARR_${menuId})"/>
            <g class="${fcClass}"><rect x="100" y="14" width="160" height="60" rx="7" stroke-width="0.5"/><text x="180" y="39" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">${menuName}</text><text x="180" y="57" text-anchor="middle" dominant-baseline="central" font-size="11">${catName}</text></g>
            <line x1="260" y1="44" x2="290" y2="44" class="arr" marker-end="url(#ARR_${menuId})"/>
            <g class="fc-teal"><rect x="290" y="24" width="140" height="40" rx="7" stroke-width="0.5"/><text x="360" y="44" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">Selesai</text></g>
          </svg>
        </div>
      </div>
      <div class="process-block">
        <div class="process-title">Panduan Langkah</div>
        <div class="steps-card">
          <div class="steps-header">Panduan DMK Group — ${catName} › ${menuName}</div>
          <div class="add-step-row visible">
            <button class="add-step-btn" onclick="openAddStep('${menuId}')">＋ Tambah Langkah</button>
          </div>
        </div>
      </div>`;
    main.appendChild(secDiv);

    // Restore steps
    for (const sk in saved) {
      const d = saved[sk];
      if (d && d.isCustom && d.secId === menuId) {
        const stepsCard = secDiv.querySelector('.steps-card');
        const newRow = document.createElement('div');
        newRow.className = 'step-row'; newRow.id = 'sr-' + sk;
        newRow.innerHTML = `<div class="step-top"><span class="step-num sn-blue">+</span>
          <div class="step-body">
            <div class="step-label" id="lbl-${sk}">${d.label||''}</div>
            <div class="step-desc" id="dsc-${sk}">${d.desc||''}</div>
          </div></div>
          <div class="step-actions"><button class="step-action-btn" onclick="openStepEdit('${sk}')">✏️ Edit</button>
          <button class="step-action-btn danger" onclick="deleteStep('${sk}')">✕ Hapus</button></div>`;
        const addRow = stepsCard.querySelector('.add-step-row');
        stepsCard.insertBefore(newRow, addRow);
      }
    }
  }
}

function updateSupabaseStatus(connected) {
  const dot  = document.getElementById('supabase-dot');
  const text = document.getElementById('supabase-status-text');
  if (!dot || !text) return;
  if (connected) {
    dot.className = 'supabase-dot connected';
    text.textContent = 'Tersimpan di Supabase';
  } else {
    dot.className = 'supabase-dot local';
    text.textContent = 'Mode Lokal (localStorage)';
  }
}

function openAddCatModal() {
  document.getElementById('new-cat-name').value = '';
  document.getElementById('new-cat-guide').value = '';
  document.getElementById('new-cat-desc').value = '';
  openModal('modal-add-cat');
}

function confirmAddCategory() {
  const name = document.getElementById('new-cat-name').value.trim();
  const color = document.getElementById('new-cat-color').value;
  const guide = document.getElementById('new-cat-guide').value.trim();
  const desc = document.getElementById('new-cat-desc').value.trim();
  if (!name) { closeModal('modal-add-cat'); return; }
  
  const catId = 'cat_' + Date.now();
  const guideId = catId + '_g1';
  const tagClass = { blue:'tag-finance', green:'tag-scm', amber:'tag-prod', gray:'tag-master' }[color] || 'tag-master';
  const dotColor = { blue:'var(--blue-dot)', green:'var(--green-dot)', amber:'var(--amber-dot)', gray:'#5f5e5a' }[color] || '#5f5e5a';
  
  // Add to sidebar
  const nav = document.querySelector('.sidebar');
  const editBtn = nav.querySelector('.nav-edit-btn');
  const section = document.createElement('div');
  section.className = 'nav-section';
  section.innerHTML = `
    <div class="nav-label">${name}</div>
    <button class="nav-item" onclick="go('${guideId}')" id="nav-${guideId}">
      <span class="nav-dot" style="background:${dotColor}"></span>${guide || name}
    </button>`;
  nav.insertBefore(section, editBtn);
  
  // Create section in main
  const main = document.querySelector('.main');
  const secDiv = document.createElement('div');
  secDiv.className = 'section';
  secDiv.id = 'sec-' + guideId;
  secDiv.innerHTML = `
    <div class="page-header">
      <div class="breadcrumb" style="display:flex;align-items:center;gap:4px;">
        <span style="color:var(--text3)">${name}</span>
      </div>
      <h1>${guide || name}</h1>
      <p>${desc || 'Panduan baru - tambahkan langkah-langkah di bawah.'}</p>
    </div>
    <div class="process-block">
      <div class="process-title">Alur Proses <span class="tag ${tagClass}">${name} › ${guide}</span></div>
      <div class="flow-wrap" style="padding:20px;text-align:center;color:var(--text3);font-size:13px;">
        <button class="flow-toggle-edit" onclick="toggleFlowEdit(this)" title="Edit alur">✏️ Edit Alur</button>
        <div class="flow-edit-bar"><span>✏️ Mode Edit Alur:</span>
          <button class="fe-btn" onclick="addFlowNodeUI(this)">＋ Node</button>
          <button class="fe-btn" onclick="editFlowNodeUI(this)">✏️ Edit</button>
          <button class="fe-btn danger" onclick="deleteFlowNodeUI(this)">✕ Hapus</button>
          <button class="fe-btn" onclick="saveFlowEdits(this)">💾 Simpan</button>
        </div>
        <svg class="flow" viewBox="0 0 400 80">
          <defs><marker id="ARR_${guideId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
          <g class="fc-gray"><rect x="10" y="20" width="60" height="40" rx="7" stroke-width="0.5"/><text x="40" y="40" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">Mulai</text></g>
          <line x1="70" y1="40" x2="120" y2="40" class="arr" marker-end="url(#ARR_${guideId})"/>
          <g class="fc-${color === 'gray' ? 'gray' : color === 'amber' ? 'amber' : color === 'green' ? 'green' : 'blue'}"><rect x="120" y="15" width="140" height="50" rx="7" stroke-width="0.5"/><text x="190" y="40" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">${guide || name}</text></g>
          <line x1="260" y1="40" x2="310" y2="40" class="arr" marker-end="url(#ARR_${guideId})"/>
          <g class="fc-teal"><rect x="310" y="20" width="70" height="40" rx="7" stroke-width="0.5"/><text x="345" y="40" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600">Selesai</text></g>
        </svg>
      </div>
    </div>
    <div class="process-block">
      <div class="process-title">Panduan Langkah</div>
      <div class="steps-card">
        <div class="steps-header">Panduan DMK Group — ${name}</div>
        <div class="add-step-row visible">
          <button class="add-step-btn" onclick="openAddStep('${guideId}')">＋ Tambah Langkah Pertama</button>
        </div>
      </div>
    </div>`;
  main.appendChild(secDiv);
  
  // Save to localStorage
  const saved = getSaved();
  saved['__cat_' + catId] = { name, color, guide, desc, guideId };
  saveToDB(saved);
  
  closeModal('modal-add-cat');
  go(guideId);
  showToast('✓ Kategori "' + name + '" berhasil dibuat!');
}

// ═══════════════════════════════════════════════
// EDITOR PAGE (dedicated)
// ═══════════════════════════════════════════════
function syncEditorModule() {
  const sel = document.getElementById('editor-module-sel');
  if (!sel) return;
  switchEditorModule(sel.value);
}

function switchEditorModule(secId) {
  document.querySelectorAll('.editor-module').forEach(m => m.style.display = 'none');
  const m = document.getElementById('em-' + secId);
  if (m) {
    m.style.display = 'block';
    // Refresh image previews
    const steps = STEP_MAP[secId] || [];
    steps.forEach(sid => {
      const pageImg = document.getElementById('img-' + sid);
      const prevEl  = document.getElementById('eprev-' + sid);
      if (pageImg && prevEl && !prevEl.getAttribute('data-loaded') && pageImg.src && pageImg.src !== window.location.href) {
        prevEl.src = pageImg.src;
        prevEl.setAttribute('data-loaded','1');
        prevEl.classList.remove('empty');
      }
    });
  }
}

function handleImgUpload(input, sid) {
  if (!input.files || !input.files[0]) return;
  const reader = new FileReader();
  reader.onload = e => {
    const dataUrl = e.target.result;
    const prevEl = document.getElementById('eprev-' + sid);
    if (prevEl) { prevEl.src = dataUrl; prevEl.classList.remove('empty'); }
    _pendingImgs[sid] = dataUrl;
  };
  reader.readAsDataURL(input.files[0]);
}

function resetImg(sid) {
  const pageImg = document.getElementById('img-' + sid);
  const prevEl  = document.getElementById('eprev-' + sid);
  if (pageImg && prevEl) prevEl.src = pageImg.getAttribute('data-orig-src') || pageImg.src;
  delete _pendingImgs[sid];
  const saved = getSaved();
  if (saved[sid]) { delete saved[sid].img; saveToDB(saved); }
  applyToPage(sid, null, null, null);
}

function saveEdits() {
  const saved = getSaved();
  for (const [sec, steps] of Object.entries(STEP_MAP)) {
    for (const sid of steps) {
      const lbl = document.getElementById('einput-lbl-' + sid);
      const dsc = document.getElementById('einput-dsc-' + sid);
      if (!saved[sid]) saved[sid] = {};
      if (lbl) saved[sid].label = lbl.value;
      if (dsc) saved[sid].desc  = dsc.value;
      if (_pendingImgs[sid]) saved[sid].img = _pendingImgs[sid];
    }
  }
  saveToDB(saved);
  applyAllSaved(saved);
  showNotice();
  showToast('💾 Semua perubahan tersimpan!');
}


// ═══════════════════════════════════════════════
// STEP MAP — maps section ID to step IDs (for editor preview sync)
// ═══════════════════════════════════════════════
const STEP_MAP = {
  'curr-daily':   ['cd1','cd2','cd3','cd4'],
  'curr-adj':     ['ca1','ca2','ca3','ca4','ca5'],
  'depreciation': ['dep1','dep2','dep3','dep4','dep5','dep6'],
  'fin-report':   ['fr1','fr2','fr3','fr4'],
  'pnl':          ['pnl1','pnl2','pnl3'],
  'vendor':       ['v1','v2','v3','v4','v5','v6','v7'],
  'po':           ['po1','po2','po3','po4','po5','po6'],
  'pr':           ['pr1','pr2','pr3','pr4'],
  'pi':           ['pi1','pi2','pi3','pi4','pi5'],
  'customer':     ['c1','c2','c3','c4','c5','c6','c7'],
  'so':           ['so1','so2','so3','so4','so5','so6'],
  'wh':           ['wh1','wh2','wh3','wh4','wh5','wh6','wh7','wh8'],
  'si':           ['si1','si2','si3','si4','si5'],
  'transfer':     ['tr1','tr2','tr3','tr4','tr5'],
  'production':   ['pr1','prod2','prod3','prod4','prod5'],
  'item':         ['it1','it2','it3','it4','it5'],
  'pay-journal':  ['pj1','pj2','pj3','pj4','pj5'],
};

// ═══════════════════════════════════════════════
// INIT EDITOR
// ═══════════════════════════════════════════════
function initEditor() {
  // Show first editor module
  const sel = document.getElementById('editor-module-sel');
  if (sel) switchEditorModule(sel.value || 'curr-daily');
}

function saveAll() {
  const saved = getSaved();
  // Sync editor inputs
  for (const [sec, steps] of Object.entries(STEP_MAP)) {
    for (const sid of steps) {
      const lbl = document.getElementById('lbl-' + sid);
      const dsc = document.getElementById('dsc-' + sid);
      if (!saved[sid]) saved[sid] = {};
      if (lbl) saved[sid].label = lbl.textContent;
      if (dsc) saved[sid].desc  = dsc.innerHTML;
      if (_pendingImgs[sid]) saved[sid].img = _pendingImgs[sid];
    }
  }
  saveToDB(saved);
}

function applyAllSaved(saved) {
  for (const sid in saved) {
    if (sid.startsWith('__')) continue;
    const d = saved[sid];
    if (d.isCustom) continue; // custom steps handled separately
    applyToPage(sid, d.label||null, d.desc||null, d.img||null);
  }
}

function applyToPage(sid, label, desc, imgSrc) {
  if (label !== null) { const el = document.getElementById('lbl-'+sid); if(el) el.innerHTML = label; }
  if (desc  !== null) { const el = document.getElementById('dsc-'+sid); if(el) el.innerHTML = desc; }
  if (imgSrc!== null) { const el = document.getElementById('img-'+sid); if(el) el.src = imgSrc; }
}

// ═══════════════════════════════════════════════
// SUPABASE CONFIG — ganti dengan kredensial Anda
// ═══════════════════════════════════════════════
const SUPABASE_URL = window._SUPABASE_URL || '';
const SUPABASE_ANON_KEY = window._SUPABASE_ANON_KEY || '';
const APP_ID = 'd365-dmk-v3';
let _dbCache = null;
let _dbSaveTimer = null;

async function getSavedAsync() {
  if (_dbCache !== null) return JSON.parse(JSON.stringify(_dbCache));
  // Try Supabase first
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/app_data?app_id=eq.${APP_ID}&select=data`,
        { headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (res.ok) {
        const rows = await res.json();
        _dbCache = rows[0]?.data || {};
        return JSON.parse(JSON.stringify(_dbCache));
      }
    } catch(e) { console.warn('Supabase fetch failed, using localStorage', e); }
  }
  // Fallback to localStorage
  try { _dbCache = JSON.parse(localStorage.getItem('d365_edits') || '{}'); } catch { _dbCache = {}; }
  return JSON.parse(JSON.stringify(_dbCache));
}

function getSaved() {
  if (_dbCache !== null) return JSON.parse(JSON.stringify(_dbCache));
  try { _dbCache = JSON.parse(localStorage.getItem('d365_edits') || '{}'); } catch { _dbCache = {}; }
  return JSON.parse(JSON.stringify(_dbCache));
}

function saveToDB(data) {
  _dbCache = JSON.parse(JSON.stringify(data));
  // Always save to localStorage as backup
  try { localStorage.setItem('d365_edits', JSON.stringify(data)); } catch(e) {}
  // Debounced Supabase save
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    clearTimeout(_dbSaveTimer);
    _dbSaveTimer = setTimeout(async () => {
      try {
        await fetch(
          `${SUPABASE_URL}/rest/v1/app_data?on_conflict=app_id`,
          {
            method: 'POST',
            headers: {
              'apikey': SUPABASE_ANON_KEY,
              'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify({ app_id: APP_ID, data })
          }
        );
      } catch(e) { console.warn('Supabase save failed', e); }
    }, 800);
  }
}

function resetAll() {
  if (!confirm('Reset semua perubahan ke konten asli?\n\nSemua data di Supabase dan localStorage akan dihapus.')) return;
  _dbCache = {};
  localStorage.removeItem('d365_edits');
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    fetch(`${SUPABASE_URL}/rest/v1/app_data?app_id=eq.${APP_ID}`, {
      method: 'PATCH',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ data: {} })
    }).then(() => location.reload()).catch(() => location.reload());
  } else {
    location.reload();
  }
}

function showNotice() {
  const n = document.getElementById('editor-notice');
  if (!n) return;
  n.classList.add('show');
  setTimeout(() => n.classList.remove('show'), 3000);
}

// ═══════════════════════════════════════════════
// RESTORE CUSTOM CATEGORIES ON LOAD
// ═══════════════════════════════════════════════
function restoreCustomCategories() {
  const saved = getSaved();
  for (const key in saved) {
    if (!key.startsWith('__cat_')) continue;
    const { name, color, guide, desc, guideId } = saved[key];
    if (!document.getElementById('sec-' + guideId)) {
      // Re-create - simplified restore
      const dotColor = { blue:'var(--blue-dot)', green:'var(--green-dot)', amber:'var(--amber-dot)', gray:'#5f5e5a' }[color] || '#5f5e5a';
      const nav = document.querySelector('.sidebar');
      const editBtn = nav.querySelector('.nav-edit-btn');
      const section = document.createElement('div');
      section.className = 'nav-section';
      section.innerHTML = `<div class="nav-label">${name}</div>
        <button class="nav-item" onclick="go('${guideId}')" id="nav-${guideId}">
          <span class="nav-dot" style="background:${dotColor}"></span>${guide || name}
        </button>`;
      nav.insertBefore(section, editBtn);
      // Minimal section
      const main = document.querySelector('.main');
      const secDiv = document.createElement('div');
      secDiv.className = 'section'; secDiv.id = 'sec-' + guideId;
      secDiv.innerHTML = `<div class="page-header"><h1>${guide || name}</h1><p>${desc||''}</p></div>
        <div class="process-block"><div class="process-title">${name}</div>
        <div class="steps-card"><div class="steps-header">${name}</div>
        <div class="add-step-row visible"><button class="add-step-btn" onclick="openAddStep('${guideId}')">＋ Tambah Langkah</button></div>
        </div></div>`;
      main.appendChild(secDiv);
      // Restore custom steps
      for (const sk in saved) {
        const d = saved[sk];
        if (d && d.isCustom && d.secId === guideId) {
          const stepsCard = secDiv.querySelector('.steps-card');
          const newRow = document.createElement('div');
          newRow.className = 'step-row'; newRow.id = 'sr-' + sk;
          newRow.innerHTML = `<div class="step-top"><span class="step-num sn-blue">+</span>
            <div class="step-body">
              <div class="step-label" id="lbl-${sk}">${d.label||''}</div>
              <div class="step-desc" id="dsc-${sk}">${d.desc||''}</div>
            </div></div>
            <div class="step-actions"><button class="step-action-btn" onclick="openStepEdit('${sk}')">✏️ Edit</button>
            <button class="step-action-btn danger" onclick="deleteStep('${sk}')">✕ Hapus</button></div>`;
          const addRow = stepsCard.querySelector('.add-step-row');
          stepsCard.insertBefore(newRow, addRow);
        }
      }
    }
  }
}

// ═══════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', async () => {
  // Store original img srcs
  document.querySelectorAll('[id^="img-"]').forEach(img => {
    img.setAttribute('data-orig-src', img.src);
  });

  // Build step-actions for every existing step-row
  document.querySelectorAll('.step-row').forEach(row => {
    const sid = row.id.replace('sr-','');
    if (!sid || sid === row.id) return;
    if (!row.querySelector('.step-actions')) {
      const actions = document.createElement('div');
      actions.className = 'step-actions';
      actions.innerHTML = `<button class="step-action-btn" onclick="openStepEdit('${sid}')">✏️ Edit</button>
        <button class="step-action-btn danger" onclick="deleteStep('${sid}')">✕ Hapus</button>`;
      row.appendChild(actions);
    }
  });

  // Build add-step buttons for each steps-card
  document.querySelectorAll('.steps-card').forEach(card => {
    const sec = card.closest('.section');
    if (!sec) return;
    const secId = sec.id.replace('sec-','');
    if (!card.querySelector('.add-step-row')) {
      const addRow = document.createElement('div');
      addRow.className = 'add-step-row';
      addRow.innerHTML = `<button class="add-step-btn" onclick="openAddStep('${secId}')">＋ Tambah Langkah</button>`;
      card.appendChild(addRow);
    }
  });

  // Update status: loading
  updateSupabaseStatus(false);

  // Load data (async - Supabase or localStorage fallback)
  let saved = {};
  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/app_data?app_id=eq.${APP_ID}&select=data`,
        { headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (res.ok) {
        const rows = await res.json();
        saved = rows[0]?.data || {};
        _dbCache = saved;
        updateSupabaseStatus(true);
        // Sync to localStorage as backup
        try { localStorage.setItem('d365_edits', JSON.stringify(saved)); } catch(e) {}
      } else {
        throw new Error('HTTP ' + res.status);
      }
    } catch(e) {
      console.warn('Supabase load failed, using localStorage:', e);
      saved = getSaved();
      updateSupabaseStatus(false);
    }
  } else {
    saved = getSaved();
    updateSupabaseStatus(false);
  }

  // Apply saved edits
  applyAllSaved(saved);

  // Restore custom menus (per category)
  restoreCustomMenus(saved);

  // Restore custom categories (full new categories)
  restoreCustomCategories();
  initEditor();

  // Activate first section on load
  go('curr-daily');
});