// FILE LOCATION: public/custom-elements/salespeople-dashboard.js
// TAG NAME:      salespeople-dashboard
// ELEMENT ID:    #spDashboard

// ── External helpers ──────────────────────────────────────────────────────────

function spEsc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function spFmtDate(str) {
    if (!str) return '—';
    return new Date(str).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
}

function spUpdateStats(self) {
    const now = new Date();
    const t = self.querySelector('#stat-total');
    const i = self.querySelector('#stat-introducers');
    const l = self.querySelector('#stat-links');
    const m = self.querySelector('#stat-month');
    if (!t) return;
    t.textContent = self._people.length;
    i.textContent = self._introducers.length;
    l.textContent = self._links.length;
    m.textContent = self._people.filter(p => {
        const d = new Date(p._createdDate);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
}

function spApplySearch(self, q) {
    q = (q || '').toLowerCase().trim();
    const base = q
        ? self._people.filter(p =>
            (p.name || '').toLowerCase().includes(q) ||
            (p.email || '').toLowerCase().includes(q))
        : [...self._people];
    // Always sort newest first
    self._filtered = base.sort((a, b) => new Date(b._createdDate) - new Date(a._createdDate));
    self._page = 1;
    spRenderTable(self);
}

// ── Pagination helpers ────────────────────────────────────────────────────────

function spGetPageNumbers(current, total) {
    if (total <= 7) return Array.from({length: total}, (_, i) => i + 1);
    if (current <= 4) return [1,2,3,4,5,'…',total];
    if (current >= total - 3) return [1,'…',total-4,total-3,total-2,total-1,total];
    return [1,'…',current-1,current,current+1,'…',total];
}

function spRenderPagination(self) {
    const container = self.querySelector('#sp-pagination');
    if (!container) return;
    const total      = self._filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / self._perPage));
    const start      = (self._page - 1) * self._perPage + 1;
    const end        = Math.min(self._page * self._perPage, total);

    if (totalPages <= 1) { container.innerHTML = ''; return; }

    const pages = spGetPageNumbers(self._page, totalPages);
    let html = `<div class="pag-info">${start}–${end} of ${total}</div><div class="pag-controls">`;
    html += `<button class="page-btn" id="pag-prev" ${self._page === 1 ? 'disabled' : ''}>
  <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
</button>`;
    pages.forEach(p => {
        html += p === '…'
            ? `<span class="page-ellipsis">…</span>`
            : `<button class="page-btn ${p === self._page ? 'active' : ''}" data-page="${p}">${p}</button>`;
    });
    html += `<button class="page-btn" id="pag-next" ${self._page === totalPages ? 'disabled' : ''}>
  <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
</button></div>`;
    container.innerHTML = html;

    container.querySelector('#pag-prev')?.addEventListener('click', () => { self._page--; spRenderTable(self); });
    container.querySelector('#pag-next')?.addEventListener('click', () => { self._page++; spRenderTable(self); });
    container.querySelectorAll('[data-page]').forEach(btn => {
        btn.addEventListener('click', () => { self._page = parseInt(btn.dataset.page); spRenderTable(self); });
    });
}

// ── Table render ──────────────────────────────────────────────────────────────

function spRenderTable(self) {
    const tbody = self.querySelector('#sp-body');
    if (!tbody) return;

    if (!self._filtered.length) {
        tbody.innerHTML = `<tr><td colspan="5"><div class="empty">No salespeople found</div></td></tr>`;
        self.querySelector('#sp-pagination').innerHTML = '';
        spUpdateStats(self);
        return;
    }

    const totalPages = Math.max(1, Math.ceil(self._filtered.length / self._perPage));
    if (self._page > totalPages) self._page = totalPages;
    const start = (self._page - 1) * self._perPage;
    const page  = self._filtered.slice(start, start + self._perPage);

    const linksBySP = {};
    self._links.forEach(l => {
        if (!linksBySP[l.salespersonId]) linksBySP[l.salespersonId] = [];
        linksBySP[l.salespersonId].push(l);
    });

    let html = '';
    page.forEach(p => {
        const spLinks      = linksBySP[p._id] || [];
        const introCount   = spLinks.filter(l => l.hasIntroducer).length;
        const introDisplay = introCount > 0
            ? `<span class="count-badge">${introCount}</span>`
            : `<span class="none-text">None</span>`;

        html += `<tr>
  <td><span class="name-text">${spEsc(p.name)}</span></td>
  <td><span class="muted">${spEsc(p.email)}</span></td>
  <td>${introDisplay}</td>
  <td><span class="date-text">${spFmtDate(p._createdDate)}</span></td>
  <td><button class="details-btn" data-spid="${spEsc(p._id)}">Details</button></td>
</tr>`;
    });

    tbody.innerHTML = html;

    self.querySelectorAll('.details-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const sp = self._people.find(p => p._id === btn.dataset.spid);
            if (sp) spOpenDrawer(self, sp);
        });
    });

    spRenderPagination(self);
    spUpdateStats(self);
}

// ── Drawer ────────────────────────────────────────────────────────────────────

function spOpenDrawer(self, sp) {
    self._pendingSPId   = sp._id;
    self._pendingSPName = sp.name;

    const spLinks     = self._links.filter(l => l.salespersonId === sp._id);
    const noIntroLink = spLinks.find(l => !l.hasIntroducer);
    const introLinks  = spLinks.filter(l => l.hasIntroducer);

    self.querySelector('#drawer-inner').innerHTML = spBuildDrawerHTML(self, sp, noIntroLink, introLinks);
    self.querySelector('#sp-drawer').classList.add('open');
    self.querySelector('#drawer-overlay').classList.add('open');

    spBindDrawerEvents(self, sp, noIntroLink, introLinks);
}

function spRefreshDrawer(self, sp) {
    const spLinks     = self._links.filter(l => l.salespersonId === sp._id);
    const noIntroLink = spLinks.find(l => !l.hasIntroducer);
    const introLinks  = spLinks.filter(l => l.hasIntroducer);
    const inner       = self.querySelector('#drawer-inner');
    if (!inner) return;
    inner.innerHTML = spBuildDrawerHTML(self, sp, noIntroLink, introLinks);
    spBindDrawerEvents(self, sp, noIntroLink, introLinks);
}

function spBuildDrawerHTML(self, sp, noIntroLink, introLinks) {
    const spLinkSection = noIntroLink
        ? `<div class="d-link-row">
    <span class="d-link-text">${spEsc(noIntroLink.generatedLink)}</span>
    <button class="btn-sm-copy" data-href="${spEsc(noIntroLink.generatedLink)}">Copy</button>
  </div>`
        : `<p class="d-hint">No link yet. Generate a direct link for this salesperson.</p>
  <button class="btn btn-accent btn-sm" id="gen-sp-link-btn">Generate SP link</button>`;

    const introLinksList = introLinks.length > 0
        ? introLinks.map(l => {
            // Always use live Introducers record for name and email — not the snapshot in AffiliateLinks
            const introRecord = self._introducers.find(i => i._id === l.introducerId);
            const introName   = introRecord?.name  || l.introducerName || '—';
            const introEmail  = introRecord?.email || '';
            return `<div class="d-intro-row">
    <div class="d-intro-name">${spEsc(introName)}</div>
    <div class="d-intro-email">${introEmail ? spEsc(introEmail) : '<span class="no-email">no email</span>'}</div>
    <div class="d-link-row" style="margin-top:6px">
      <span class="d-link-text">${spEsc(l.generatedLink)}</span>
      <button class="btn-sm-copy" data-href="${spEsc(l.generatedLink)}">Copy</button>
    </div>
  </div>`;
        }).join('')
        : `<p class="d-hint">No introducer links yet.</p>`;

    return `
<div class="drawer-header">
  <div>
    <div class="drawer-name">${spEsc(sp.name)}<span>.</span></div>
    <div class="drawer-email">${spEsc(sp.email)}</div>
  </div>
  <button class="drawer-close" id="drawer-close">
    <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>
  </button>
</div>

<div class="d-section">
  <div class="d-section-title">SP Link</div>
  ${spLinkSection}
  <div class="d-msg" id="sp-link-msg"></div>
</div>

<div class="d-divider"></div>

<div class="d-section">
  <div class="d-section-title">Introducer Links</div>
  <div id="intro-links-list">${introLinksList}</div>
  <div class="d-msg" id="intro-link-msg"></div>
  <div id="add-intro-link-section" style="margin-top:1rem">
    <button class="btn btn-ghost btn-sm" id="add-intro-link-btn">
      <svg width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
      Add introducer link
    </button>
    <div id="intro-link-form" style="display:none;margin-top:1rem">
      <div class="field">
        <label>Select introducer</label>
        <select id="d-intro-select"><option value="">— choose —</option></select>
      </div>
      <button class="add-new-link" id="d-add-new-intro-btn">
        <svg width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
        Add new introducer
      </button>
      <div id="new-intro-form" style="display:none;margin-top:1rem;padding-top:1rem;border-top:1px solid rgba(255,255,255,.08)">
        <div class="field"><label>Introducer name <span class="field-opt">required</span></label><input type="text" id="d-intro-name" placeholder="e.g. ABC Estate Agents"></div>
        <div class="field"><label>Introducer email <span class="field-opt">optional</span></label><input type="email" id="d-intro-email" placeholder="e.g. contact@abcestates.com"></div>
        <div class="d-msg" id="new-intro-msg"></div>
        <button class="btn btn-ghost btn-sm" id="d-save-intro-btn" style="margin-top:.25rem">Save introducer</button>
      </div>
      <div class="d-msg" id="intro-form-msg"></div>
      <div style="display:flex;gap:8px;margin-top:1rem">
        <button class="btn btn-ghost btn-sm" id="d-cancel-intro-btn">Cancel</button>
        <button class="btn btn-accent btn-sm" id="d-gen-intro-link-btn">Generate link</button>
      </div>
    </div>
  </div>
</div>`;
}

function spBindDrawerEvents(self, sp, noIntroLink, introLinks) {
    self.querySelector('#drawer-close').addEventListener('click', () => spCloseDrawer(self));
    self.querySelector('#drawer-overlay').addEventListener('click', () => spCloseDrawer(self));

    self.querySelectorAll('.btn-sm-copy').forEach(btn => {
        btn.addEventListener('click', () => {
            navigator.clipboard.writeText(btn.dataset.href).then(() => {
                btn.textContent = '✓ Copied!';
                setTimeout(() => btn.textContent = 'Copy', 2200);
            });
        });
    });

    const genSPBtn = self.querySelector('#gen-sp-link-btn');
    if (genSPBtn) {
        genSPBtn.addEventListener('click', () => {
            genSPBtn.disabled    = true;
            genSPBtn.textContent = 'Generating…';
            self._generatingFor  = 'sp';
            self.dispatchEvent(new CustomEvent('generate-link', {
                detail: { salespersonId: sp._id, salespersonName: sp.name, introducerId: '', introducerName: '' }
            }));
        });
    }

    const addIntroBtn = self.querySelector('#add-intro-link-btn');
    if (addIntroBtn) {
        addIntroBtn.addEventListener('click', () => {
            addIntroBtn.style.display = 'none';
            self.querySelector('#intro-link-form').style.display = 'block';
            spPopulateDrawerIntroducerDropdown(self, introLinks);
        });
    }

    const cancelBtn = self.querySelector('#d-cancel-intro-btn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            self.querySelector('#intro-link-form').style.display   = 'none';
            self.querySelector('#add-intro-link-btn').style.display = 'block';
            self.querySelector('#new-intro-form').style.display    = 'none';
            self._selectedIntroducer = null;
        });
    }

    const addNewIntroBtn = self.querySelector('#d-add-new-intro-btn');
    if (addNewIntroBtn) {
        addNewIntroBtn.addEventListener('click', () => {
            self.querySelector('#new-intro-form').style.display = 'block';
            setTimeout(() => { const el = self.querySelector('#d-intro-name'); if (el) el.focus(); }, 80);
        });
    }

    const saveIntroBtn = self.querySelector('#d-save-intro-btn');
    if (saveIntroBtn) saveIntroBtn.addEventListener('click', () => spDrawerSaveNewIntroducer(self, sp));

    const sel = self.querySelector('#d-intro-select');
    if (sel) {
        sel.addEventListener('change', () => {
            self._selectedIntroducer = self._introducers.find(i => i._id === sel.value) || null;
        });
    }

    const genIntroBtn = self.querySelector('#d-gen-intro-link-btn');
    if (genIntroBtn) genIntroBtn.addEventListener('click', () => spDrawerGenerateIntroLink(self, sp, introLinks));
}

function spPopulateDrawerIntroducerDropdown(self, existingIntroLinks) {
    const sel = self.querySelector('#d-intro-select');
    if (!sel) return;
    const usedIds  = existingIntroLinks.map(l => l.introducerId);
    const available = self._introducers.filter(i => !usedIds.includes(i._id));
    if (available.length === 0) {
        sel.innerHTML = '<option value="">All introducers already have links — add a new one below</option>';
    } else {
        sel.innerHTML = '<option value="">— choose —</option>' +
            available.map(i => `<option value="${spEsc(i._id)}">${spEsc(i.name)}</option>`).join('');
    }
    sel.onchange = () => {
        self._selectedIntroducer = self._introducers.find(i => i._id === sel.value) || null;
    };
}

function spDrawerSaveNewIntroducer(self, sp) {
    const nameInput  = self.querySelector('#d-intro-name');
    const emailInput = self.querySelector('#d-intro-email');
    const msgEl      = self.querySelector('#new-intro-msg');
    const name       = nameInput?.value.trim() || '';
    const email      = emailInput?.value.trim() || '';
    msgEl.style.display = 'none';
    if (nameInput) nameInput.classList.remove('err');
    if (!name) {
        if (nameInput) nameInput.classList.add('err');
        msgEl.textContent = 'Please enter an introducer name.';
        msgEl.style.display = 'block';
        return;
    }
    const saveBtn = self.querySelector('#d-save-intro-btn');
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    self.dispatchEvent(new CustomEvent('add-introducer', {
        detail: { name, email, salespersonId: sp._id, salespersonName: sp.name }
    }));
}

function spDrawerGenerateIntroLink(self, sp, introLinks) {
    const msgEl = self.querySelector('#intro-form-msg');
    msgEl.style.display = 'none';
    if (!self._selectedIntroducer) {
        const sel = self.querySelector('#d-intro-select');
        if (sel) sel.classList.add('err');
        msgEl.textContent = 'Please select or add an introducer first.';
        msgEl.style.display = 'block';
        return;
    }
    const genBtn = self.querySelector('#d-gen-intro-link-btn');
    genBtn.disabled = true; genBtn.textContent = 'Generating…';
    self._generatingFor = 'intro';
    self.dispatchEvent(new CustomEvent('generate-link', {
        detail: {
            salespersonId:   sp._id,
            salespersonName: sp.name,
            introducerId:    self._selectedIntroducer._id,
            introducerName:  self._selectedIntroducer.name
        }
    }));
}

function spCloseDrawer(self) {
    self.querySelector('#sp-drawer').classList.remove('open');
    self.querySelector('#drawer-overlay').classList.remove('open');
    self._pendingSPId        = null;
    self._pendingSPName      = null;
    self._selectedIntroducer = null;
    self._generatingFor      = null;
}

// ── Link result ───────────────────────────────────────────────────────────────

function spHandleLinkResult(self, result) {
    if (!result.success) {
        if (self._generatingFor === 'sp') {
            const btn = self.querySelector('#gen-sp-link-btn');
            if (btn) { btn.disabled = false; btn.textContent = 'Generate SP link'; }
            const msgEl = self.querySelector('#sp-link-msg');
            if (msgEl) { msgEl.textContent = result.error || 'Something went wrong. Please try again.'; msgEl.style.display = 'block'; }
        } else {
            const btn = self.querySelector('#d-gen-intro-link-btn');
            if (btn) { btn.disabled = false; btn.textContent = 'Generate link'; }
            const msgEl = self.querySelector('#intro-form-msg');
            if (msgEl) { msgEl.textContent = result.error || 'Something went wrong. Please try again.'; msgEl.style.display = 'block'; }
        }
    }
    // Success case: drawer auto-refreshes via affiliatelinks attribute update
}

// ── Add introducer result ─────────────────────────────────────────────────────

function spHandleAddIntroducerResult(self, result) {
    const saveBtn   = self.querySelector('#d-save-intro-btn');
    const msgEl     = self.querySelector('#new-intro-msg');
    const nameInput = self.querySelector('#d-intro-name');
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save introducer'; }

    if (result.duplicate) {
        self._selectedIntroducer = { _id: result.existingId, name: result.existingName };
        spAddToDrawerDropdown(self, result.existingId, result.existingName);
        if (nameInput) nameInput.value = '';
        self.querySelector('#new-intro-form').style.display = 'none';
        if (msgEl) { msgEl.textContent = `"${result.existingName}" already exists — selected for you.`; msgEl.style.display = 'block'; }
        return;
    }
    if (result.success) {
        // Add to local array immediately — don't wait for loadData
        const newIntro = { _id: result.introducerId, name: result.introducerName, email: result.introducerEmail || '' };
        if (!self._introducers.find(i => i._id === result.introducerId)) {
            self._introducers.push(newIntro);
        }
        // Auto-select in dropdown and keep user in flow to generate link
        self._selectedIntroducer = { _id: result.introducerId, name: result.introducerName };
        spAddToDrawerDropdown(self, result.introducerId, result.introducerName);
        // Clear inputs and hide new intro form — user can now click Generate link
        if (nameInput) nameInput.value = '';
        const emailInput = self.querySelector('#d-intro-email');
        if (emailInput) emailInput.value = '';
        self.querySelector('#new-intro-form').style.display = 'none';
        // Show a success hint
        const introFormMsg = self.querySelector('#intro-form-msg');
        if (introFormMsg) {
            introFormMsg.style.color   = '#3dffd0';
            introFormMsg.textContent   = `"${result.introducerName}" added — now click Generate link.`;
            introFormMsg.style.display = 'block';
        }
        return;
    }
    if (msgEl) { msgEl.textContent = 'Something went wrong. Please try again.'; msgEl.style.display = 'block'; }
}

function spAddToDrawerDropdown(self, id, name) {
    const sel = self.querySelector('#d-intro-select');
    if (!sel) return;
    const placeholder = sel.querySelector('option[value=""]');
    if (placeholder && placeholder.textContent.includes('All introducers')) placeholder.remove();
    if (!sel.querySelector(`option[value="${id}"]`)) {
        const opt = self.ownerDocument.createElement('option');
        opt.value = id; opt.textContent = name;
        sel.appendChild(opt);
    }
    sel.value = id;
    self._selectedIntroducer = { _id: id, name };
}

// ── Edit result ───────────────────────────────────────────────────────────────

function spHandleEditResult(self, result) {
    const saveBtn = self.querySelector('#edit-save-btn');
    const errEl   = self.querySelector('#edit-err');
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save changes'; }

    if (result.success) {
        spCloseModal(self);
        // If drawer is open for the edited SP, refresh it
        if (self._pendingSPId && self.querySelector('#sp-drawer').classList.contains('open')) {
            const sp = self._people.find(p => p._id === self._pendingSPId);
            if (sp) spRefreshDrawer(self, sp);
        }
        return;
    }
    if (errEl) { errEl.textContent = result.error || 'Something went wrong. Please try again.'; errEl.style.display = 'block'; }
}

function spHandleEditIntroducerResult(self, result) {
    const saveBtn = self.querySelector('#edit-save-btn');
    const errEl   = self.querySelector('#edit-err');
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save changes'; }

    if (result.success) {
        // Update local introducers array
        const idx = self._introducers.findIndex(i => i._id === result.updatedId);
        if (idx !== -1) {
            self._introducers[idx].name  = result.updatedName;
            self._introducers[idx].email = result.updatedEmail || '';
        }
        spCloseModal(self);
        // Refresh drawer if open
        if (self._pendingSPId && self.querySelector('#sp-drawer').classList.contains('open')) {
            const sp = self._people.find(p => p._id === self._pendingSPId);
            if (sp) spRefreshDrawer(self, sp);
        }
        return;
    }
    if (errEl) { errEl.textContent = result.error || 'Something went wrong. Please try again.'; errEl.style.display = 'block'; }
}

// ── Add salesperson modal ─────────────────────────────────────────────────────

function spOpenAddSalespersonModal(self) {
    spRenderModal(self, `
<div class="modal-title">Add salesperson<span>.</span></div>
<div class="modal-desc">Fill in the details below.</div>
<div class="modal-err" id="modal-err"></div>
<div class="dupe-card" id="dupe-card"><div class="dupe-label">Already registered</div><div class="dupe-msg" id="dupe-msg"></div></div>
<div id="form-fields">
  <div class="field"><label>Full name</label><input type="text" id="f-name" placeholder="e.g. Sarah Johnson"></div>
  <div class="field"><label>Email address</label><input type="email" id="f-email" placeholder="e.g. sarah@brokerage.com"></div>
</div>
<div class="modal-actions">
  <button class="btn btn-ghost" id="cancel-btn">Cancel</button>
  <button class="btn btn-accent" id="save-btn">Save</button>
</div>`);
    self.querySelector('#cancel-btn').addEventListener('click', () => spCloseModal(self));
    self.querySelector('#save-btn').addEventListener('click',   () => spSubmitAddSalesperson(self));
    setTimeout(() => { const el = self.querySelector('#f-name'); if (el) el.focus(); }, 120);
}

function spSubmitAddSalesperson(self) {
    const name    = self.querySelector('#f-name').value.trim();
    const email   = self.querySelector('#f-email').value.trim();
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    self.querySelector('#modal-err').style.display = 'none';
    self.querySelector('#dupe-card').style.display = 'none';
    ['f-name','f-email'].forEach(id => self.querySelector('#'+id).classList.remove('err'));
    let hasErr = false;
    if (!name)              { self.querySelector('#f-name').classList.add('err');  hasErr = true; }
    if (!email || !emailOk) { self.querySelector('#f-email').classList.add('err'); hasErr = true; }
    if (hasErr) {
        const errEl = self.querySelector('#modal-err');
        errEl.textContent   = !name ? 'Please fill in all fields.' : 'Please enter a valid email address.';
        errEl.style.display = 'block';
        return;
    }
    const saveBtn = self.querySelector('#save-btn');
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    self.dispatchEvent(new CustomEvent('add-salesperson', { detail: { name, email, company: '' } }));
}

function spHandleAddResult(self, result) {
    const saveBtn = self.querySelector('#save-btn');
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; }
    if (result.duplicate) {
        self.querySelector('#dupe-msg').textContent    = `${result.existingName} is already registered with this email.`;
        self.querySelector('#dupe-card').style.display = 'block';
        return;
    }
    if (result.success) { spCloseModal(self); return; }
    const errEl = self.querySelector('#modal-err');
    if (errEl) { errEl.textContent = 'Something went wrong. Please try again.'; errEl.style.display = 'block'; }
}

// ── Edit modal ────────────────────────────────────────────────────────────────

function spOpenEditModal(self) {
    // Build list of SPs and introducers for selection
    const spOptions = self._people.map(p =>
        `<option value="sp:${spEsc(p._id)}">${spEsc(p.name)} (SP)</option>`
    ).join('');
    const introOptions = self._introducers.map(i =>
        `<option value="intro:${spEsc(i._id)}">${spEsc(i.name)} (Introducer)</option>`
    ).join('');

    spRenderModal(self, `
<div class="modal-title">Edit<span>.</span></div>
<div class="modal-desc">Select a salesperson or introducer to edit their details.</div>
<div class="modal-err" id="edit-err" style="display:none;font-size:12.5px;color:#ff6060;background:rgba(255,80,80,.08);border:1px solid rgba(255,80,80,.25);border-radius:8px;padding:9px 13px;margin-bottom:1rem"></div>
<div class="field">
  <label>Who do you want to edit?</label>
  <select id="edit-select">
    <option value="">— choose —</option>
    <optgroup label="Salespeople">${spOptions}</optgroup>
    <optgroup label="Introducers">${introOptions}</optgroup>
  </select>
</div>
<div id="edit-fields" style="display:none">
  <div class="field"><label>Name</label><input type="text" id="edit-name" placeholder="Full name"></div>
  <div class="field"><label>Email</label><input type="email" id="edit-email" placeholder="Email address"></div>
</div>
<div class="modal-actions">
  <button class="btn btn-ghost" id="cancel-btn">Cancel</button>
  <button class="btn btn-accent" id="edit-save-btn" style="display:none">Save changes</button>
</div>`);

    self.querySelector('#cancel-btn').addEventListener('click', () => spCloseModal(self));

    self.querySelector('#edit-select').addEventListener('change', (e) => {
        const val = e.target.value;
        if (!val) {
            self.querySelector('#edit-fields').style.display    = 'none';
            self.querySelector('#edit-save-btn').style.display  = 'none';
            return;
        }

        const [type, id] = val.split(':');
        let record;
        if (type === 'sp') {
            record = self._people.find(p => p._id === id);
        } else {
            record = self._introducers.find(i => i._id === id);
        }

        if (record) {
            self.querySelector('#edit-name').value  = record.name  || '';
            self.querySelector('#edit-email').value = record.email || '';
            self.querySelector('#edit-fields').style.display   = 'block';
            self.querySelector('#edit-save-btn').style.display = 'inline-flex';
        }
    });

    self.querySelector('#edit-save-btn').addEventListener('click', () => {
        const val = self.querySelector('#edit-select').value;
        if (!val) return;
        const [type, id] = val.split(':');
        const name  = self.querySelector('#edit-name').value.trim();
        const email = self.querySelector('#edit-email').value.trim();

        if (!name) {
            self.querySelector('#edit-name').classList.add('err');
            const errEl = self.querySelector('#edit-err');
            errEl.textContent = 'Name cannot be empty.'; errEl.style.display = 'block';
            return;
        }

        const saveBtn = self.querySelector('#edit-save-btn');
        saveBtn.disabled = true; saveBtn.textContent = 'Saving…';

        if (type === 'sp') {
            self.dispatchEvent(new CustomEvent('edit-salesperson', { detail: { id, name, email } }));
        } else {
            self.dispatchEvent(new CustomEvent('edit-introducer', { detail: { id, name, email } }));
        }
    });
}

// ── Modal helpers ─────────────────────────────────────────────────────────────

function spRenderModal(self, html) {
    const inner = self.querySelector('#modal-inner');
    if (inner) inner.innerHTML = html;
    self.querySelector('#modal-bg').classList.add('open');
}

function spCloseModal(self) {
    self.querySelector('#modal-bg').classList.remove('open');
}

// ── Stars ─────────────────────────────────────────────────────────────────────

function spStartStars(self) {
    const canvas = self.querySelector('#ce-stars');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let stars = [];
    const resize = () => { canvas.width = self.offsetWidth || 1200; canvas.height = self.offsetHeight || 800; };
    const init   = () => { stars = []; for (let i = 0; i < 180; i++) stars.push({ x:Math.random()*canvas.width, y:Math.random()*canvas.height, r:Math.random()*1.1+0.2, o:Math.random()*0.55+0.1, s:Math.random()*0.5+0.2 }); };
    const draw   = () => { ctx.clearRect(0,0,canvas.width,canvas.height); const now=Date.now()/1000; stars.forEach(s=>{ const p=s.o*(0.65+0.35*Math.sin(now*s.s+s.x*0.01)); ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fillStyle=`rgba(255,255,255,${p})`; ctx.fill(); }); requestAnimationFrame(draw); };
    resize(); init(); draw();
    self.ownerDocument.defaultView.addEventListener('resize', () => { resize(); init(); });
}

// ── Class ─────────────────────────────────────────────────────────────────────

class SalespeopleDashboard extends HTMLElement {

    static get observedAttributes() {
        return ['salespeople','affiliatelinks','introducers','add-result','add-introducer-result','link-result','edit-result','edit-introducer-result','openmodal'];
    }

    connectedCallback() {
        console.log('[SP CE] connectedCallback start');
        this._people         = [];
        this._links          = [];
        this._introducers    = [];
        this._filtered       = [];
        this._page           = 1;
        this._perPage        = 10;
        this._pendingSPId    = null;
        this._pendingSPName  = null;
        this._selectedIntroducer = null;
        this._generatingFor  = null;
        this._ready          = false;
        if (!this._queue) this._queue = [];

        const doc = this.ownerDocument;
        doc.documentElement.style.cssText = 'background:#0a0a0a;margin:0;padding:0';
        doc.body.style.cssText            = 'background:#0a0a0a;margin:0;padding:0';
        this.style.cssText = 'display:block;width:100%;min-height:100vh;background:#0a0a0a;position:relative;overflow:hidden';

        this._buildDOM();
        this._bindEvents();
        spStartStars(this);

        this._ready = true;
        console.log('[SP CE] ready — flushing queue:', this._queue.length);
        const queued = this._queue.slice();
        this._queue  = [];
        queued.forEach(item => this._applyData(item.name, item.newVal));
        spRenderTable(this);
        spUpdateStats(this);
    }

    attributeChangedCallback(name, oldVal, newVal) {
        if (!newVal) return;
        if (!this._ready) {
            if (!this._queue) this._queue = [];
            this._queue.push({ name, newVal });
            return;
        }
        this._handle(name, newVal);
    }

    _applyData(name, newVal) {
        if (name === 'salespeople') {
            try { this._people = JSON.parse(newVal) || []; } catch { this._people = []; }
            this._filtered = [...this._people].sort((a, b) => new Date(b._createdDate) - new Date(a._createdDate));
        }
        if (name === 'affiliatelinks') {
            try { this._links = JSON.parse(newVal) || []; } catch { this._links = []; }
        }
        if (name === 'introducers') {
            try { this._introducers = JSON.parse(newVal) || []; } catch { this._introducers = []; }
        }
    }

    _handle(name, newVal) {
        if (name === 'salespeople') {
            try { this._people = JSON.parse(newVal) || []; } catch { this._people = []; }
            this._filtered = [...this._people].sort((a, b) => new Date(b._createdDate) - new Date(a._createdDate));
            const s = this.querySelector('#search');
            if (s) s.value = '';
            spRenderTable(this);
            spUpdateStats(this);
            // Refresh drawer if open — picks up updated SP name/email
            if (this._pendingSPId && this.querySelector('#sp-drawer').classList.contains('open')) {
                const sp = this._people.find(p => p._id === this._pendingSPId);
                if (sp) spRefreshDrawer(this, sp);
            }
        }
        if (name === 'affiliatelinks') {
            try { this._links = JSON.parse(newVal) || []; } catch { this._links = []; }
            spRenderTable(this);
            spUpdateStats(this);
            // Refresh drawer in place if open
            if (this._pendingSPId && this.querySelector('#sp-drawer').classList.contains('open')) {
                const sp = this._people.find(p => p._id === this._pendingSPId);
                if (sp) spRefreshDrawer(this, sp);
            }
        }
        if (name === 'introducers') {
            try { this._introducers = JSON.parse(newVal) || []; } catch { this._introducers = []; }
            spUpdateStats(this);
            // Only refresh drawer if it's open AND user is NOT mid-flow adding an introducer
            // (intro-link-form being visible means user is in the middle of creating an introducer link)
            if (this._pendingSPId && this.querySelector('#sp-drawer').classList.contains('open')) {
                const formOpen = this.querySelector('#intro-link-form')?.style.display === 'block';
                if (!formOpen) {
                    const sp = this._people.find(p => p._id === this._pendingSPId);
                    if (sp) spRefreshDrawer(this, sp);
                }
            }
        }
        if (name === 'add-result') {
            try { spHandleAddResult(this, JSON.parse(newVal)); } catch(e) { console.error(e); }
        }
        if (name === 'add-introducer-result') {
            try { spHandleAddIntroducerResult(this, JSON.parse(newVal)); } catch(e) { console.error(e); }
        }
        if (name === 'link-result') {
            try { spHandleLinkResult(this, JSON.parse(newVal)); } catch(e) { console.error(e); }
        }
        if (name === 'edit-result') {
            try { spHandleEditResult(this, JSON.parse(newVal)); } catch(e) { console.error(e); }
        }
        if (name === 'edit-introducer-result') {
            try { spHandleEditIntroducerResult(this, JSON.parse(newVal)); } catch(e) { console.error(e); }
        }
        if (name === 'openmodal') {
            spOpenAddSalespersonModal(this);
        }
    }

    _buildDOM() {
        this.innerHTML = `
<style>
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
#ce-stars{position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;opacity:.55;z-index:0}
.main{position:relative;z-index:1;max-width:1100px;margin:0 auto;padding:3rem 2.5rem 5rem;font-family:'Outfit',sans-serif;color:#fff;font-size:14px;line-height:1.5}
.page-title{font-size:32px;font-weight:300;letter-spacing:-.03em;line-height:1.1;margin-bottom:.25rem}
.page-title span{color:#3dffd0}
.page-subtitle{font-size:13px;color:rgba(255,255,255,.5);margin-bottom:2rem;font-weight:300}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden;margin-bottom:2rem}
.stat{background:#111111;padding:1.4rem 1.75rem;transition:background .2s}
.stat:hover{background:#181818}
.stat-label{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.5);margin-bottom:.5rem;font-weight:500}
.stat-value{font-size:32px;font-weight:300;letter-spacing:-.04em;line-height:1;color:#fff}
.stat-value.accent{color:#3dffd0}
.stat-value.purple{color:#b59dff}
.toolbar{display:flex;align-items:center;gap:10px;margin-bottom:1rem;justify-content:space-between}
.toolbar-right{display:flex;align-items:center;gap:8px}
.search-wrap{position:relative;flex:1;max-width:340px}
.search-icon{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:rgba(255,255,255,.28);pointer-events:none}
.search{width:100%;font-family:'Outfit',sans-serif;font-size:13px;padding:9px 14px 9px 36px;border-radius:100px;border:1px solid rgba(255,255,255,.08);background:#111111;color:#fff;outline:none;transition:border-color .2s}
.search:focus{border-color:#3dffd0}
.search::placeholder{color:rgba(255,255,255,.28)}
.add-btn{font-family:'Outfit',sans-serif;font-size:13px;font-weight:600;padding:9px 20px;border-radius:100px;border:none;background:#3dffd0;color:#000;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;transition:background .2s}
.add-btn:hover{background:#5fffda}
.add-btn:active{transform:scale(.97)}
.edit-btn{font-family:'Outfit',sans-serif;font-size:13px;font-weight:500;padding:9px 20px;border-radius:100px;border:1px solid rgba(255,255,255,.18);background:transparent;color:rgba(255,255,255,.7);cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;transition:all .2s}
.edit-btn:hover{border-color:#3dffd0;color:#3dffd0}
.table-wrap{background:#111111;border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden;margin-bottom:1rem}
table{width:100%;border-collapse:collapse;font-size:13px}
thead th{text-align:left;padding:12px 18px;font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.5);font-weight:500;background:#181818;border-bottom:1px solid rgba(255,255,255,.08)}
tbody tr{border-bottom:1px solid rgba(255,255,255,.06);transition:background .15s}
tbody tr:last-child{border-bottom:none}
tbody tr:hover{background:#181818}
td{padding:14px 18px;vertical-align:middle;color:#fff}
.name-text{font-weight:500;color:#fff}
.muted{color:rgba(255,255,255,.5);font-size:13px}
.date-text{font-size:12px;color:rgba(255,255,255,.5);font-weight:300}
.count-badge{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;padding:0 8px;border-radius:100px;background:rgba(135,100,255,.15);border:1px solid rgba(135,100,255,.3);color:#b59dff;font-size:12px;font-weight:600}
.none-text{font-size:12px;color:rgba(255,255,255,.3);font-style:italic}
.details-btn{font-family:'Outfit',sans-serif;font-size:12px;font-weight:500;padding:5px 16px;border-radius:100px;border:1px solid rgba(255,255,255,.15);background:transparent;color:rgba(255,255,255,.7);cursor:pointer;transition:all .2s;white-space:nowrap}
.details-btn:hover{border-color:#3dffd0;color:#3dffd0}
.empty,.loading{padding:4rem;text-align:center;color:rgba(255,255,255,.4);font-size:13px;font-weight:300}
.pagination{display:flex;align-items:center;justify-content:space-between;margin-top:.75rem;flex-wrap:wrap;gap:8px}
.pag-info{font-size:12px;color:rgba(255,255,255,.4)}
.pag-controls{display:flex;align-items:center;gap:4px}
.page-btn{font-family:'Outfit',sans-serif;font-size:12px;min-width:32px;height:32px;padding:0 8px;border-radius:8px;border:1px solid rgba(255,255,255,.08);background:transparent;color:rgba(255,255,255,.5);cursor:pointer;transition:all .15s;display:inline-flex;align-items:center;justify-content:center}
.page-btn:hover:not(:disabled){border-color:rgba(255,255,255,.2);color:#fff}
.page-btn:disabled{opacity:.3;cursor:default}
.page-btn.active{border-color:rgba(61,255,208,.4);background:rgba(61,255,208,.08);color:#3dffd0;font-weight:600}
.page-ellipsis{font-size:12px;color:rgba(255,255,255,.28);padding:0 4px}
.btn{font-family:'Outfit',sans-serif;font-size:13px;font-weight:500;padding:8px 18px;border-radius:100px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#fff;cursor:pointer;transition:all .2s;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.btn:hover{border-color:#3dffd0;color:#3dffd0}
.btn-accent{background:#3dffd0;color:#000;border-color:#3dffd0;font-weight:600}
.btn-accent:hover{background:#5fffda;border-color:#5fffda;color:#000}
.btn-ghost{background:transparent;border-color:rgba(255,255,255,.18);color:rgba(255,255,255,.6)}
.btn-ghost:hover{border-color:#3dffd0;color:#3dffd0}
.btn-sm{font-size:12px;padding:6px 14px}
.modal-bg{display:none;position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:100;align-items:center;justify-content:center;padding:1rem}
.modal-bg.open{display:flex}
.modal{background:#111111;border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:2.25rem;width:100%;max-width:440px;animation:modal-in .2s ease}
@keyframes modal-in{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}
.modal-title{font-size:20px;font-weight:300;letter-spacing:-.02em;margin-bottom:.35rem;color:#fff}
.modal-title span{color:#3dffd0}
.modal-desc{font-size:13px;color:rgba(255,255,255,.5);margin-bottom:1.75rem;font-weight:300}
.field{margin-bottom:1.1rem}
.field label{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.5);font-weight:500;margin-bottom:6px}
.field-opt{font-size:10px;color:rgba(255,255,255,.3);text-transform:none;letter-spacing:0;font-weight:400;margin-left:4px}
.field input,.field select{width:100%;font-family:'Outfit',sans-serif;font-size:13px;padding:10px 14px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:#181818;color:#fff;outline:none;transition:border-color .2s}
.field select{appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='rgba(255,255,255,0.4)' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 14px center;padding-right:36px}
.field select option,.field select optgroup{background:#1a1a1a;color:#fff}
.field input:focus,.field select:focus{border-color:#3dffd0}
.field input::placeholder{color:rgba(255,255,255,.28)}
.field input.err,.field select.err{border-color:#ff6060}
.modal-err{font-size:12.5px;color:#ff6060;background:rgba(255,80,80,.08);border:1px solid rgba(255,80,80,.25);border-radius:8px;padding:9px 13px;margin-bottom:1rem;display:none}
.modal-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:1.5rem;padding-top:1.25rem;border-top:1px solid rgba(255,255,255,.08)}
.dupe-card{background:rgba(255,196,61,.08);border:1px solid rgba(255,196,61,.25);border-radius:10px;padding:14px 16px;margin-bottom:1rem;display:none}
.dupe-label{font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:#ffc43d;font-weight:600;margin-bottom:4px}
.dupe-msg{font-size:13px;color:rgba(255,196,61,.8);font-weight:300}
.drawer-overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:50}
.drawer-overlay.open{display:block}
#sp-drawer{position:fixed;top:0;right:-500px;width:460px;height:100%;background:#111111;border-left:1px solid rgba(255,255,255,.1);z-index:51;transition:right .25s ease;overflow-y:auto;font-family:'Outfit',sans-serif}
#sp-drawer.open{right:0}
.drawer-header{display:flex;align-items:flex-start;justify-content:space-between;padding:2rem 2rem 1.25rem;border-bottom:1px solid rgba(255,255,255,.08)}
.drawer-name{font-size:22px;font-weight:300;letter-spacing:-.02em;color:#fff}
.drawer-name span{color:#3dffd0}
.drawer-email{font-size:13px;color:rgba(255,255,255,.4);margin-top:3px}
.drawer-close{width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:transparent;color:rgba(255,255,255,.5);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .2s;flex-shrink:0}
.drawer-close:hover{border-color:rgba(255,255,255,.3);color:#fff}
.d-section{padding:1.5rem 2rem}
.d-section-title{font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.4);font-weight:600;margin-bottom:1rem}
.d-divider{height:1px;background:rgba(255,255,255,.08);margin:0 2rem}
.d-link-row{display:flex;align-items:center;gap:8px;margin-bottom:.5rem}
.d-link-text{font-family:'Courier New',monospace;font-size:11px;color:rgba(255,255,255,.5);background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:6px;padding:6px 10px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.btn-sm-copy{font-family:'Outfit',sans-serif;font-size:11px;font-weight:500;padding:4px 12px;border-radius:100px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#fff;cursor:pointer;transition:all .2s;white-space:nowrap;flex-shrink:0}
.btn-sm-copy:hover{border-color:#3dffd0;color:#3dffd0}
.d-hint{font-size:13px;color:rgba(255,255,255,.4);font-weight:300;margin-bottom:1rem}
.d-intro-row{padding:.75rem 0;border-bottom:1px solid rgba(255,255,255,.06)}
.d-intro-row:last-child{border-bottom:none}
.d-intro-name{font-size:13px;font-weight:500;color:#b59dff}
.d-intro-email{font-size:12px;color:rgba(255,255,255,.4);margin-top:2px}
.no-email{font-size:11px;color:rgba(255,255,255,.2);font-style:italic}
.d-msg{font-size:12px;color:#ffc43d;margin-top:.5rem;display:none}
.d-msg.err{color:#ff6060}
.add-new-link{font-family:'Outfit',sans-serif;font-size:12px;color:#3dffd0;background:none;border:none;cursor:pointer;padding:0;margin-top:8px;display:inline-flex;align-items:center;gap:4px;opacity:.8}
.add-new-link:hover{opacity:1;text-decoration:underline}
</style>

<canvas id="ce-stars"></canvas>

<div class="main">
  <h1 class="page-title">Salespeople<span>.</span></h1>
  <p class="page-subtitle">Manage salespeople, introducers and affiliate links.</p>

  <div class="stats">
    <div class="stat"><div class="stat-label">Total salespeople</div><div class="stat-value" id="stat-total">—</div></div>
    <div class="stat"><div class="stat-label">Total introducers</div><div class="stat-value purple" id="stat-introducers">—</div></div>
    <div class="stat"><div class="stat-label">Total links</div><div class="stat-value accent" id="stat-links">—</div></div>
    <div class="stat"><div class="stat-label">Added this month</div><div class="stat-value" id="stat-month">—</div></div>
  </div>

  <div class="toolbar">
    <div class="search-wrap">
      <svg class="search-icon" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
      <input class="search" id="search" type="text" placeholder="Search name or email…">
    </div>
    <div class="toolbar-right">
      <button class="edit-btn" id="edit-btn">
        <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        Edit
      </button>
      <button class="add-btn" id="add-btn">
        <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
        Add salesperson
      </button>
    </div>
  </div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th style="width:25%">Salesperson</th>
          <th style="width:32%">Email</th>
          <th style="width:15%">Introducers</th>
          <th style="width:15%">Created</th>
          <th style="width:13%"></th>
        </tr>
      </thead>
      <tbody id="sp-body"><tr><td colspan="5"><div class="loading">Loading…</div></td></tr></tbody>
    </table>
  </div>

  <div class="pagination" id="sp-pagination"></div>
</div>

<div class="modal-bg" id="modal-bg">
  <div class="modal" id="modal-inner"></div>
</div>

<div class="drawer-overlay" id="drawer-overlay"></div>
<div id="sp-drawer">
  <div id="drawer-inner"></div>
</div>`;
    }

    _bindEvents() {
        this.querySelector('#add-btn').addEventListener('click',  () => spOpenAddSalespersonModal(this));
        this.querySelector('#edit-btn').addEventListener('click', () => spOpenEditModal(this));
        this.querySelector('#search').addEventListener('input', (e) => spApplySearch(this, e.target.value));
        this.querySelector('#modal-bg').addEventListener('click', (e) => {
            if (e.target === this.querySelector('#modal-bg')) spCloseModal(this);
        });
        this.ownerDocument.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { spCloseModal(this); spCloseDrawer(this); }
        });
    }
}

customElements.define('salespeople-dashboard', SalespeopleDashboard);