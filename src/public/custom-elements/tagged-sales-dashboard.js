// FILE LOCATION: public/custom-elements/tagged-sales-dashboard.js
// TAG NAME:      tagged-sales-dashboard
// ELEMENT ID:    #tsDashboard
//
// Page → CE:  $w('#tsDashboard').setAttribute('sales', JSON.stringify([...]))

class TaggedSalesDashboard extends HTMLElement {

    static get observedAttributes() { return ['sales']; }

    connectedCallback() {
        this._sales    = [];
        this._filtered = [];
        this._sortCol  = 'dateOfSale';
        this._sortDir  = 'desc';
        this._page     = 1;
        this._perPage  = 10;
        this._ready    = false;
        if (!this._queue) this._queue = [];

        const doc = this.ownerDocument;
        doc.documentElement.style.cssText = 'background:#0a0a0a;margin:0;padding:0';
        doc.body.style.cssText            = 'background:#0a0a0a;margin:0;padding:0';
        this.style.cssText = 'display:block;width:100%;min-height:100vh;background:#0a0a0a;position:relative;overflow:hidden';

        this._buildDOM();
        this._bindEvents();
        this._startStars();

        this._ready = true;
        this._queue.forEach(item => this._handle(item.name, item.newVal));
        this._queue = [];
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

    _handle(name, newVal) {
        if (name === 'sales') {
            try { this._sales = JSON.parse(newVal) || []; } catch { this._sales = []; }
            console.log('[TS CE] sales received, count:', this._sales.length);
            this._applyFilters();
            this._populateFilterDropdowns();
        }
    }

    _buildDOM() {
        this.innerHTML = `
<style>
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
#ce-stars{position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;opacity:.55;z-index:0}
.main{position:relative;z-index:1;max-width:1300px;margin:0 auto;padding:3rem 2.5rem 5rem;font-family:'Outfit',sans-serif;color:#fff;font-size:14px;line-height:1.5}
.page-title{font-size:32px;font-weight:300;letter-spacing:-.03em;line-height:1.1;margin-bottom:.25rem}
.page-title span{color:#3dffd0}
.page-subtitle{font-size:13px;color:rgba(255,255,255,.5);font-weight:300}
.top-bar{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:2rem;gap:1rem;flex-wrap:wrap}
.export-btn{font-family:'Outfit',sans-serif;font-size:13px;font-weight:600;padding:9px 20px;border-radius:100px;border:none;background:#3dffd0;color:#000;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;transition:background .2s;flex-shrink:0}
.export-btn:hover{background:#5fffda}
.export-btn:active{transform:scale(.97)}
.stats{display:grid;grid-template-columns:repeat(6,1fr);gap:1px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden;margin-bottom:1.75rem}
.stat{background:#111111;padding:1.25rem 1.5rem;transition:background .2s}
.stat:hover{background:#181818}
.stat-label{font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.5);margin-bottom:.5rem;font-weight:500}
.stat-value{font-size:26px;font-weight:300;letter-spacing:-.04em;line-height:1;color:#fff}
.stat-value.accent{color:#3dffd0}
.stat-value.purple{color:#b59dff}
.filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:1rem}
.filter-select{font-family:'Outfit',sans-serif;font-size:13px;padding:8px 32px 8px 14px;border-radius:100px;border:1px solid rgba(255,255,255,.08);background:#111111;color:#fff;outline:none;cursor:pointer;transition:border-color .2s;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='none' stroke='rgba(255,255,255,0.4)' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center}
.filter-select:focus{border-color:#3dffd0}
.filter-select option{background:#1a1a1a;color:#fff}
.search-wrap{position:relative;flex:1;max-width:280px}
.search-icon{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:rgba(255,255,255,.28);pointer-events:none}
.search{width:100%;font-family:'Outfit',sans-serif;font-size:13px;padding:8px 14px 8px 36px;border-radius:100px;border:1px solid rgba(255,255,255,.08);background:#111111;color:#fff;outline:none;transition:border-color .2s}
.search:focus{border-color:#3dffd0}
.search::placeholder{color:rgba(255,255,255,.28)}
.divider{width:1px;height:28px;background:rgba(255,255,255,.08);flex-shrink:0}
.clear-btn{font-family:'Outfit',sans-serif;font-size:12px;padding:6px 14px;border-radius:100px;border:1px solid rgba(255,255,255,.08);background:transparent;color:rgba(255,255,255,.5);cursor:pointer;transition:all .2s;white-space:nowrap}
.clear-btn:hover{color:#fff;border-color:rgba(255,255,255,.18)}
.result-meta{font-size:12px;color:rgba(255,255,255,.5);margin-bottom:.75rem}
.table-wrap{background:#111111;border:1px solid rgba(255,255,255,.08);border-radius:14px;overflow:hidden}
table{width:100%;border-collapse:collapse;font-size:13px}
thead th{text-align:left;padding:12px 16px;font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.5);font-weight:500;background:#181818;border-bottom:1px solid rgba(255,255,255,.08);cursor:pointer;user-select:none;white-space:nowrap;transition:color .15s}
thead th:hover{color:#fff}
thead th.sort-asc::after{content:' ↑';color:#3dffd0}
thead th.sort-desc::after{content:' ↓';color:#3dffd0}
thead th.no-sort{cursor:default}
thead th.no-sort:hover{color:rgba(255,255,255,.5)}
tbody tr{border-bottom:1px solid rgba(255,255,255,.08);transition:background .15s}
tbody tr:last-child{border-bottom:none}
tbody tr:hover{background:#181818}
td{padding:13px 16px;vertical-align:middle;color:#fff}
.date-text{font-size:12px;color:rgba(255,255,255,.5);font-weight:300;white-space:nowrap}
.order-id{font-family:'Courier New',monospace;font-size:11.5px;color:#3dffd0;opacity:.8}
.will-badge{display:inline-flex;align-items:center;font-size:11px;font-weight:500;letter-spacing:.04em;padding:3px 10px;border-radius:100px;white-space:nowrap}
.will-badge.single{background:rgba(61,255,208,.1);border:1px solid rgba(61,255,208,.25);color:#3dffd0}
.will-badge.mirror{background:rgba(135,100,255,.12);border:1px solid rgba(135,100,255,.3);color:#b59dff}
.will-badge.both{background:rgba(255,196,61,.1);border:1px solid rgba(255,196,61,.25);color:#ffc43d}
.sp-name{font-weight:500;color:#fff}
.introducer-name{font-size:12px;color:#b59dff;margin-top:1px}
.no-introducer{font-size:11px;color:rgba(255,255,255,.3);font-style:italic}
.amt{font-weight:500;white-space:nowrap}
.amt.sp{color:#3dffd0}
.amt.intro{color:#b59dff}
.amt.muted{color:rgba(255,255,255,.4);font-size:12px}
.summary-row td{background:rgba(61,255,208,.04);border-top:1px solid rgba(61,255,208,.15);font-weight:500;font-size:12px;padding:12px 16px;color:rgba(255,255,255,.5)}
.summary-row td.accent{color:#3dffd0;font-size:13px}
.summary-row td.purple{color:#b59dff;font-size:13px}
.summary-row td.label{color:#3dffd0;letter-spacing:.06em;text-transform:uppercase;font-size:10.5px}
.empty,.loading{padding:4rem;text-align:center;color:rgba(255,255,255,.4);font-size:13px;font-weight:300}
.pagination{display:flex;align-items:center;justify-content:space-between;margin-top:1rem;gap:12px;flex-wrap:wrap}
.pag-info{font-size:12px;color:rgba(255,255,255,.5)}
.pag-controls{display:flex;align-items:center;gap:4px}
.page-btn{font-family:'Outfit',sans-serif;font-size:12px;min-width:32px;height:32px;padding:0 8px;border-radius:8px;border:1px solid rgba(255,255,255,.08);background:transparent;color:rgba(255,255,255,.5);cursor:pointer;transition:all .15s;display:inline-flex;align-items:center;justify-content:center}
.page-btn:hover:not(:disabled){border-color:rgba(255,255,255,.18);color:#fff}
.page-btn:disabled{opacity:.3;cursor:default}
.page-btn.active{border-color:rgba(61,255,208,.4);background:rgba(61,255,208,.08);color:#3dffd0;font-weight:500}
.page-ellipsis{font-size:12px;color:rgba(255,255,255,.28);padding:0 4px}
.per-page-wrap{display:flex;align-items:center;gap:8px;font-size:12px;color:rgba(255,255,255,.5)}
.per-page-select{font-family:'Outfit',sans-serif;font-size:12px;padding:5px 26px 5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.08);background:#111111;color:#fff;outline:none;cursor:pointer;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' fill='none' stroke='rgba(255,255,255,0.4)' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 8px center;transition:border-color .15s}
.per-page-select:focus{border-color:#3dffd0}
.dot-btn{width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:transparent;color:rgba(255,255,255,.5);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:all .2s}
.dot-btn:hover{border-color:rgba(255,255,255,.3);color:#fff;background:rgba(255,255,255,.06)}
.drawer-overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:50}
.drawer-overlay.open{display:block}
.drawer{position:fixed;top:0;right:-440px;width:440px;height:100%;background:#111111;border-left:1px solid rgba(255,255,255,.12);z-index:51;transition:right .25s ease;overflow-y:auto;font-family:'Outfit',sans-serif}
.drawer.open{right:0}
.drawer-inner{padding:2rem 2rem 3rem}
.drawer-close{position:absolute;top:1.25rem;right:1.25rem;width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:transparent;color:rgba(255,255,255,.5);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .2s;z-index:1}
.drawer-close:hover{border-color:rgba(255,255,255,.3);color:#fff}
.drawer-avatar{width:52px;height:52px;border-radius:50%;background:rgba(61,255,208,.12);border:1px solid rgba(61,255,208,.25);display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:#3dffd0;margin-bottom:1rem;letter-spacing:.04em}
.drawer-name{font-size:22px;font-weight:300;letter-spacing:-.02em;margin-bottom:.2rem;color:#fff}
.drawer-name span{color:#3dffd0}
.drawer-company{font-size:13px;color:rgba(255,255,255,.5);margin-bottom:1.75rem}
.d-stats{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.06);border-radius:10px;overflow:hidden;margin-bottom:1.5rem}
.d-stat{background:#181818;padding:1rem 1.25rem}
.d-stat-label{font-size:10.5px;text-transform:uppercase;letter-spacing:.09em;color:rgba(255,255,255,.4);margin-bottom:.35rem;font-weight:500}
.d-stat-value{font-size:22px;font-weight:300;letter-spacing:-.03em;color:#fff}
.d-stat-value.accent{color:#3dffd0}
.d-stat-value.purple{color:#b59dff}
.d-section{margin-bottom:1.5rem}
.d-section-title{font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.4);font-weight:500;margin-bottom:.75rem}
.d-row{display:flex;justify-content:space-between;align-items:center;padding:.6rem 0;border-bottom:1px solid rgba(255,255,255,.06)}
.d-row:last-child{border-bottom:none}
.d-row-label{font-size:13px;color:rgba(255,255,255,.5)}
.d-row-value{font-size:13px;font-weight:500;color:#fff}
.badge-wrap{padding:.5rem 0;display:flex;flex-wrap:wrap;gap:4px}
.chip{display:inline-flex;align-items:center;font-size:11px;padding:3px 10px;border-radius:100px;font-weight:500}
.chip.single{background:rgba(61,255,208,.1);border:1px solid rgba(61,255,208,.2);color:#3dffd0}
.chip.mirror{background:rgba(135,100,255,.1);border:1px solid rgba(135,100,255,.2);color:#b59dff}
.chip.both{background:rgba(255,196,61,.1);border:1px solid rgba(255,196,61,.2);color:#ffc43d}
.r-sale{padding:.65rem 0;border-bottom:1px solid rgba(255,255,255,.06);display:flex;justify-content:space-between;align-items:center}
.r-sale:last-child{border-bottom:none}
.r-sale-customer{font-size:13px;font-weight:500;color:#fff}
.r-sale-date{font-size:11px;color:rgba(255,255,255,.4);margin-top:2px}
.r-sale-commission{font-size:13px;font-weight:500;color:#3dffd0}
.r-sale-type{font-size:11px;color:rgba(255,255,255,.4);margin-top:2px;text-align:right}
</style>

<canvas id="ce-stars"></canvas>

<div class="main">
  <div class="top-bar">
    <div>
      <h1 class="page-title">Tagged Sales<span>.</span></h1>
      <p class="page-subtitle">All orders attributed to a salesperson via affiliate link.</p>
    </div>
    <button class="export-btn" id="export-btn">
      <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      Export CSV
    </button>
  </div>

  <div class="stats">
    <div class="stat"><div class="stat-label">Total tagged sales</div><div class="stat-value" id="s-total">—</div></div>
    <div class="stat"><div class="stat-label">Filtered sales</div><div class="stat-value" id="s-filtered">—</div></div>
    <div class="stat"><div class="stat-label">Single wills</div><div class="stat-value" id="s-single">—</div></div>
    <div class="stat"><div class="stat-label">Mirror wills</div><div class="stat-value" id="s-mirror">—</div></div>
    <div class="stat"><div class="stat-label">Total SP commission</div><div class="stat-value accent" id="s-sp-commission">—</div></div>
    <div class="stat"><div class="stat-label">Total introducer fees</div><div class="stat-value purple" id="s-intro-commission">—</div></div>
  </div>

  <div class="filters">
    <select class="filter-select" id="f-month"><option value="">All months</option></select>
    <select class="filter-select" id="f-sp"><option value="">All salespeople</option></select>
    <select class="filter-select" id="f-introducer"><option value="">All introducers</option></select>
    <select class="filter-select" id="f-type">
      <option value="">All will types</option>
      <option value="single">Single</option>
      <option value="mirror">Mirror</option>
      <option value="both">Both</option>
    </select>
    <div class="divider"></div>
    <div class="search-wrap">
      <svg class="search-icon" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
      <input class="search" id="f-search" type="text" placeholder="Search order ID or customer…">
    </div>
    <button class="clear-btn" id="clear-btn">Clear filters</button>
  </div>

  <div class="result-meta" id="result-meta"></div>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th id="th-date">Date</th>
          <th id="th-order">Order ID</th>
          <th id="th-customer">Customer</th>
          <th id="th-type">Will type</th>
          <th id="th-sp">Salesperson</th>
          <th id="th-introducer">Introducer</th>
          <th id="th-sp-c">SP commission</th>
          <th id="th-intro-c">Introducer fee</th>
          <th class="no-sort" style="width:48px"></th>
        </tr>
      </thead>
      <tbody id="sales-body"><tr><td colspan="9"><div class="loading">Loading sales…</div></td></tr></tbody>
      <tfoot id="sales-foot"></tfoot>
    </table>
  </div>

  <div class="pagination">
    <div class="per-page-wrap">
      Rows per page
      <select class="per-page-select" id="per-page">
        <option value="10">10</option>
        <option value="25">25</option>
        <option value="50">50</option>
        <option value="100">100</option>
      </select>
    </div>
    <div class="pag-info" id="pag-info"></div>
    <div class="pag-controls" id="pag-controls"></div>
  </div>
</div>

<div class="drawer-overlay" id="drawer-overlay"></div>
<div class="drawer" id="sp-drawer">
  <button class="drawer-close" id="drawer-close">
    <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>
  </button>
  <div class="drawer-inner" id="drawer-inner"></div>
</div>`;
    }

    _bindEvents() {
        const thMap = {
            'th-date':     'dateOfSale',
            'th-order':    'secureOrderId',
            'th-customer': 'customerName',
            'th-type':     'willType',
            'th-sp':       'salespersonName',
            'th-introducer': 'introducerName',
            'th-sp-c':     'spCommission',
            'th-intro-c':  'introducerCommission'
        };
        Object.entries(thMap).forEach(([id, col]) => {
            const th = this.querySelector('#' + id);
            if (th) th.addEventListener('click', () => this._sortBy(col));
        });

        ['f-month', 'f-sp', 'f-introducer', 'f-type'].forEach(id => {
            this.querySelector('#' + id).addEventListener('change', () => { this._page = 1; this._applyFilters(); });
        });
        this.querySelector('#f-search').addEventListener('input', () => { this._page = 1; this._applyFilters(); });
        this.querySelector('#clear-btn').addEventListener('click', () => this._clearFilters());
        this.querySelector('#per-page').addEventListener('change', (e) => { this._perPage = parseInt(e.target.value); this._page = 1; this._renderTable(); });
        this.querySelector('#export-btn').addEventListener('click', () => this._exportCSV());
        this.querySelector('#drawer-close').addEventListener('click', () => this._closeDrawer());
        this.querySelector('#drawer-overlay').addEventListener('click', () => this._closeDrawer());
        this.ownerDocument.addEventListener('keydown', (e) => { if (e.key === 'Escape') this._closeDrawer(); });
    }

    _monthKey(str)   { const d = new Date(str); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
    _monthLabel(k)   { const [y,m] = k.split('-'); return new Date(y,m-1,1).toLocaleDateString('en-GB',{month:'long',year:'numeric'}); }

    _populateFilterDropdowns() {
        // Month
        const months = [...new Set(this._sales.map(s => this._monthKey(s.dateOfSale)))].sort().reverse();
        const mSel = this.querySelector('#f-month'), mVal = mSel.value;
        mSel.innerHTML = '<option value="">All months</option>';
        months.forEach(k => { const o = this.ownerDocument.createElement('option'); o.value = k; o.textContent = this._monthLabel(k); mSel.appendChild(o); });
        mSel.value = mVal;

        // Salesperson
        const spMap = {};
        this._sales.forEach(s => { if (s.salespersonId) spMap[s.salespersonId] = s.salespersonName; });
        const spSel = this.querySelector('#f-sp'), spVal = spSel.value;
        spSel.innerHTML = '<option value="">All salespeople</option>';
        Object.entries(spMap).forEach(([id, name]) => { const o = this.ownerDocument.createElement('option'); o.value = id; o.textContent = name; spSel.appendChild(o); });
        spSel.value = spVal;

        // Introducer
        const introNames = [...new Set(this._sales.map(s => s.introducerName || '').filter(Boolean))].sort();
        const introSel = this.querySelector('#f-introducer'), introVal = introSel.value;
        introSel.innerHTML = '<option value="">All introducers</option><option value="__none__">No introducer</option>';
        introNames.forEach(name => { const o = this.ownerDocument.createElement('option'); o.value = name; o.textContent = name; introSel.appendChild(o); });
        introSel.value = introVal;
    }

    _applyFilters() {
        const month      = this.querySelector('#f-month').value;
        const spId       = this.querySelector('#f-sp').value;
        const introducer = this.querySelector('#f-introducer').value;
        const type       = this.querySelector('#f-type').value;
        const search     = this.querySelector('#f-search').value.toLowerCase().trim();

        this._filtered = this._sales.filter(s => {
            if (month      && this._monthKey(s.dateOfSale) !== month) return false;
            if (spId       && s.salespersonId !== spId) return false;
            if (introducer === '__none__' && s.introducerName) return false;
            if (introducer && introducer !== '__none__' && s.introducerName !== introducer) return false;
            if (type       && s.willType !== type) return false;
            if (search     && !s.secureOrderId?.toLowerCase().includes(search) &&
                              !s.wixOrderNumber?.toLowerCase().includes(search) &&
                              !s.customerName?.toLowerCase().includes(search)) return false;
            return true;
        });

        this._sortData();
        this._renderTable();
        this._updateStats();
    }

    _clearFilters() {
        ['f-month', 'f-sp', 'f-introducer', 'f-type', 'f-search'].forEach(id => {
            const el = this.querySelector('#' + id);
            if (el) el.value = '';
        });
        this._page = 1;
        this._applyFilters();
    }

    _sortBy(col) {
        if (this._sortCol === col) this._sortDir = this._sortDir === 'asc' ? 'desc' : 'asc';
        else { this._sortCol = col; this._sortDir = col === 'dateOfSale' ? 'desc' : 'asc'; }
        this.querySelectorAll('thead th').forEach(th => th.classList.remove('sort-asc', 'sort-desc'));
        const thMap = { dateOfSale:'th-date', secureOrderId:'th-order', customerName:'th-customer', willType:'th-type', salespersonName:'th-sp', introducerName:'th-introducer', spCommission:'th-sp-c', introducerCommission:'th-intro-c' };
        const el = this.querySelector('#' + thMap[col]);
        if (el) el.classList.add(this._sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
        this._page = 1;
        this._sortData();
        this._renderTable();
    }

    _sortData() {
        this._filtered.sort((a, b) => {
            let av = a[this._sortCol], bv = b[this._sortCol];
            if (typeof av === 'string') av = av.toLowerCase();
            if (typeof bv === 'string') bv = bv.toLowerCase();
            if (av < bv) return this._sortDir === 'asc' ? -1 : 1;
            if (av > bv) return this._sortDir === 'asc' ? 1 : -1;
            return 0;
        });
    }

    _esc(s)       { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
    _fmt(n)       { return '£' + Number(n || 0).toFixed(2); }
    _fmtDate(str) { if (!str) return '—'; return new Date(str).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}); }
    _initials(n)  { return (n || '').trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0,2); }

    _renderTable() {
        const tbody = this.querySelector('#sales-body');
        const tfoot = this.querySelector('#sales-foot');
        const total = this._filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / this._perPage));
        if (this._page > totalPages) this._page = totalPages;
        const start = (this._page - 1) * this._perPage;
        const end   = Math.min(start + this._perPage, total);
        const page  = this._filtered.slice(start, end);

        this.querySelector('#result-meta').textContent = total === this._sales.length
            ? `Showing all ${this._sales.length} sales`
            : `Showing ${total} of ${this._sales.length} sales`;

        if (!total) {
            tbody.innerHTML = `<tr><td colspan="9"><div class="empty">No sales match the current filters</div></td></tr>`;
            tfoot.innerHTML = '';
            this.querySelector('#pag-info').textContent = '';
            this.querySelector('#pag-controls').innerHTML = '';
            return;
        }

        tbody.innerHTML = page.map(s => `<tr>
  <td><span class="date-text">${this._fmtDate(s.dateOfSale)}</span></td>
  <td><span class="order-id">${this._esc(s.secureOrderId || s.wixOrderNumber || '—')}</span></td>
  <td>
    <div style="font-weight:500">${this._esc(s.customerName)}</div>
    <div style="font-size:12px;color:rgba(255,255,255,.5)">${this._esc(s.customerEmail || '')}</div>
  </td>
  <td><span class="will-badge ${s.willType}">${s.willType === 'single' ? 'Single' : s.willType === 'mirror' ? 'Mirror' : 'Both'}</span></td>
  <td><span class="sp-name">${this._esc(s.salespersonName)}</span></td>
  <td>
    ${s.introducerName
        ? `<span class="introducer-name">${this._esc(s.introducerName)}</span>`
        : `<span class="no-introducer">None</span>`}
  </td>
  <td><span class="amt sp">${this._fmt(s.spCommission)}</span></td>
  <td><span class="amt ${s.introducerCommission > 0 ? 'intro' : 'muted'}">${this._fmt(s.introducerCommission)}</span></td>
  <td>
    <button class="dot-btn" data-spid="${this._esc(s.salespersonId)}" data-spname="${this._esc(s.salespersonName)}">
      <svg width="14" height="14" fill="currentColor" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>
    </button>
  </td>
</tr>`).join('');

        this.querySelectorAll('.dot-btn').forEach(btn => {
            btn.addEventListener('click', () => this._openDrawer(btn.dataset.spid, btn.dataset.spname));
        });

        const totalSP    = this._filtered.reduce((a, s) => a + (s.spCommission || 0), 0);
        const totalIntro = this._filtered.reduce((a, s) => a + (s.introducerCommission || 0), 0);

        tfoot.innerHTML = `<tr class="summary-row">
  <td colspan="5" class="label">Totals for filtered view</td>
  <td></td>
  <td class="accent">${this._fmt(totalSP)}</td>
  <td class="purple">${this._fmt(totalIntro)}</td>
  <td></td>
</tr>`;

        this.querySelector('#pag-info').textContent = `${start+1}–${end} of ${total}`;
        this._renderPageControls(totalPages);
    }

    _renderPageControls(totalPages) {
        const ctrl = this.querySelector('#pag-controls');
        if (totalPages <= 1) { ctrl.innerHTML = ''; return; }
        const pages = this._getPageNumbers(this._page, totalPages);
        let html = `<button class="page-btn" id="prev-btn" ${this._page===1?'disabled':''}>
  <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
</button>`;
        pages.forEach(p => { html += p === '…' ? `<span class="page-ellipsis">…</span>` : `<button class="page-btn ${p===this._page?'active':''}" data-page="${p}">${p}</button>`; });
        html += `<button class="page-btn" id="next-btn" ${this._page===totalPages?'disabled':''}>
  <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
</button>`;
        ctrl.innerHTML = html;
        ctrl.querySelector('#prev-btn')?.addEventListener('click', () => this._goToPage(this._page - 1));
        ctrl.querySelector('#next-btn')?.addEventListener('click', () => this._goToPage(this._page + 1));
        ctrl.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => this._goToPage(parseInt(btn.dataset.page))));
    }

    _getPageNumbers(current, total) {
        if (total <= 7) return Array.from({length:total}, (_,i) => i+1);
        if (current <= 4) return [1,2,3,4,5,'…',total];
        if (current >= total-3) return [1,'…',total-4,total-3,total-2,total-1,total];
        return [1,'…',current-1,current,current+1,'…',total];
    }

    _goToPage(p) {
        const totalPages = Math.ceil(this._filtered.length / this._perPage);
        if (p < 1 || p > totalPages) return;
        this._page = p;
        this._renderTable();
    }

    _updateStats() {
        this.querySelector('#s-total').textContent         = this._sales.length;
        this.querySelector('#s-filtered').textContent      = this._filtered.length;
        this.querySelector('#s-single').textContent        = this._filtered.filter(s => s.willType === 'single').length;
        this.querySelector('#s-mirror').textContent        = this._filtered.filter(s => s.willType === 'mirror').length;
        const totalSP    = this._filtered.reduce((a, s) => a + (s.spCommission || 0), 0);
        const totalIntro = this._filtered.reduce((a, s) => a + (s.introducerCommission || 0), 0);
        this.querySelector('#s-sp-commission').textContent    = this._fmt(totalSP);
        this.querySelector('#s-intro-commission').textContent = this._fmt(totalIntro);
    }

    _openDrawer(spId, spName) {
        const all          = this._sales.filter(s => s.salespersonId === spId);
        const totalSales   = all.length;
        const totalSpComm  = all.reduce((a, s) => a + (s.spCommission || 0), 0);
        const totalIntro   = all.reduce((a, s) => a + (s.introducerCommission || 0), 0);
        const totalWills   = all.reduce((a, s) => a + (s.willProductsTotal || 0), 0);
        const singleCount  = all.filter(s => s.willType === 'single').length;
        const mirrorCount  = all.filter(s => s.willType === 'mirror').length;
        const bothCount    = all.filter(s => s.willType === 'both').length;
        const avgComm      = totalSales > 0 ? totalSpComm / totalSales : 0;
        const sorted       = [...all].sort((a, b) => new Date(b.dateOfSale) - new Date(a.dateOfSale));
        const recent       = sorted.slice(0, 5);
        const firstSale    = sorted.length ? this._fmtDate(sorted[sorted.length-1].dateOfSale) : '—';
        const latestSale   = sorted.length ? this._fmtDate(sorted[0].dateOfSale) : '—';

        // Unique introducers for this SP
        const introducers = [...new Set(all.map(s => s.introducerName).filter(Boolean))];

        this.querySelector('#drawer-inner').innerHTML = `
<div class="drawer-avatar">${this._initials(spName)}</div>
<div class="drawer-name">${this._esc(spName)}<span>.</span></div>
<div class="drawer-company">${introducers.length ? `Introducers: ${introducers.map(i => this._esc(i)).join(', ')}` : 'No introducers'}</div>

<div class="d-stats">
  <div class="d-stat"><div class="d-stat-label">Total sales</div><div class="d-stat-value">${totalSales}</div></div>
  <div class="d-stat"><div class="d-stat-label">SP commission</div><div class="d-stat-value accent">${this._fmt(totalSpComm)}</div></div>
  <div class="d-stat"><div class="d-stat-label">Introducer fees</div><div class="d-stat-value purple">${this._fmt(totalIntro)}</div></div>
  <div class="d-stat"><div class="d-stat-label">Avg SP commission</div><div class="d-stat-value accent">${this._fmt(avgComm)}</div></div>
</div>

<div class="d-section">
  <div class="d-section-title">Will breakdown</div>
  <div class="badge-wrap">
    ${singleCount > 0 ? `<span class="chip single">Single × ${singleCount}</span>` : ''}
    ${mirrorCount > 0 ? `<span class="chip mirror">Mirror × ${mirrorCount}</span>` : ''}
    ${bothCount   > 0 ? `<span class="chip both">Both × ${bothCount}</span>`       : ''}
    ${totalSales  === 0 ? '<span style="font-size:13px;color:rgba(255,255,255,.4)">No sales yet</span>' : ''}
  </div>
</div>

<div class="d-section">
  <div class="d-section-title">Overview</div>
  <div class="d-row"><span class="d-row-label">Total will products value</span><span class="d-row-value">${this._fmt(totalWills)}</span></div>
  <div class="d-row"><span class="d-row-label">First sale</span><span class="d-row-value">${firstSale}</span></div>
  <div class="d-row"><span class="d-row-label">Latest sale</span><span class="d-row-value">${latestSale}</span></div>
</div>

${recent.length > 0 ? `
<div class="d-section">
  <div class="d-section-title">Recent sales</div>
  ${recent.map(s => `
  <div class="r-sale">
    <div>
      <div class="r-sale-customer">${this._esc(s.customerName)}</div>
      <div class="r-sale-date">${this._fmtDate(s.dateOfSale)}${s.introducerName ? ` · ${this._esc(s.introducerName)}` : ''}</div>
    </div>
    <div style="text-align:right">
      <div class="r-sale-commission">${this._fmt(s.spCommission)}</div>
      <div class="r-sale-type">${s.willType}</div>
    </div>
  </div>`).join('')}
</div>` : ''}`;

        this.querySelector('#drawer-overlay').classList.add('open');
        this.querySelector('#sp-drawer').classList.add('open');
    }

    _closeDrawer() {
        this.querySelector('#drawer-overlay').classList.remove('open');
        this.querySelector('#sp-drawer').classList.remove('open');
    }

    _exportCSV() {
        const headers = ['Date','Order ID','Wix Order','Customer','Email','Will Type','Will Products Total','Wix Fee Deducted','Salesperson','SP Commission','Introducer','Introducer Fee'];
        const rows = this._filtered.map(s => [
            this._fmtDate(s.dateOfSale),
            s.secureOrderId   || '',
            s.wixOrderNumber  || '',
            s.customerName    || '',
            s.customerEmail   || '',
            s.willType        || '',
            (s.willProductsTotal   || 0).toFixed(2),
            (s.wixFeeDeducted      || 0).toFixed(2),
            s.salespersonName || '',
            (s.spCommission        || 0).toFixed(2),
            s.introducerName  || '',
            (s.introducerCommission || 0).toFixed(2)
        ]);
        const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], {type:'text/csv'});
        const url  = URL.createObjectURL(blob);
        const a    = this.ownerDocument.createElement('a');
        a.href = url;
        a.download = `orbital-wills-tagged-sales-${new Date().toISOString().split('T')[0]}.csv`;
        this.ownerDocument.body.appendChild(a);
        a.click();
        this.ownerDocument.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    _startStars() {
        const canvas = this.querySelector('#ce-stars');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        let stars = [];
        const resize = () => { canvas.width = this.offsetWidth || 1200; canvas.height = this.offsetHeight || 800; };
        const init   = () => { stars = []; for (let i = 0; i < 180; i++) stars.push({ x:Math.random()*canvas.width, y:Math.random()*canvas.height, r:Math.random()*1.1+0.2, o:Math.random()*0.55+0.1, s:Math.random()*0.5+0.2 }); };
        const draw   = () => { ctx.clearRect(0,0,canvas.width,canvas.height); const now=Date.now()/1000; stars.forEach(s=>{ const p=s.o*(0.65+0.35*Math.sin(now*s.s+s.x*0.01)); ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fillStyle=`rgba(255,255,255,${p})`; ctx.fill(); }); requestAnimationFrame(draw); };
        resize(); init(); draw();
        this.ownerDocument.defaultView.addEventListener('resize', () => { resize(); init(); });
    }
}

customElements.define('tagged-sales-dashboard', TaggedSalesDashboard);