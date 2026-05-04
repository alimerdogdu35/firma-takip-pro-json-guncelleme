const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const APP_DIR = path.join(app.getPath('userData'));
const DATA_FILE = path.join(APP_DIR, 'companies.json');

function nowIso() {
  return new Date().toISOString();
}

function makeId(prefix = 'dataset') {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
}

function createEmptyDb() {
  return { activeDatasetId: null, datasets: [] };
}

function ensureDataFile() {
  if (!fs.existsSync(APP_DIR)) fs.mkdirSync(APP_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(createEmptyDb(), null, 2), 'utf-8');
  }
}

function normalizeDataset(dataset, fallbackIndex = 1) {
  const companies = Array.isArray(dataset?.companies) ? dataset.companies : [];
  const maxId = companies.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
  return {
    id: dataset?.id || makeId('dataset'),
    name: dataset?.name || `JSON Listesi ${fallbackIndex}`,
    fileName: dataset?.fileName || '',
    createdAt: dataset?.createdAt || nowIso(),
    updatedAt: dataset?.updatedAt || nowIso(),
    lastId: Number(dataset?.lastId) || maxId || 0,
    companies
  };
}

function migrateDb(parsed) {
  if (!parsed || typeof parsed !== 'object') return createEmptyDb();

  if (Array.isArray(parsed.datasets)) {
    const datasets = parsed.datasets.map((dataset, index) => normalizeDataset(dataset, index + 1));
    const activeDatasetId = datasets.some(d => d.id === parsed.activeDatasetId)
      ? parsed.activeDatasetId
      : (datasets[0]?.id || null);
    return { activeDatasetId, datasets };
  }

  if (Array.isArray(parsed.companies)) {
    const legacyDataset = normalizeDataset({
      id: makeId('legacy'),
      name: 'Eski Kayıtlar',
      fileName: 'companies.json',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      lastId: parsed.lastId,
      companies: parsed.companies
    });
    return { activeDatasetId: legacyDataset.id, datasets: legacyDataset.companies.length ? [legacyDataset] : [] };
  }

  return createEmptyDb();
}

function readDb() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return migrateDb(JSON.parse(raw));
  } catch {
    return createEmptyDb();
  }
}

function writeDb(db) {
  ensureDataFile();
  const normalized = migrateDb(db);
  fs.writeFileSync(DATA_FILE, JSON.stringify(normalized, null, 2), 'utf-8');
}

function getActiveDataset(db) {
  if (!db.datasets.length) return null;
  let dataset = db.datasets.find(d => d.id === db.activeDatasetId);
  if (!dataset) {
    dataset = db.datasets[0];
    db.activeDatasetId = dataset.id;
  }
  return dataset;
}

function getDatasetSummary(db) {
  return db.datasets.map(dataset => ({
    id: dataset.id,
    name: dataset.name,
    fileName: dataset.fileName,
    count: dataset.companies.length,
    createdAt: dataset.createdAt,
    updatedAt: dataset.updatedAt
  }));
}

function normalizeText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function normalizePhone(value) {
  return normalizeText(value).replace(/\s+/g, ' ');
}

function normalizeWebsite(value) {
  const website = normalizeText(value);
  if (!website) return '';
  if (/^https?:\/\//i.test(website)) return website;
  return `https://${website}`;
}

function parseWebsiteFlag(flag, website) {
  const raw = normalizeText(flag).toLowerCase();
  if (['evet', 'var', 'yes', 'true', '1'].includes(raw)) return true;
  if (['hayır', 'hayir', 'yok', 'no', 'false', '0'].includes(raw)) return false;
  return Boolean(normalizeText(website));
}

function normalizeDate(value) {
  if (!value) return '';
  if (String(value).includes('T')) return String(value).replace('T', ' ');
  return value;
}

function mapRecord(item) {
  const website = normalizeWebsite(item.website || '');
  return {
    companyName: normalizeText(item.isletme_adi || item.firma_ismi || item.company_name || item.name || 'İsimsiz Firma'),
    phone: normalizePhone(item.telefon || item.phone || ''),
    website,
    hasWebsite: parseWebsiteFlag(item.website_var_mi, website),
    city: normalizeText(item.il),
    district: normalizeText(item.ilce),
    address: normalizeText(item.adres),
    placeId: normalizeText(item.place_id),
    sourceQuery: normalizeText(Array.isArray(item.kaynak_sorgular) ? item.kaynak_sorgular.join(', ') : item.kaynak_sorgular),
    status: 'Yeni',
    note: '',
    callHistory: '',
    meetingDate: '',
    createdAt: nowIso(),
    updatedAt: nowIso()
  };
}

function extractRecords(payload) {
  if (Array.isArray(payload)) return payload.filter(x => x && typeof x === 'object');
  if (payload && typeof payload === 'object') {
    const keys = ['results', 'data', 'items', 'companies', 'firmalar', 'records', 'places', 'businesses', 'list'];
    for (const key of keys) {
      if (Array.isArray(payload[key])) return payload[key].filter(x => x && typeof x === 'object');
    }
    if (['isletme_adi', 'firma_ismi', 'telefon', 'adres', 'place_id'].some(k => k in payload)) return [payload];
    for (const value of Object.values(payload)) {
      if (Array.isArray(value)) {
        const dictItems = value.filter(x => x && typeof x === 'object');
        if (dictItems.length) return dictItems;
      }
    }
  }
  return [];
}

function isDuplicate(existing, candidate) {
  if (candidate.placeId && existing.placeId && candidate.placeId === existing.placeId) return true;
  return (
    normalizeText(existing.companyName).toLowerCase() === normalizeText(candidate.companyName).toLowerCase() &&
    normalizeText(existing.phone) === normalizeText(candidate.phone)
  );
}

function computeStats(companies) {
  return {
    'Tümü': companies.length,
    'Yeni': companies.filter(c => c.status === 'Yeni').length,
    'İlgileniyor': companies.filter(c => c.status === 'İlgileniyor').length,
    'Reddedildi': companies.filter(c => c.status === 'Reddedildi').length,
    'Toplantı planlandı': companies.filter(c => c.status === 'Toplantı planlandı').length
  };
}

function filterCompanies(companies, filters = {}) {
  const q = normalizeText(filters.q).toLowerCase();
  return companies.filter(company => {
    if (filters.tab && filters.tab !== 'Tümü' && company.status !== filters.tab) return false;
    if (filters.city && company.city !== filters.city) return false;
    if (filters.district && company.district !== filters.district) return false;
    if (filters.websiteFilter === 'Var' && !company.hasWebsite) return false;
    if (filters.websiteFilter === 'Yok' && company.hasWebsite) return false;
    if (q) {
      const haystack = [
        company.companyName,
        company.phone,
        company.website,
        company.address,
        company.city,
        company.district,
        company.note,
        company.callHistory
      ].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function getFilterOptions(companies, tab) {
  const scoped = tab && tab !== 'Tümü' ? companies.filter(c => c.status === tab) : companies;
  const cities = [...new Set(scoped.map(c => c.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  const districts = [...new Set(scoped.map(c => c.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  return { cities, districts };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1280,
    minHeight: 760,
    backgroundColor: '#081120',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  ensureDataFile();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('app:get-state', async (_, filters = {}) => {
  const db = readDb();
  const dataset = getActiveDataset(db);
  if (!dataset) {
    return {
      activeDatasetId: null,
      datasets: [],
      companies: [],
      stats: computeStats([]),
      filterOptions: getFilterOptions([], filters.tab || 'Tümü')
    };
  }

  writeDb(db);
  return {
    activeDatasetId: db.activeDatasetId,
    datasets: getDatasetSummary(db),
    companies: filterCompanies(dataset.companies, filters),
    stats: computeStats(dataset.companies),
    filterOptions: getFilterOptions(dataset.companies, filters.tab || 'Tümü')
  };
});

ipcMain.handle('app:select-dataset', async (_, datasetId) => {
  const db = readDb();
  if (!db.datasets.some(dataset => dataset.id === datasetId)) throw new Error('JSON listesi bulunamadı.');
  db.activeDatasetId = datasetId;
  writeDb(db);
  return { ok: true };
});

ipcMain.handle('app:clear-all-data', async () => {
  writeDb(createEmptyDb());
  return { ok: true };
});

ipcMain.handle('app:import-json', async (_, options = {}) => {
  const mode = options.mode === 'append' ? 'append' : 'new';
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'JSON Dosyası Seç',
    properties: ['openFile'],
    filters: [{ name: 'JSON Files', extensions: ['json'] }]
  });

  if (canceled || !filePaths.length) return { ok: false, canceled: true };

  const filePath = filePaths[0];
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  if (!raw) throw new Error('Seçilen JSON dosyası boş.');

  const payload = JSON.parse(raw);
  const records = extractRecords(payload);
  if (!records.length) throw new Error('JSON içinden uygun kayıt bulunamadı.');

  const db = readDb();
  let dataset = null;

  if (mode === 'append') {
    dataset = getActiveDataset(db);
    if (!dataset) {
      dataset = normalizeDataset({
        id: makeId('dataset'),
        name: path.basename(filePath, path.extname(filePath)),
        fileName: path.basename(filePath),
        companies: []
      });
      db.datasets.push(dataset);
      db.activeDatasetId = dataset.id;
    }
  } else {
    dataset = normalizeDataset({
      id: makeId('dataset'),
      name: path.basename(filePath, path.extname(filePath)),
      fileName: path.basename(filePath),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      lastId: 0,
      companies: []
    });
    db.datasets.push(dataset);
    db.activeDatasetId = dataset.id;
  }

  let inserted = 0;
  let skipped = 0;

  for (const item of records) {
    const candidate = mapRecord(item);
    if (!candidate.companyName) {
      skipped += 1;
      continue;
    }
    if (dataset.companies.some(existing => isDuplicate(existing, candidate))) {
      skipped += 1;
      continue;
    }
    dataset.lastId += 1;
    dataset.companies.push({ id: dataset.lastId, ...candidate });
    inserted += 1;
  }

  dataset.updatedAt = nowIso();
  writeDb(db);
  return { ok: true, inserted, skipped, mode, datasetId: dataset.id, datasetName: dataset.name };
});

ipcMain.handle('app:update-company', async (_, payload) => {
  const db = readDb();
  const dataset = getActiveDataset(db);
  if (!dataset) throw new Error('Aktif JSON listesi bulunamadı.');
  const target = dataset.companies.find(c => c.id === payload.id);
  if (!target) throw new Error('Kayıt bulunamadı.');

  if (payload.status) target.status = payload.status;
  if (payload.note !== undefined) target.note = normalizeText(payload.note);
  if (payload.callHistory !== undefined) target.callHistory = normalizeText(payload.callHistory);
  if (payload.meetingDate !== undefined) target.meetingDate = normalizeDate(payload.meetingDate);
  target.updatedAt = nowIso();
  dataset.updatedAt = nowIso();
  writeDb(db);
  return { ok: true };
});

ipcMain.handle('app:delete-company', async (_, id) => {
  const db = readDb();
  const dataset = getActiveDataset(db);
  if (!dataset) throw new Error('Aktif JSON listesi bulunamadı.');
  dataset.companies = dataset.companies.filter(c => c.id !== id);
  dataset.updatedAt = nowIso();
  writeDb(db);
  return { ok: true };
});

ipcMain.handle('app:open-website', async (_, website) => {
  if (!website) throw new Error('Website bulunmuyor.');
  await shell.openExternal(website);
  return { ok: true };
});

ipcMain.handle('app:export-backup', async () => {
  const db = readDb();
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Yedek Kaydet',
    defaultPath: path.join(os.homedir(), 'firma-takip-yedek.json'),
    filters: [{ name: 'JSON Files', extensions: ['json'] }]
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  fs.writeFileSync(filePath, JSON.stringify(db, null, 2), 'utf-8');
  return { ok: true, filePath };
});
