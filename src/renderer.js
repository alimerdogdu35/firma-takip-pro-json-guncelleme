const state = {
  tab: 'Tümü',
  q: '',
  city: '',
  district: '',
  websiteFilter: '',
  activeDatasetId: null,
  datasets: [],
  companies: [],
  stats: {},
  filterOptions: { cities: [], districts: [] },
  selectedId: null
};

const els = {
  datasetSelect: document.getElementById('datasetSelect'),
  importBtn: document.getElementById('importBtn'),
  appendImportBtn: document.getElementById('appendImportBtn'),
  clearAllDataBtn: document.getElementById('clearAllDataBtn'),
  backupBtn: document.getElementById('backupBtn'),
  tabs: document.getElementById('tabs'),
  statsGrid: document.getElementById('statsGrid'),
  tableBody: document.getElementById('tableBody'),
  detailSummary: document.getElementById('detailSummary'),
  selectedBadge: document.getElementById('selectedBadge'),
  searchInput: document.getElementById('searchInput'),
  citySelect: document.getElementById('citySelect'),
  districtSelect: document.getElementById('districtSelect'),
  websiteSelect: document.getElementById('websiteSelect'),
  statusSelect: document.getElementById('statusSelect'),
  meetingInput: document.getElementById('meetingInput'),
  noteInput: document.getElementById('noteInput'),
  historyInput: document.getElementById('historyInput'),
  saveBtn: document.getElementById('saveBtn'),
  deleteBtn: document.getElementById('deleteBtn'),
  clearFiltersBtn: document.getElementById('clearFiltersBtn'),
  openWebsiteBtn: document.getElementById('openWebsiteBtn'),
  toast: document.getElementById('toast')
};

let searchTimer = null;

function showToast(message, type = 'success') {
  els.toast.textContent = message;
  els.toast.className = `toast ${type}`;
  setTimeout(() => {
    els.toast.className = 'toast hidden';
  }, 2600);
}

function statusClass(status) {
  if (status === 'İlgileniyor') return 'status-ilgileniyor';
  if (status === 'Reddedildi') return 'status-reddedildi';
  if (status === 'Toplantı planlandı') return 'status-toplanti';
  return 'status-yeni';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fillSelect(selectEl, values, currentValue, placeholder = 'Tümü') {
  selectEl.innerHTML = `<option value="">${placeholder}</option>` + values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
  selectEl.value = currentValue || '';
}

function resetFilters() {
  state.tab = 'Tümü';
  state.q = '';
  state.city = '';
  state.district = '';
  state.websiteFilter = '';
  state.selectedId = null;
  els.searchInput.value = '';
  els.websiteSelect.value = '';
}

function renderDatasetSelect() {
  if (!els.datasetSelect) return;
  if (!state.datasets.length) {
    els.datasetSelect.innerHTML = '<option value="">JSON listesi yok</option>';
    els.datasetSelect.value = '';
    return;
  }
  els.datasetSelect.innerHTML = state.datasets.map(dataset => {
    const label = `${dataset.name} (${dataset.count})`;
    return `<option value="${escapeHtml(dataset.id)}">${escapeHtml(label)}</option>`;
  }).join('');
  els.datasetSelect.value = state.activeDatasetId || state.datasets[0]?.id || '';
}

function renderTabs() {
  const tabs = ['Tümü', 'Yeni', 'İlgileniyor', 'Reddedildi', 'Toplantı planlandı'];
  els.tabs.innerHTML = tabs.map(tab => `
    <button class="tab ${state.tab === tab ? 'active' : ''}" data-tab="${tab}">${tab}</button>
  `).join('');
}

function renderStats() {
  const keys = ['Tümü', 'Yeni', 'İlgileniyor', 'Reddedildi', 'Toplantı planlandı'];
  els.statsGrid.innerHTML = keys.map(key => `
    <div class="stat-card">
      <div class="label">${key}</div>
      <div class="value">${state.stats[key] ?? 0}</div>
    </div>
  `).join('');
}

function renderTable() {
  if (!state.datasets.length) {
    els.tableBody.innerHTML = `
      <tr>
        <td colspan="10" style="text-align:center; color:#9db0cb; height: 450px; vertical-align: middle;">
          <div style="padding: 28px;">
            Henüz JSON listesi yok. Üstten <strong>Yeni JSON Yükle</strong> butonuyla veri ekleyin.
          </div>
        </td>
      </tr>`;
    return;
  }

  if (!state.companies.length) {
    els.tableBody.innerHTML = `
      <tr>
        <td colspan="10" style="text-align:center; color:#9db0cb; height: 450px; vertical-align: middle;">
          <div style="padding: 28px;">Bu filtrelere uygun kayıt bulunamadı.</div>
        </td>
      </tr>`;
    return;
  }

  els.tableBody.innerHTML = state.companies.map(company => `
    <tr data-id="${company.id}" class="${state.selectedId === company.id ? 'selected' : ''}">
      <td>${company.id}</td>
      <td>${escapeHtml(company.companyName)}</td>
      <td>${escapeHtml(company.city || '-')}</td>
      <td>${escapeHtml(company.district || '-')}</td>
      <td>${escapeHtml(company.phone || '-')}</td>
      <td>${company.website ? `<span class="link-button" data-open-website="${company.id}">Siteyi Aç</span>` : '-'}</td>
      <td><span class="status-pill ${company.hasWebsite ? 'status-ilgileniyor' : 'status-reddedildi'}">${company.hasWebsite ? 'Var' : 'Yok'}</span></td>
      <td>${escapeHtml(company.address || '-')}</td>
      <td>
        <select class="status-select" data-status-id="${company.id}">
          ${['Yeni', 'İlgileniyor', 'Reddedildi', 'Toplantı planlandı'].map(status => `<option value="${status}" ${company.status === status ? 'selected' : ''}>${status}</option>`).join('')}
        </select>
      </td>
      <td>${escapeHtml(company.meetingDate || '-')}</td>
    </tr>
  `).join('');
}

function renderDetail() {
  const company = state.companies.find(c => c.id === state.selectedId);
  if (!company) {
    els.selectedBadge.textContent = 'Kayıt seçilmedi';
    els.selectedBadge.className = 'badge muted';
    els.detailSummary.textContent = 'Bir kayıt seçildiğinde detaylar burada görünür.';
    els.detailSummary.classList.add('empty');
    els.statusSelect.value = 'Yeni';
    els.meetingInput.value = '';
    els.noteInput.value = '';
    els.historyInput.value = '';
    return;
  }

  els.selectedBadge.textContent = `ID ${company.id}`;
  els.selectedBadge.className = `badge active ${statusClass(company.status)}`;
  els.detailSummary.classList.remove('empty');
  els.detailSummary.textContent = [
    `İşletme Adı: ${company.companyName || '-'}`,
    `İl / İlçe: ${company.city || '-'} / ${company.district || '-'}`,
    `Telefon: ${company.phone || '-'}`,
    `Website: ${company.website || '-'}`,
    `Website Durumu: ${company.hasWebsite ? 'Var' : 'Yok'}`,
    `Adres: ${company.address || '-'}`,
    `Durum: ${company.status || '-'}`,
    `Görüşme Tarihi: ${company.meetingDate || '-'}`
  ].join('\n');

  els.statusSelect.value = company.status || 'Yeni';
  els.meetingInput.value = company.meetingDate ? company.meetingDate.replace(' ', 'T') : '';
  els.noteInput.value = company.note || '';
  els.historyInput.value = company.callHistory || '';
}

async function loadState(keepSelection = true) {
  const prevId = keepSelection ? state.selectedId : null;
  const payload = await window.electronAPI.getState({
    tab: state.tab,
    q: state.q,
    city: state.city,
    district: state.district,
    websiteFilter: state.websiteFilter
  });

  state.activeDatasetId = payload.activeDatasetId;
  state.datasets = payload.datasets || [];
  state.companies = payload.companies || [];
  state.stats = payload.stats || {};
  state.filterOptions = payload.filterOptions || { cities: [], districts: [] };

  renderDatasetSelect();
  fillSelect(els.citySelect, state.filterOptions.cities, state.city, 'Tüm iller');
  fillSelect(els.districtSelect, state.filterOptions.districts, state.district, 'Tüm ilçeler');

  renderTabs();
  renderStats();

  if (prevId && state.companies.some(c => c.id === prevId)) {
    state.selectedId = prevId;
  } else if (!state.companies.some(c => c.id === state.selectedId)) {
    state.selectedId = null;
  }

  renderTable();
  renderDetail();
}

function selectRow(id) {
  state.selectedId = id;
  renderTable();
  renderDetail();
}

async function saveCurrentDetail() {
  if (!state.selectedId) {
    showToast('Önce bir kayıt seçin.', 'error');
    return;
  }

  try {
    await window.electronAPI.updateCompany({
      id: state.selectedId,
      status: els.statusSelect.value,
      meetingDate: els.meetingInput.value,
      note: els.noteInput.value,
      callHistory: els.historyInput.value
    });
    await loadState(true);
    showToast('Kayıt güncellendi.');
  } catch (error) {
    showToast(error.message || 'Kayıt güncellenemedi.', 'error');
  }
}

async function quickSetStatus(status) {
  if (!state.selectedId) {
    showToast('Önce bir kayıt seçin.', 'error');
    return;
  }
  try {
    await window.electronAPI.updateCompany({
      id: state.selectedId,
      status,
      meetingDate: els.meetingInput.value,
      note: els.noteInput.value,
      callHistory: els.historyInput.value
    });
    await loadState(true);
    showToast(`Durum değiştirildi: ${status}`);
  } catch (error) {
    showToast(error.message || 'Durum değiştirilemedi.', 'error');
  }
}

async function importJson(mode) {
  try {
    const result = await window.electronAPI.importJson({ mode });
    if (result?.canceled) return;
    resetFilters();
    await loadState(false);
    const label = mode === 'append' ? 'Aktif listeye eklendi' : 'Yeni JSON listesi oluşturuldu';
    showToast(`${label}: ${result.inserted} kayıt | Atlanan: ${result.skipped}`);
  } catch (error) {
    showToast(error.message || 'JSON yüklenemedi.', 'error');
  }
}

function bindEvents() {
  els.datasetSelect.addEventListener('change', async () => {
    if (!els.datasetSelect.value) return;
    try {
      await window.electronAPI.selectDataset(els.datasetSelect.value);
      resetFilters();
      await loadState(false);
      showToast('JSON listesi değiştirildi.');
    } catch (error) {
      showToast(error.message || 'JSON listesi değiştirilemedi.', 'error');
    }
  });

  els.tabs.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-tab]');
    if (!btn) return;
    state.tab = btn.dataset.tab;
    state.city = '';
    state.district = '';
    state.websiteFilter = '';
    state.q = '';
    els.searchInput.value = '';
    els.websiteSelect.value = '';
    await loadState(false);
  });

  els.searchInput.addEventListener('input', () => {
    state.q = els.searchInput.value.trim();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadState(false), 220);
  });

  els.citySelect.addEventListener('change', async () => {
    state.city = els.citySelect.value;
    await loadState(false);
  });

  els.districtSelect.addEventListener('change', async () => {
    state.district = els.districtSelect.value;
    await loadState(false);
  });

  els.websiteSelect.addEventListener('change', async () => {
    state.websiteFilter = els.websiteSelect.value;
    await loadState(false);
  });

  els.clearFiltersBtn.addEventListener('click', async () => {
    state.q = '';
    state.city = '';
    state.district = '';
    state.websiteFilter = '';
    els.searchInput.value = '';
    els.websiteSelect.value = '';
    await loadState(false);
  });

  els.importBtn.addEventListener('click', () => importJson('new'));
  els.appendImportBtn.addEventListener('click', () => importJson('append'));

  els.clearAllDataBtn.addEventListener('click', async () => {
    const ok = confirm('Tüm JSON listeleri ve içindeki kayıtlar silinecek. Emin misin?');
    if (!ok) return;
    try {
      await window.electronAPI.clearAllData();
      resetFilters();
      await loadState(false);
      showToast('Tüm JSON verileri temizlendi.');
    } catch (error) {
      showToast(error.message || 'Veriler temizlenemedi.', 'error');
    }
  });

  els.backupBtn.addEventListener('click', async () => {
    try {
      const result = await window.electronAPI.exportBackup();
      if (result?.canceled) return;
      showToast('Yedek kaydedildi.');
    } catch (error) {
      showToast(error.message || 'Yedek alınamadı.', 'error');
    }
  });

  els.tableBody.addEventListener('click', async (event) => {
    const websiteBtn = event.target.closest('[data-open-website]');
    if (websiteBtn) {
      event.stopPropagation();
      const company = state.companies.find(c => c.id === Number(websiteBtn.dataset.openWebsite));
      if (company?.website) {
        try {
          await window.electronAPI.openWebsite(company.website);
        } catch (error) {
          showToast(error.message || 'Website açılamadı.', 'error');
        }
      }
      return;
    }

    const row = event.target.closest('tr[data-id]');
    if (!row) return;
    selectRow(Number(row.dataset.id));
  });

  els.tableBody.addEventListener('change', async (event) => {
    const select = event.target.closest('[data-status-id]');
    if (!select) return;
    const id = Number(select.dataset.statusId);
    const company = state.companies.find(c => c.id === id);
    if (!company) return;

    try {
      await window.electronAPI.updateCompany({
        id,
        status: select.value,
        meetingDate: company.meetingDate || '',
        note: company.note || '',
        callHistory: company.callHistory || ''
      });
      state.selectedId = id;
      await loadState(true);
      showToast('Durum güncellendi.');
    } catch (error) {
      showToast(error.message || 'Durum güncellenemedi.', 'error');
      await loadState(true);
    }
  });

  document.querySelectorAll('[data-quick-status]').forEach(btn => {
    btn.addEventListener('click', () => quickSetStatus(btn.dataset.quickStatus));
  });

  els.saveBtn.addEventListener('click', saveCurrentDetail);

  els.openWebsiteBtn.addEventListener('click', async () => {
    if (!state.selectedId) {
      showToast('Önce bir kayıt seçin.', 'error');
      return;
    }
    const company = state.companies.find(c => c.id === state.selectedId);
    if (!company?.website) {
      showToast('Seçili kayıtta website yok.', 'error');
      return;
    }
    try {
      await window.electronAPI.openWebsite(company.website);
    } catch (error) {
      showToast(error.message || 'Website açılamadı.', 'error');
    }
  });

  els.deleteBtn.addEventListener('click', async () => {
    if (!state.selectedId) {
      showToast('Önce bir kayıt seçin.', 'error');
      return;
    }
    const ok = confirm('Seçili kaydı silmek istediğine emin misin?');
    if (!ok) return;
    try {
      await window.electronAPI.deleteCompany(state.selectedId);
      state.selectedId = null;
      await loadState(false);
      showToast('Kayıt silindi.');
    } catch (error) {
      showToast(error.message || 'Kayıt silinemedi.', 'error');
    }
  });
}

bindEvents();
loadState(false);
