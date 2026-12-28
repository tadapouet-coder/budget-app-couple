// ============================================================
// CONFIG
// ============================================================
const CLIENT_ID = '917136650964-63auvuts9dg4hbtqr2o7pa1171pmmrr2.apps.googleusercontent.com';
// Un classeur par exercice ; l'accès reste soumis aux droits Google du compte connecté.
const SPREADSHEETS_BY_YEAR = Object.freeze({
  2026: '1OnFInZoJLwB1PYkzUFiEMnONpgzwXRl7ysf6n3Eue-Q',
  2027: '1p53RnZYgkK964mlDli1EOAg-rWGZFn4Z2FD2KJKO0YU'
});
const AVAILABLE_YEARS = Object.keys(SPREADSHEETS_BY_YEAR).map(Number).sort((a,b)=>a-b);
function spreadsheetIdFor(year) {
  const id = SPREADSHEETS_BY_YEAR[Number(year)];
  if (!id) throw new Error('Budget ' + year + ' non configuré');
  return id;
}
function periodKey(year, mois) { return `${Number(year)}_${mois}`; }
function shiftPeriod(year, month, delta) {
  const d = new Date(Number(year), month + delta, 1);
  return SPREADSHEETS_BY_YEAR[d.getFullYear()] ? {year:d.getFullYear(), month:d.getMonth(), name:MONTHS[d.getMonth()]} : null;
}
function activeBudgetPeriod(now = new Date()) {
  let year = now.getFullYear(), month = now.getMonth();
  // Salaire de décembre 2026 reçu le 22 : cycle de janvier 2027.
  if (year === 2026 && month === 11 && now.getDate() >= 22) { year = 2027; month = 0; }
  if (year < AVAILABLE_YEARS[0]) {year=AVAILABLE_YEARS[0];month=0;}
  if (year > AVAILABLE_YEARS[AVAILABLE_YEARS.length-1]) {year=AVAILABLE_YEARS[AVAILABLE_YEARS.length-1];month=11;}
  return {year, month, name:MONTHS[month]};
}
function cacheRead(prefix, year, mois) {
  try { return JSON.parse(localStorage.getItem(prefix + periodKey(year,mois)) || 'null'); }
  catch { return null; }
}
function cacheWrite(prefix, year, mois, value) {
  try { localStorage.setItem(prefix + periodKey(year,mois),JSON.stringify(value)); } catch {}
}
const REDIRECT_URI =
  'https://tadapouet-coder.github.io/budget-app-couple/';
const SCOPES =
'openid email https://www.googleapis.com/auth/spreadsheets';
const MONTHS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Aout','Septembre','Octobre','Novembre','Décembre'];
const APP_VERSION = '2026.12.28-v26.0';
const DATA_SCHEMA_VERSION = 'budget-sheet-multi-year-v2';
let USER_MODE =
  localStorage.getItem('force_user_mode') || 'TOI';
  


const ZONES = {
  'Épargne':      { 'Revenu':{col:'A',startRow:13}, 'Dépense':{col:'A',startRow:22} },
  'Compte Perso': { 'Revenu':{col:'H',startRow:13}, 'Charge fixe':{col:'H',startRow:22}, 'Charge variable':{col:'H',startRow:36} },
  'Compte Joint': { 'Revenu':{col:'O',startRow:13}, 'Charge fixe':{col:'O',startRow:22}, 'Charge variable':{col:'O',startRow:39} },

  'Compte Perso Elodie': {
    'Revenu': { col:'X', startRow:13 },
    'Charge fixe': { col:'X', startRow:22 },
    'Charge variable': { col:'X', startRow:36 }
  }
};

const TABLES = {

'Compte Perso Elodie': {
  'Revenu': { startCol:'X', endCol:'AA', firstRow:13, lastRow:30 },
  'Charge fixe': { startCol:'X', endCol:'AA', firstRow:33, lastRow:55 },
  'Charge variable': { startCol:'X', endCol:'AA', firstRow:58, lastRow:148 }
},

  'Épargne': {
    'Revenu': { startCol:'A', endCol:'D', firstRow:13, lastRow:30 },
    'Dépense': { startCol:'A', endCol:'D', firstRow:33, lastRow:50 }
  },
  'Compte Perso': {
    'Revenu': { startCol:'H', endCol:'K', firstRow:13, lastRow:30 },
    'Charge fixe': { startCol:'H', endCol:'K', firstRow:33, lastRow:55 },
    'Charge variable': { startCol:'H', endCol:'K', firstRow:58, lastRow:148 }
  },
  'Compte Joint': {
    'Revenu': { startCol:'O', endCol:'R', firstRow:13, lastRow:30 },
    'Charge fixe': { startCol:'O', endCol:'R', firstRow:33, lastRow:55 },
    // O58:R60 = suivi budget Courses / Carburant / Autre.
    // Les vraies dépenses variables commencent à O61.
    'Charge variable': { startCol:'O', endCol:'R', firstRow:61, lastRow:148 }
  }
};


// Les premiers onglets 2026 ont une structure historique différente.
function legacyPeriod(year, mois) { return Number(year)===2026 && MONTHS.indexOf(mois)<5; }
function hasElodieAccount(year, mois) { return Number(year)!==2026 || MONTHS.indexOf(mois)>=6; }
function rowsRange(mois,year) { return `${mois}!A13:${hasElodieAccount(year,mois)?'AA':'Z'}160`; }
function tableFor(compte,type,year,mois) {
  if(compte==='Compte Perso Elodie'&&!hasElodieAccount(year,mois))return null;
  const table=TABLES[compte]?.[type];
  if(!table||!legacyPeriod(year,mois))return table||null;
  const first=MONTHS.indexOf(mois)<2;
  const bounds = type==='Revenu'?[13,19]:compte==='Épargne'?[22,33]:
    type==='Charge fixe'?(first?[22,33]:[36,148]):
    first?[compte==='Compte Joint'?39:36,148]:[22,33];
  return {...table,firstRow:bounds[0],lastRow:bounds[1]};
}
function rowType(compte,rowIndex,year=viewYear,mois=getViewMonthName()) {
  const row=rowIndex+13;
  for(const type of Object.keys(TABLES[compte]||{})){
    const t=tableFor(compte,type,year,mois);
    if(t&&row>=t.firstRow&&row<=t.lastRow)return type;
  }
  return null;
}
function assertWritablePeriod(year,mois,compte) {
  if(legacyPeriod(year,mois))throw new Error('Cet onglet historique est en lecture seule dans l’application. Modifie-le dans Google Sheets.');
  if(compte==='Compte Perso Elodie'&&!hasElodieAccount(year,mois))throw new Error('Le compte Élodie n’existait pas encore dans cet onglet.');
}

// ============================================================
// STATE
// ============================================================
let accessToken = null;
let currentCompteFilter = 'Compte Joint';
let currentChartCompte = 'Compte Joint';
let sheetData = {};
let {year:viewYear, month:viewMonth} = activeBudgetPeriod();
let navigationBusy = false;
let loadSequence = 0;
let chartSequence = 0;
let annualSequence = 0;
let settingsPeriod = null;
function isViewedPeriod(mois, year) { return Number(year) === viewYear && mois === MONTHS[viewMonth]; }
function viewRows() { return sheetData[periodKey(viewYear, getViewMonthName())]; }
function hasOpenModal() { return ['modal','modal-settings'].some(id=>document.getElementById(id).classList.contains('open')); }
function monthProgress(year, month, now=new Date()) {
  const days = new Date(year, month+1, 0).getDate();
  const diff = (year-now.getFullYear())*12 + month-now.getMonth();
  return {days, day:diff<0?days:diff>0?0:now.getDate()};
}
let chartInstance = null;
let txActionMap = {};
let editingTransaction = null;

// SETTINGS (localStorage)
function getSettings() {
  return {
    name1:       localStorage.getItem('s_name1')       || 'Yoann',
    name2:       localStorage.getItem('s_name2')       || 'Élodie',
    email2:      localStorage.getItem('s_email2')      || '',
    seuil:       parseInt(localStorage.getItem('s_seuil') || '80'),
    comparaison: localStorage.getItem('s_comparaison') || 'prev_month'
  };
}
function saveSettings(s) {
  localStorage.setItem('s_name1', s.name1);
  localStorage.setItem('s_name2', s.name2);
  localStorage.setItem('s_email2', s.email2);
  localStorage.setItem('s_seuil', s.seuil);
  localStorage.setItem('s_comparaison', s.comparaison);
}

// ============================================================
// SERVICE WORKER + NOTIFICATIONS
// ============================================================
function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => {
        console.log('SW registered');
        checkNotifPermission(reg);
      })
      .catch(e => console.log('SW error', e));
  }
}

async function checkNotifPermission(reg) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }
}

function triggerBudgetNotif(label, pct, seuil) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  new Notification('⚠️ Alerte budget', {
    body: `${label} : ${pct}% du budget atteint (seuil : ${seuil}%)`,
    icon: '/budget-pwa/icon-192.png'
  });
}

function checkBudgetAlerts(budgetData) {
  const { seuil } = getSettings();
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate();
  const pctMois = Math.round(now.getDate() / daysInMonth * 100);
  const lastAlerts = JSON.parse(localStorage.getItem('last_alerts') || '{}');
  const today = now.toISOString().split('T')[0];

  budgetData.forEach(b => {
    const depense = b.total - b.restant;
    const pct = b.total > 0 ? Math.round(depense / b.total * 100) : 0;
    const key = `${today}_${b.label}`;
    if (pct >= seuil && !lastAlerts[key]) {
      triggerBudgetNotif(b.label, pct, seuil);
      lastAlerts[key] = true;
      localStorage.setItem('last_alerts', JSON.stringify(lastAlerts));
    }
  });

  // Alerte fin de mois (J-3)
  const daysLeft = daysInMonth - now.getDate();
  const keyEOM = `${today}_eom`;
  if (daysLeft <= 3 && !lastAlerts[keyEOM]) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('📅 Fin de mois dans '+daysLeft+' jour(s)', {
        body: 'Pensez à vérifier votre budget !',
        icon: '/budget-pwa/icon-192.png'
      });
    }
    lastAlerts[keyEOM] = true;
    localStorage.setItem('last_alerts', JSON.stringify(lastAlerts));
  }
}

// ============================================================
// AUTH
// ============================================================
function login() {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'token',
    scope: SCOPES,
    prompt: 'select_account'
  });

  window.location.href =
    'https://accounts.google.com/o/oauth2/v2/auth?' + params;
}

function checkAuth() {
  // iOS peut rouvrir une PWA OAuth avec le fragment placé dans
  // location.hash ou, selon le contexte standalone, dans location.href.
  // On récupère donc le fragment depuis l'URL complète en secours.
  const rawHash = window.location.hash || (window.location.href.includes('#') ? '#' + window.location.href.split('#').slice(1).join('#') : '');
  const hash = new URLSearchParams(rawHash.replace(/^#/, ''));
  const token = hash.get('access_token');
  if (token) {
    accessToken = token;
    // fetchUserEmail(accessToken);
    history.replaceState(null, '', window.location.pathname);
    localStorage.setItem('gtoken_expiry', Date.now() + 3500 * 1000);
    localStorage.setItem('gtoken', token);
    showApp(); return;
  }
  const stored = localStorage.getItem('gtoken');
  const expiry = parseInt(localStorage.getItem('gtoken_expiry') || '0');
  if (stored && Date.now() < expiry) { accessToken = stored; showApp(); return; }
  showAuthScreen();
}

function refreshToken() {
  showToast('🔄 Session expirée, reconnexion...', 3000);
  localStorage.removeItem('gtoken');
  localStorage.removeItem('gtoken_expiry');
  setTimeout(() => {
    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'token',
      scope: SCOPES,
      prompt: 'select_account'
    });
    window.location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
  }, 1500);
}

function logout() {
  localStorage.removeItem('gtoken'); localStorage.removeItem('gtoken_expiry');
  accessToken = null;
  document.getElementById('app').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
}

function showAuthScreen() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
}

function showApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  applyProfileNames();
  ({year:viewYear, month:viewMonth} = activeBudgetPeriod());
  updateMonthNav();
  loadMonth(MONTHS[viewMonth],viewYear);
  setTimeout(() => {

  applyUserTabs();

  if (USER_MODE === 'ELODIE') {
    currentCompteFilter = 'Compte Perso Elodie';
  } else {
    currentCompteFilter = 'Compte Joint';
  }

  document.querySelectorAll('.compte-tab').forEach(tab => {
    tab.classList.toggle(
      'active',
      tab.dataset.compte === currentCompteFilter
    );
  });

}, 200);
}

// ============================================================
// PROFILS
// ============================================================
function applyProfileNames() {
  const { name1, name2 } = getSettings();
  const initials = n => n.substring(0,2).toUpperCase();
  document.getElementById('label-user1').textContent = name1;
  document.getElementById('label-user2').textContent = name2;
  document.getElementById('repname-y').textContent = name1;
  document.getElementById('repname-e').textContent = name2;
  document.getElementById('avatar-y').textContent = initials(name1);
  document.getElementById('avatar-e').textContent = initials(name2);
  // Titre répartition
  document.querySelector('.section-title #label-user1') && (document.querySelector('.section-title #label-user1').textContent = name1);
}




// ============================================================
// API SHEETS
// ============================================================
async function sheetsGet(range, year = viewYear) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;
  const resp = await fetch(url, { headers: { Authorization: 'Bearer ' + accessToken } });
  if (!resp.ok) {
    if (resp.status===401) { refreshToken(); return null; }
    throw new Error('Erreur lecture: '+resp.status);
  }
  return resp.json();
}

async function sheetsAppend(range, values, year = viewYear) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const resp = await fetch(url, {
    method:'POST', headers:{ Authorization:'Bearer '+accessToken, 'Content-Type':'application/json' },
    body: JSON.stringify({ values })
  });
  if (!resp.ok) {
    if (resp.status===401) { refreshToken(); return null; }
    // Lire le détail de l'erreur Google
    const errBody = await resp.json().catch(()=>({error:{message:'Erreur inconnue'}}));
    const msg = errBody?.error?.message || ('Erreur ' + resp.status);
    throw new Error(msg);
  }
  return resp.json();
}


async function sheetsUpdate(range, values, year = viewYear) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const resp = await fetch(url, {
    method:'PUT',
    headers:{ Authorization:'Bearer '+accessToken, 'Content-Type':'application/json' },
    body: JSON.stringify({ values })
  });
  if (!resp.ok) {
    if (resp.status===401) { refreshToken(); return null; }
    const errBody = await resp.json().catch(() => ({ error:{ message:'Erreur inconnue' } }));
    const msg = errBody && errBody.error && errBody.error.message ? errBody.error.message : ('Erreur ' + resp.status);
    throw new Error(msg);
  }
  return resp.json();
}

// ============================================================
// NAVIGATION PAR MOIS
// ============================================================
function getViewMonthName() { return MONTHS[viewMonth]; }
function getCurrentMonthName() { return activeBudgetPeriod().name; }
function getNextMonthName() { return shiftPeriod(viewYear,viewMonth,1)?.name || ''; }
function updateMonthNav() {
  document.getElementById('header-month').textContent = getViewMonthName();
  document.getElementById('header-year').value = String(viewYear);
  document.getElementById('annuel-title').textContent = `Résumé ${viewYear}`;
  for (const [id,delta] of [['btn-month-prev',-1],['btn-month-next',1]]) {
    const btn=document.getElementById(id);
    btn.disabled = navigationBusy || !shiftPeriod(viewYear,viewMonth,delta);
  }
  document.getElementById('header-year').disabled = navigationBusy;
}
function clearPeriodDisplay() {
  txActionMap = {};
  for (const id of ['perso-today','perso-eom','perso-jour','joint-today','joint-eom','joint-jour','epargne-val','rep-y','rep-e']) {
    const el = document.getElementById(id); if(el) el.textContent = '—';
  }
  for (const id of ['tx-list','budget-bars','stats-bars']) {
    const el=document.getElementById(id); if(el) el.innerHTML='<div class="budget-loading">Chargement...</div>';
  }
  if (chartInstance) { chartInstance.destroy(); chartInstance=null; }
  const leg=document.getElementById('chart-legend'); if(leg) leg.textContent='';
}
async function navigateToPeriod(year, month) {
  year=Number(year);
  if (navigationBusy || hasOpenModal() || !SPREADSHEETS_BY_YEAR[year] || !MONTHS[month]) {updateMonthNav();return false;}
  if(year===viewYear && month===viewMonth) {updateMonthNav();return true;}
  navigationBusy=true;
  updateMonthNav();
  try {
    const name=MONTHS[month];
    if (navigator.onLine && !await sheetExists(name,year)) {showToast(`❌ ${name} ${year} n'est pas encore créé`);return false;}
    viewYear=year; viewMonth=month;
    updateMonthNav();
    clearPeriodDisplay();
    if(document.getElementById('screen-annuel').classList.contains('active'))document.getElementById('annuel-content').innerHTML='<div class="budget-loading">Chargement...</div>';
    await loadMonth(name,year);
    if(document.getElementById('screen-annuel').classList.contains('active')) await loadAnnuel(year);
    return true;
  } catch(e) {showToast('❌ '+e.message);return false;}
  finally {navigationBusy=false;updateMonthNav();}
}
async function changeMonth(delta) {
  const target=shiftPeriod(viewYear,viewMonth,delta);
  if(target) await navigateToPeriod(target.year,target.month);
}
async function changeYear(year) {
  const target=Number(year);
  const active=activeBudgetPeriod();
  await navigateToPeriod(target,target===active.year?active.month:target<viewYear?11:viewMonth);
}

// ============================================================
// CHARGEMENT
// ============================================================
async function loadMonth(mois, year = viewYear) {
  if (!mois || !isViewedPeriod(mois,year)) return;
  const sequence=++loadSequence;
  const current=()=>sequence===loadSequence && isViewedPeriod(mois,year);
  const label=`${mois} ${year}`;
  document.getElementById('header-sub').textContent = 'Chargement...';
  try {
    if (!navigator.onLine) throw new Error('Hors-ligne');
    await loadTransactions(mois,year,sequence);
    if(!current())return;
    await loadSoldes(mois,year,sequence);
    if(current()) document.getElementById('header-sub').textContent = 'À jour';
  } catch(e) {
    if(!current())return;
    const rows=sheetData[periodKey(year,mois)] || cacheRead('cache_rows_',year,mois);
    if(rows) {
      sheetData[periodKey(year,mois)]=rows;
      renderTransactions(rows);
      await renderBudgetBars(rows,mois,year);
      if(!current())return;
      renderStats(rows); renderChart(mois,year);
      await loadSoldes(mois,year,sequence,true);
    } else {
      clearPeriodDisplay();
      for(const id of ['tx-list','budget-bars','stats-bars']) document.getElementById(id).innerHTML='<div class="budget-loading">Données indisponibles pour cet exercice</div>';
    }
    if(current()) document.getElementById('header-sub').textContent = navigator.onLine?'Données non actualisées':'Hors-ligne';
    if(navigator.onLine && current()) showToast('❌ '+label+' : '+e.message);
  }
}

async function loadSoldes(mois, year = viewYear, sequence = loadSequence, cacheOnly = false) {
  
const cells = [
  mois+'!I5', mois+'!I6',    // TOI
  mois+'!P5', mois+'!P6',    // JOINT
  mois+'!C5',
  mois+'!S5', mois+'!S6',

  mois+'!Y5', mois+'!Y6'     // ✅ ELODIE
];

  const params = cells.map(r=>'ranges='+encodeURIComponent(r)).join('&');
  const url = 'https://sheets.googleapis.com/v4/spreadsheets/'+spreadsheetIdFor(year)+'/values:batchGet?'+params+'&valueRenderOption=FORMATTED_VALUE';
  
let persoEom=0,persoToday=0,
    jointEom=0,jointToday=0,
    epargne=0,repY=0,repE=0,
    elodieEom=0, elodieToday=0;

  try {
    if(cacheOnly || !navigator.onLine) throw new Error('Hors-ligne');
    const resp = await fetch(url, { headers:{ Authorization:'Bearer '+accessToken } });
    if (!resp.ok) throw new Error('Erreur: '+resp.status);
    const json = await resp.json(); const vrs = json.valueRanges||[];
    const pf = vr => {
      const raw = vr?.values?.[0]?.[0];
      if (!raw && raw!==0) return 0;
      if (typeof raw==='number') return raw;
      return parseFloat(String(raw).replace(/[\u00a0\u202f ]/g,'').replace(/€/g,'').replace(/,/g,'.').replace(/[^0-9.\-]/g,''))||0;
    };
    persoEom=pf(vrs[0]); persoToday=pf(vrs[1]);
    jointEom=pf(vrs[2]); jointToday=pf(vrs[3]);
    epargne=pf(vrs[4]); repY=pf(vrs[5]); repE=pf(vrs[6]);
    elodieEom = pf(vrs[7]);
    elodieToday = pf(vrs[8]);

    // Cacher en localStorage pour le mode offline
    cacheWrite('cache_soldes_',year,mois,{persoEom,persoToday,jointEom,jointToday,epargne,repY,repE,elodieEom,elodieToday});
  } catch(e) {
    // Fallback cache
    const cached = cacheRead('cache_soldes_',year,mois);
    if (cached) { ({persoEom,persoToday,jointEom,jointToday,epargne,repY,repE,elodieEom=0,elodieToday=0}=cached); }
    else { if(!cacheOnly) throw e; return; }
  }
  
if (sequence!==loadSequence || !isViewedPeriod(mois,year)) return;
if (USER_MODE === 'ELODIE') {
  if(hasElodieAccount(year,mois)){setVal('perso-today', elodieToday);setVal('perso-eom', elodieEom);}
  else for(const id of ['perso-today','perso-eom'])document.getElementById(id).textContent='—';
} else {
  setVal('perso-today', persoToday);
  setVal('perso-eom', persoEom);
}

  setVal('joint-today', jointToday); setVal('joint-eom', jointEom);




  // Budget journalier = solde fin de mois ÷ jours restants
  const now = new Date();
  const progress=monthProgress(year,MONTHS.indexOf(mois),now);
  const daysLeft=Math.max(1,progress.days-progress.day+1);

  const fmtJour = (val) => {
    if (isNaN(val) || val === null || val === undefined) return '—';
    const n = Math.abs(val).toLocaleString('fr-FR', {minimumFractionDigits:0, maximumFractionDigits:2});
    return (val < 0 ? '−' : '') + n + ' €';
  };

  const persoJourEl = document.getElementById('perso-jour');
  const jointJourEl = document.getElementById('joint-jour');
  
if (persoJourEl) {
  const base = USER_MODE === 'ELODIE' ? elodieEom : persoEom;
  const v = base / daysLeft;

    persoJourEl.textContent = fmtJour(v);
    persoJourEl.className = 'solde-row-val ' + (v >= 0 ? 'positive' : 'negative');
  }
  if (jointJourEl) {
    const v = jointEom / daysLeft;
    jointJourEl.textContent = fmtJour(v);
    jointJourEl.className = 'solde-row-val ' + (v >= 0 ? 'positive' : 'negative');
  }
  document.getElementById('epargne-val').textContent = fmt(epargne);
  const epargneCard = document.getElementById('epargne-card');

if (USER_MODE === 'ELODIE') {
  if (epargneCard) epargneCard.style.display = 'none';
} else {
  if (epargneCard) epargneCard.style.display = '';
}

  const total = Math.abs(repY)+Math.abs(repE);
  if (total>0) {
    const pctY = Math.round(Math.abs(repY)/total*100);
    const { name1, name2 } = getSettings();
    document.getElementById('rep-y').textContent = fmt(repY);
    document.getElementById('rep-e').textContent = fmt(repE);
    document.getElementById('rep-bar-y').style.width = pctY+'%';
    document.getElementById('rep-bar-e').style.width = (100-pctY)+'%';
  }
}

function setVal(id, val) {
  const el = document.getElementById(id); if(!el) return;
  el.textContent = fmt(val);
  el.className = 'solde-row-val '+(val>=0?'positive':'negative');
}

async function loadTransactions(mois, year = viewYear, sequence = loadSequence) {
  const data = await sheetsGet(rowsRange(mois,year),year);
  if (!data || !data.values) throw new Error('Impossible de lire les opérations');
  sheetData[periodKey(year,mois)] = data.values;
  cacheWrite('cache_rows_',year,mois,data.values);
  if(sequence!==loadSequence || !isViewedPeriod(mois,year))return;
  renderTransactions(data.values);
  await renderBudgetBars(data.values,mois,year);
  if(sequence!==loadSequence || !isViewedPeriod(mois,year))return;
  renderStats(data.values);
  renderChart(mois,year);
}

// ============================================================
// TRANSACTIONS
// ============================================================
function parseRow(row, offset, rowIndex) {
  return {
    date: row[offset] || null,
    lib: row[offset + 1] || '',
    mnt: parseFloat(row[offset + 2]) || 0,
    cat: row[offset + 3] || '',
    rowIndex
  };
}

function getTransactionNature(compte,rowIndex,libelle,year=viewYear,mois=getViewMonthName()) {
  if(String(libelle||'').toLowerCase().includes('ancien solde'))return 'skip';
  const type=rowType(compte,rowIndex,year,mois);
  return type==='Revenu'?'income':type?'expense':'skip';
}

function getColsForCompte(compte) {
  if (compte === 'Épargne') {
    return { start: 'A', end: 'D' };
  }

  if (compte === 'Compte Perso') {
    return { start: 'H', end: 'K' };
  }

  if (compte === 'Compte Joint') {
    return { start: 'O', end: 'R' };
  }

  if (compte === 'Compte Perso Elodie') {
    return { start: 'X', end: 'AA' };
  }

  return null;
}

function getTypeForCompteRow(compte,rowIndex) { return rowType(compte,rowIndex); }

function setChipValue(groupId, value) {
  const group = document.getElementById(groupId);

  if (!group) return;

  group.querySelectorAll('.chip').forEach(chip => {
    chip.classList.toggle(
      'selected',
      chip.dataset.val === value
    );
  });
}

function toInputDateValue(dateValue) {
  const d = parseDate(dateValue);

  if (!d || isNaN(d)) {
    return new Date().toISOString().split('T')[0];
  }

  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  return `${y}-${m}-${day}`;
}

function openEditTransaction(key) {

  const tx = txActionMap[key];

  if (!tx) {
    showToast('❌ Opération introuvable');
    return;
  }

  if(legacyPeriod(tx.year,tx.mois)){showToast('Archive en lecture seule');return;}
  const type = getTypeForCompteRow(tx.compte,tx.rowIndex);
  if (!isViewedPeriod(tx.mois,tx.year) || navigationBusy) return;

  editingTransaction = {
    ...tx,
    type
  };

  document.getElementById('input-date').value =
    toInputDateValue(tx.date);

  document.getElementById('input-mois').value = tx.mois;
  document.getElementById('input-year').value = String(tx.year);
  document.getElementById('input-mois').disabled = true;
  document.getElementById('input-year').disabled = true;

  document.getElementById('input-montant').value =
    Math.abs(tx.mnt);

  document.getElementById('input-libelle').value =
    tx.lib || '';

  setChipValue('chips-compte', tx.compte);

  updateTypeChoicesForCompte();

  setChipValue('chips-type', type);

  if (tx.cat) {
    setChipValue('chips-cat', tx.cat);
  }

  const submitLabel = document.getElementById('btn-submit-label');

  if (submitLabel) {
    submitLabel.textContent = 'Modifier';
  }

  document.getElementById('submit-error').classList.add('hidden');

  document.getElementById('modal').classList.add('open');
}

async function deleteTransactionByKey(key) {
  const tx = txActionMap[key];

  if (!tx) {
    showToast('❌ Opération introuvable');
    return;
  }

  const ok = confirm(
    `Supprimer cette opération de ${tx.mois} ${tx.year} ?\n\n${tx.lib}\n${fmt(Math.abs(tx.mnt))}`
  );

  if (!ok) return;

  const cols = getColsForCompte(tx.compte);

  if (!cols) {
    showToast('❌ Compte introuvable');
    return;
  }

  try {
    const {mois,year}=tx;
    assertWritablePeriod(year,mois,tx.compte);
    if(!isViewedPeriod(mois,year)||navigationBusy) return;
    const result=await sheetsUpdate(`${mois}!${cols.start}${tx.sheetRow}:${cols.end}${tx.sheetRow}`,[['','','','']],year);
    if(!result)return;
    showToast(`✅ Opération supprimée de ${mois} ${year}`);
    invalidatePeriod(year,mois);
    if(isViewedPeriod(mois,year))await loadMonth(mois,year);

  } catch (e) {
    showToast('❌ Suppression impossible : ' + e.message);
  }
}

function renderTransactions(rows) {

  // 🔐 blocage données pour Elodie
  if (USER_MODE === 'ELODIE' && currentCompteFilter === 'Compte Perso') {
    document.getElementById('tx-list').innerHTML =
      '<div class="budget-loading">Non autorisé</div>';
    return;
  }

  if (USER_MODE === 'ELODIE' && currentCompteFilter === 'Épargne') {
    document.getElementById('tx-list').innerHTML =
      '<div class="budget-loading">Non autorisé</div>';
    return;
  }

  const offsets = {
    'Compte Joint': 14,
    'Compte Perso': 7,
    'Épargne': 0,
    'Compte Perso Elodie': 23
  };

  const offset =
    offsets[currentCompteFilter] ?? offsets['Compte Joint'];

  const container = document.getElementById('tx-list');

  const today = new Date();
  today.setHours(23, 59, 59, 0);

  const items = [];

  txActionMap = {};

  rows.forEach((row, i) => {

    const sheetRow = i + 13;

    const r = parseRow(row, offset, i);

    if (!r.lib || !r.mnt) return;

    const nature = getTransactionNature(
      currentCompteFilter,
      i,
      r.lib
    );

    if (nature === 'skip') return;

    const d = parseDate(r.date);

    if (!d || d > today) return;

    items.push({
      ...r,
      nature,
      sheetRow,
      compte: currentCompteFilter,
      mois: getViewMonthName(), year: viewYear
    });

  });

  if (!items.length) {
    container.innerHTML =
      '<div class="budget-loading">Aucune opération</div>';
    return;
  }

  items.sort((a, b) => {
    const da = parseDate(a.date);
    const db = parseDate(b.date);

    if (!da) return 1;
    if (!db) return -1;

    return db - da;
  });

  container.innerHTML = items.map(r => {

    const isIncome = r.nature === 'income';
    const sign = isIncome ? '+' : '−';
    const amountClass = isIncome ? 'income' : 'expense';

    const key =
      `${r.year}|${r.mois}|${r.compte}|${r.sheetRow}`;

    txActionMap[key] = r;

    return `
      <div class="${legacyPeriod(r.year,r.mois)?'tx-archive':'tx-swipe'}" data-key="${escHtml(key)}">

        ${legacyPeriod(r.year,r.mois)?'':`<div class="tx-actions">

          <button class="tx-action-btn tx-edit" data-key="${escHtml(key)}">
            <i class="ti ti-edit"></i>
            Modifier
          </button>

          <button class="tx-action-btn tx-delete" data-key="${escHtml(key)}">
            <i class="ti ti-trash"></i>
            Supprimer
          </button>

        </div>`}

        <div class="tx-item">
          <div class="tx-icon ${getIconClass(r.cat, isIncome)}">
            <i class="ti ${getIcon(r.cat, isIncome)}"></i>
          </div>

          <div class="tx-info">
            <div class="tx-label">${escHtml(r.lib)}</div>
            <div class="tx-meta">
              ${r.date ? fmtDate(r.date) : ''}${r.cat ? ' · ' + escHtml(r.cat) : ''}
            </div>
          </div>

          <div class="tx-amount ${amountClass}">
            ${sign}${fmt(Math.abs(r.mnt))}
          </div>
        </div>

      </div>
    `;

  }).join('') + (legacyPeriod(viewYear,getViewMonthName())?'<div class="budget-loading">Archive historique · lecture seule</div>':'');
}

// ============================================================
// BUDGET BARS
// ============================================================

async function renderBudgetBars(rows, mois = getViewMonthName(), year = viewYear) {
  const container = document.getElementById('budget-bars');
  if(legacyPeriod(year,mois)){container.innerHTML='<div class="budget-loading">Budget historique : voir Google Sheets</div>';return;}
  if (!rows[45]) { container.innerHTML='<div class="budget-loading">Aucune donnée</div>'; return; }

  const budgets = await getBudgetsFromSheet(mois,year);
  if(!isViewedPeriod(mois,year))return;
  if(!budgets){container.innerHTML='<div class="budget-loading">Budgets indisponibles</div>';return;}
  const budgetRows = [
    { label:'Courses',   restant:parseFloat(rows[45] && rows[45][16])||0, total:budgets.courses },
    { label:'Carburant', restant:parseFloat(rows[46] && rows[46][16])||0, total:budgets.carburant },
    { label:'Autre',     restant:parseFloat(rows[47] && rows[47][16])||0, total:budgets.autre }
  ];

  const now = new Date();
  const {days:daysInMonth,day:dayOfMonth}=monthProgress(year,MONTHS.indexOf(mois),now);
  const pctMois = Math.round(dayOfMonth/daysInMonth*100);
  const { seuil } = getSettings();
  const isEndOfMonth = dayOfMonth >= daysInMonth-4;

  if(year===now.getFullYear() && MONTHS.indexOf(mois)===now.getMonth()) checkBudgetAlerts(budgetRows);

  container.innerHTML = `
    <div class="budget-header-row">
      <span class="budget-header-label">📅 Avancement du mois</span>
      <span class="budget-header-value">${dayOfMonth} / ${daysInMonth} jours · <b>${pctMois}%</b></span>
    </div>` +
  budgetRows.map(b => {
    const depense = b.total - b.restant;
    const pct = b.total>0 ? Math.min(100,Math.round(depense/b.total*100)) : 0;
    const surConso = pct - pctMois;
    const cls = surConso > 10 ? 'bar-over' : surConso > 0 ? 'bar-warn' : 'bar-ok';
    const rc = surConso > 10 ? 'var(--red)' : surConso > 0 ? 'var(--orange)' : 'var(--green-dark)';
    const alertIcon = pct >= seuil ? ' 🔔' : '';
    return `<div class="budget-row">
      <div class="budget-row-top">
        <span class="budget-cat">${b.label}${alertIcon}</span>
        <span class="budget-amounts"><b>${fmt(depense)}</b> / ${b.total} €&nbsp;<span style="color:${rc}">reste ${fmt(b.restant)}</span></span>
      </div>
      <div class="bar-bg" style="position:relative">
        <div class="bar-fill ${cls}" style="width:${pct}%"></div>
        <div class="month-marker" style="left:${pctMois}%"></div>
      </div>
    </div>`;
  }).join('') +
  (isEndOfMonth ? `<div class="eom-summary"><i class="ti ti-calendar-check"></i> Fin de mois — Total : <b>${fmt(budgetRows.reduce((s,b)=>s+(b.total-b.restant),0))}</b></div>` : '');
}

// ============================================================
// GRAPHIQUE DÉPENSES CUMULÉES
// ============================================================
function cumulativeExpenses(rows, year, month, compte, days) {
  const offset=compte==='Compte Joint'?14:7;
  const daily=Array(days).fill(0);
  rows.forEach((row,i)=>{
    const isExpense=getTransactionNature(compte,i,row[offset+1],year,MONTHS[month])==='expense';
    if(!isExpense)return;
    const amount=parseFloat(row[offset+2])||0,d=parseDate(row[offset]);
    if(!d||amount<=0)return;
    const diff=(d.getFullYear()-year)*12+d.getMonth()-month;
    if(diff>0)return;
    const day=diff<0?1:Math.min(d.getDate(),days);
    daily[day-1]+=amount;
  });
  return daily.reduce((acc,v,i)=>{acc.push((acc[i-1]||0)+v);return acc;},[]);
}
async function renderChart(mois, year = viewYear) {
  const sequence=++chartSequence;
  if(!isViewedPeriod(mois,year))return;
  const rows=sheetData[periodKey(year,mois)];
  if(!rows)return;
  const month=MONTHS.indexOf(mois), compte=currentChartCompte;
  const {comparaison}=getSettings();
  const {days:daysInMonth,day:today}=monthProgress(year,month);
  const cumul=cumulativeExpenses(rows,year,month,compte,daysInMonth);
  let cumulComp=null,labelComp='';
  const comp=comparaison==='prev_month'?shiftPeriod(year,month,-1):comparaison==='prev_year'&&SPREADSHEETS_BY_YEAR[year-1]?{year:year-1,month,name:mois}:null;
  if(comp){
    const k=periodKey(comp.year,comp.name);
    let compRows=sheetData[k]||cacheRead('cache_rows_',comp.year,comp.name);
    if(!compRows&&navigator.onLine){
      try {const data=await sheetsGet(rowsRange(comp.name,comp.year),comp.year);if(data?.values){compRows=data.values;sheetData[k]=compRows;cacheWrite('cache_rows_',comp.year,comp.name,compRows);}}catch{}
    }
    if(compRows){
      const daysComp=new Date(comp.year,comp.month+1,0).getDate();
      cumulComp=cumulativeExpenses(compRows,comp.year,comp.month,compte,daysComp);
      if(cumulComp.length<daysInMonth)cumulComp.push(...Array(daysInMonth-cumulComp.length).fill(cumulComp[cumulComp.length-1]||0));
      labelComp=`${comp.name} ${comp.year}`;
    }
  }
  if(sequence!==chartSequence||!isViewedPeriod(mois,year)||compte!==currentChartCompte)return;
  const labels=Array.from({length:daysInMonth},(_,i)=>i+1);
  const cumulAff=cumul.slice(0,today);
  if(today===0 && cumul[0]>0) cumulAff.push(cumul[0]);

  const datasets = [{
    label: `${mois} ${year}`,
    data: cumulAff,
    borderColor: '#1D9E75',
    backgroundColor: 'rgba(29,158,117,0.08)',
    fill: true,
    tension: 0.3,
    pointRadius: 2,
    pointHoverRadius: 5
  }];

  if (cumulComp) {
    datasets.push({
      label: labelComp,
      data: cumulComp.slice(0, daysInMonth),
      borderColor: '#8E8E93',
      backgroundColor: 'transparent',
      borderDash: [4,4],
      tension: 0.3,
      pointRadius: 0,
      pointHoverRadius: 4
    });
  }

  const ctx = document.getElementById('chart-depenses');
  if (!ctx || typeof Chart==='undefined') return;
  if (chartInstance) { chartInstance.destroy(); chartInstance = null; }

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels: labels.slice(0, Math.max(today, daysInMonth)), datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: !!cumulComp, position:'bottom', labels:{ font:{size:11}, boxWidth:20 } },
        tooltip: {
          callbacks: {
            label: ctx => ` ${fmt(ctx.raw)}`
          }
        }
      },
      scales: {
        x: { ticks:{font:{size:10}, maxTicksLimit:10}, grid:{display:false} },
        y: { ticks:{font:{size:10}, callback: v => fmt(v)}, grid:{color:'rgba(0,0,0,0.05)'} }
      }
    }
  });

  // Légende comparaison
  const leg = document.getElementById('chart-legend');
  if (cumulComp && cumulAff.length > 0 && cumulComp.length > 0) {
    const diff = cumulAff[cumulAff.length-1] - cumulComp[cumulAff.length-1];
    const sign = diff > 0 ? '+' : '';
    const col = diff > 0 ? 'var(--red)' : 'var(--green-dark)';
    leg.innerHTML = `<span style="color:${col};font-size:12px;font-weight:600">${sign}${fmt(diff)} vs ${labelComp}</span>`;
  } else { leg.innerHTML = ''; }
}

// ============================================================
// STATS
// ============================================================

function renderStats(rows) {
  const cats = {};
  rows.forEach((row,i) => {
    if(rowType('Compte Joint',i)!=='Charge variable') return;
    const mnt=parseFloat(row[16])||0, cat=row[17]||'Autre';
    if(mnt>0&&row[14]) cats[cat]=(cats[cat]||0)+mnt;
  });
  let chargesFixes=0;
  rows.forEach((row,i) => {
    if(rowType('Compte Joint',i)!=='Charge fixe') return;
    const mnt=parseFloat(row[16])||0; if(mnt>0) chargesFixes+=mnt;
  });
  const container = document.getElementById('stats-bars');
  const max = Math.max(...Object.values(cats),chargesFixes,1);
  let html='';
  if(chargesFixes>0){const p=Math.round(chargesFixes/max*100);html+=`<div class="budget-row"><div class="budget-row-top"><span class="budget-cat">Charges fixes</span><span class="budget-amounts"><b>${fmt(chargesFixes)}</b></span></div><div class="bar-bg"><div class="bar-fill bar-ok" style="width:${p}%"></div></div></div>`;}
  Object.entries(cats).sort((a,b)=>b[1]-a[1]).forEach(([cat,val])=>{
    const p=Math.round(val/max*100);
    html+=`<div class="budget-row"><div class="budget-row-top"><span class="budget-cat">${cat}</span><span class="budget-amounts"><b>${fmt(val)}</b></span></div><div class="bar-bg"><div class="bar-fill bar-ok" style="width:${p}%"></div></div></div>`;
  });
  container.innerHTML=html||'<div class="budget-loading">Aucune donnée</div>';
}

// ============================================================
// RÉSUMÉ ANNUEL
// ============================================================

async function loadAnnuel(year = viewYear) {
  const sequence=++annualSequence;
  document.getElementById('annuel-title').textContent=`Résumé ${year}`;
  const container = document.getElementById('annuel-content');
  container.innerHTML = '<div class="budget-loading">Chargement de l\'année...</div>';
  const active=activeBudgetPeriod();
  const currentMonthIdx=year<active.year?11:year===active.year?active.month: -1;
  const results = [];

  for (let i = 0; i <= currentMonthIdx; i++) {
    const mois = MONTHS[i];
    try {
      const key=periodKey(year,mois);
      let rows=sheetData[key]||cacheRead('cache_rows_',year,mois);
      if(!rows&&navigator.onLine){const data=await sheetsGet(rowsRange(mois,year),year);if(data?.values){rows=data.values;sheetData[key]=rows;cacheWrite('cache_rows_',year,mois,rows);}}
      if (!rows) { results.push({ mois, revJoint:0, depJoint:0, revPerso:0, depPerso:0, err:true }); continue; }

      
let revJoint=0, depJoint=0,
    revPerso=0, depPerso=0,
    revElodie=0, depElodie=0;

      const today = new Date(); today.setHours(23,59,59,0);
      const sums={};
      for(const [compte,off] of [['Compte Joint',14],['Compte Perso',7],['Compte Perso Elodie',23]]) {
        const sum={rev:0,dep:0};
        rows.forEach((row,i)=>{
          const type=rowType(compte,i,year,mois), amount=parseFloat(row[off+2])||0, date=parseDate(row[off]);
          if(!type)return;
          if(type==='Revenu'&&i===0)sum.rev+=amount;
          else if(amount>0&&date&&date<=today){if(type==='Revenu')sum.rev+=amount;else sum.dep+=amount;}
        });
        sums[compte]=sum;
      }
      ({rev:revJoint,dep:depJoint}=sums['Compte Joint']);
      ({rev:revPerso,dep:depPerso}=sums['Compte Perso']);
      ({rev:revElodie,dep:depElodie}=sums['Compte Perso Elodie']);
      
results.push({
  mois,
  revJoint,
  depJoint,
  soldeJoint: revJoint - depJoint,

  revPerso: USER_MODE === 'ELODIE' ? revElodie : revPerso,
  depPerso: USER_MODE === 'ELODIE' ? depElodie : depPerso,
  soldePerso: USER_MODE === 'ELODIE'
    ? (revElodie - depElodie)
    : (revPerso - depPerso)
});

    } catch(e) {
      results.push({ mois, revJoint:0, depJoint:0, revPerso:0, depPerso:0, err:true });
    }
  }

  if(sequence!==annualSequence||year!==viewYear)return;
  const totRevJ = results.reduce((s,r)=>s+r.revJoint,0);
  const totDepJ = results.reduce((s,r)=>s+r.depJoint,0);
  const totRevP = results.reduce((s,r)=>s+r.revPerso,0);
  const totDepP = results.reduce((s,r)=>s+r.depPerso,0);

  
container.innerHTML = `
  <div class="annuel-tabs">
    <div class="annuel-tab active" onclick="switchAnnuelTab('joint',this)">Compte Joint</div>

<div class="annuel-tab" onclick="switchAnnuelTab('perso',this)">Compte Perso</div>

  </div>

    <div id="annuel-joint"><div class="annuel-table">
      <div class="annuel-header"><span>Mois</span><span>Revenus</span><span>Dépenses</span><span>Solde</span></div>
      ${results.map(r=>`<div class="annuel-row ${r.err?'annuel-err':''}" onclick="jumpToMonth('${r.mois}',${year})"><span class="annuel-mois">${r.mois.substring(0,3)}</span><span class="annuel-rev">${r.err?'—':fmt(r.revJoint)}</span><span class="annuel-dep">${r.err?'—':fmt(r.depJoint)}</span><span class="annuel-sol ${(r.soldeJoint||0)>=0?'positive':'negative'}">${r.err?'—':fmt(r.soldeJoint)}</span></div>`).join('')}
      <div class="annuel-total"><span>Total</span><span>${fmt(totRevJ)}</span><span>${fmt(totDepJ)}</span><span class="${(totRevJ-totDepJ)>=0?'positive':'negative'}">${fmt(totRevJ-totDepJ)}</span></div>
    </div></div>
    <div id="annuel-perso" style="display:none"><div class="annuel-table">
      <div class="annuel-header"><span>Mois</span><span>Revenus</span><span>Dépenses</span><span>Solde</span></div>
      ${results.map(r=>`<div class="annuel-row ${r.err?'annuel-err':''}" onclick="jumpToMonth('${r.mois}',${year})"><span class="annuel-mois">${r.mois.substring(0,3)}</span><span class="annuel-rev">${r.err?'—':fmt(r.revPerso)}</span><span class="annuel-dep">${r.err?'—':fmt(r.depPerso)}</span><span class="annuel-sol ${(r.soldePerso||0)>=0?'positive':'negative'}">${r.err?'—':fmt(r.soldePerso)}</span></div>`).join('')}
      <div class="annuel-total"><span>Total</span><span>${fmt(totRevP)}</span><span>${fmt(totDepP)}</span><span class="${(totRevP-totDepP)>=0?'positive':'negative'}">${fmt(totRevP-totDepP)}</span></div>
    </div></div>`;
}

function switchAnnuelTab(which, el) {
  document.querySelectorAll('.annuel-tab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('annuel-joint').style.display = which==='joint'?'block':'none';
  document.getElementById('annuel-perso').style.display = which==='perso'?'block':'none';
}

async function jumpToMonth(mois, year=viewYear) {
  const idx=MONTHS.indexOf(mois);if(idx<0)return;
  if(!await navigateToPeriod(year,idx))return;
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.querySelector('[data-screen="dashboard"]').classList.add('active');
  document.getElementById('screen-dashboard').classList.add('active');
}

// ============================================================
// PARAMÈTRES
// ============================================================

async function getBudgetsFromSheet(mois, year=viewYear) {
  const cells=[`${mois}!V4`,`${mois}!V5`,`${mois}!V6`];
  const params=cells.map(r=>`ranges=${encodeURIComponent(r)}`).join('&');
  try {
    if(!navigator.onLine)throw new Error('Hors-ligne');
    const resp=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values:batchGet?${params}&valueRenderOption=UNFORMATTED_VALUE`,{headers:{Authorization:'Bearer '+accessToken}});
    if(!resp.ok)throw new Error('Erreur budgets');
    const vrs=(await resp.json()).valueRanges||[];
    const amounts=vrs.map(v=>v.values?.[0]?.[0]);
    if(amounts.length!==3||amounts.some(v=>v==null||v===''||!Number.isFinite(Number(v))))return null;
    const b={courses:Number(amounts[0]),carburant:Number(amounts[1]),autre:Number(amounts[2])};
    cacheWrite('cache_budgets_',year,mois,b);return b;
  } catch {return cacheRead('cache_budgets_',year,mois);}
}
async function saveBudgetsToSheet(mois,courses,carburant,autre,year=viewYear){
  const resp=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values:batchUpdate`,{
    method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},
    body:JSON.stringify({valueInputOption:'RAW',data:[{range:`${mois}!V4`,values:[[courses]]},{range:`${mois}!V5`,values:[[carburant]]},{range:`${mois}!V6`,values:[[autre]]}]})});
  if(!resp.ok)throw new Error('Erreur budgets: '+resp.status);
  cacheWrite('cache_budgets_',year,mois,{courses,carburant,autre});
}
function invalidatePeriod(year,mois) {
  delete sheetData[periodKey(year,mois)];
  ['cache_rows_','cache_soldes_','cache_budgets_'].forEach(prefix=>localStorage.removeItem(prefix+periodKey(year,mois)));
}

async function openSettings() {
  if(navigationBusy)return;
  const year=viewYear,mois=getViewMonthName();
  settingsPeriod={year,mois};
  document.getElementById('settings-budget-title').textContent=`Budgets mensuels (joint) – ${mois} ${year}`;
  updateAppVersionDisplay();

  const s = getSettings();

  document.getElementById('settings-name1').value = s.name1;
  document.getElementById('settings-name2').value = s.name2;

  document.getElementById('settings-user-mode').value =
    localStorage.getItem('force_user_mode') || 'TOI';

  // Ne pas afficher les mots de passe existants
  document.getElementById('settings-pwd-toi').value = '';
  document.getElementById('settings-pwd-elodie').value = '';

  document.querySelectorAll('#chips-seuil .chip').forEach(c => {
    c.classList.toggle(
      'selected',
      parseInt(c.dataset.val) === s.seuil
    );
  });

  document.querySelectorAll('#chips-comparaison .chip').forEach(c => {
    c.classList.toggle(
      'selected',
      c.dataset.val === s.comparaison
    );
  });

  // Ouvrir le modal avant la lecture : la navigation ne peut pas changer son exercice.
  document.getElementById('modal-settings').classList.add('open');
  const saveBtn=document.getElementById('btn-save-settings');
  saveBtn.disabled=true;
  const prep=document.getElementById('btn-prepare-month');prep.disabled=true;
  const b=await getBudgetsFromSheet(mois,year);
  if(!settingsPeriod||settingsPeriod.year!==year||settingsPeriod.mois!==mois)return;
  const editable=!!b&&!legacyPeriod(year,mois);
  for(const id of ['budget-courses','budget-carburant','budget-autre'])document.getElementById(id).disabled=!editable;
  document.getElementById('budget-courses').value=b?.courses??'';
  document.getElementById('budget-carburant').value=b?.carburant??'';
  document.getElementById('budget-autre').value=b?.autre??'';
  saveBtn.disabled=false;
  const next=shiftPeriod(year,viewMonth,1);
  document.getElementById('btn-prepare-label').textContent=next?`Préparer ${next.name} ${next.year}`:'Exercice suivant non configuré';
  try{
    const exists=next?await sheetExists(next.name,next.year):false;
    if(!settingsPeriod||settingsPeriod.year!==year||settingsPeriod.mois!==mois)return;
    const canPrepare=next&&next.year===year&&!exists&&!legacyPeriod(year,mois)&&hasElodieAccount(year,mois);
    prep.disabled=!canPrepare;
    prep.style.opacity=canPrepare?'1':'0.4';
    document.getElementById('next-month-info').textContent=exists?`L'onglet ${next.name} ${next.year} existe déjà.`:canPrepare?`Créer ${next.name} ${next.year} à partir de ${mois} ${year}.`:'Le nouvel exercice doit être configuré séparément.';
  } catch(e) {document.getElementById('next-month-info').textContent='Impossible de vérifier le mois suivant.';}
}

function closeSettings() { document.getElementById('modal-settings').classList.remove('open'); settingsPeriod=null; }

async function saveSettingsHandler() {
  const period=settingsPeriod; if(!period||!isViewedPeriod(period.mois,period.year))return;

  const name1 =
    document.getElementById('settings-name1').value.trim() || 'Yoann';

  const name2 =
    document.getElementById('settings-name2').value.trim() || 'Élodie';

  const userMode =
    document.getElementById('settings-user-mode').value;

  const pwdToi =
    document.getElementById('settings-pwd-toi').value.trim();

  const pwdElodie =
    document.getElementById('settings-pwd-elodie').value.trim();

  const seuil =
    parseInt(getChipVal('chips-seuil')) || 80;

  const comparaison =
    getChipVal('chips-comparaison') || 'prev_month';

  const budgetInputs=['budget-courses','budget-carburant','budget-autre'].map(id=>document.getElementById(id));
  const [courses,carburant,autre]=budgetInputs.map(el=>Number(el.value));
  if(!budgetInputs[0].disabled&&budgetInputs.some(el=>el.value.trim()===''||!Number.isFinite(Number(el.value))||Number(el.value)<0)){showToast('Budgets invalides');return;}

  const btn = document.getElementById('btn-save-settings');
  btn.disabled = true;

  try {

    const oldPwdToi =
      localStorage.getItem('pwd_TOI') || '';

    const oldPwdElodie =
      localStorage.getItem('pwd_ELODIE') || '';

    // 🔒 Modification du mot de passe Yoann protégée
    if (pwdToi && oldPwdToi && pwdToi !== oldPwdToi) {

      const oldPwdInput = prompt(
        'Ancien mot de passe Yoann requis pour modifier ce mot de passe'
      );

      if (oldPwdInput !== oldPwdToi) {

        showToast('❌ Ancien mot de passe Yoann incorrect');

        btn.disabled = false;
        return;
      }
    }

    // 🔒 Modification du mot de passe Élodie protégée
    if (pwdElodie && oldPwdElodie && pwdElodie !== oldPwdElodie) {

      const oldPwdInput = prompt(
        'Ancien mot de passe Élodie requis pour modifier ce mot de passe'
      );

      if (oldPwdInput !== oldPwdElodie) {

        showToast('❌ Ancien mot de passe Élodie incorrect');

        btn.disabled = false;
        return;
      }
    }

    // 🔒 Changement de profil protégé par le mot de passe du profil cible
    if (userMode !== USER_MODE) {

      const expectedPassword =
        localStorage.getItem('pwd_' + userMode);

      if (expectedPassword) {

        const pwd = prompt(
          `Mot de passe requis pour accéder au profil ${
            userMode === 'TOI' ? 'Yoann' : 'Élodie'
          }`
        );

        if (pwd !== expectedPassword) {

          showToast('❌ Mot de passe incorrect');

          btn.disabled = false;
          return;
        }
      }

      setUserMode(userMode);
    }

    // Sauvegarde des paramètres généraux
    saveSettings({
      name1,
      name2,
      email2: '',
      seuil,
      comparaison
    });

    // Sauvegarde du nouveau mot de passe Yoann seulement si renseigné
    if (pwdToi) {
      localStorage.setItem('pwd_TOI', pwdToi);
    }

    // Sauvegarde du nouveau mot de passe Élodie seulement si renseigné
    if (pwdElodie) {
      localStorage.setItem('pwd_ELODIE', pwdElodie);
    }

    // Sauvegarde budgets
    if(!legacyPeriod(period.year,period.mois)&&!budgetInputs[0].disabled) await saveBudgetsToSheet(
      period.mois,
      courses,
      carburant,
      autre,
      period.year
    );

    closeSettings();

    showToast('✅ Paramètres enregistrés !');

    applyProfileNames();

    invalidatePeriod(period.year,period.mois);
    if(isViewedPeriod(period.mois,period.year))await loadMonth(period.mois,period.year);

  } catch (e) {

    showToast('❌ ' + e.message);

  } finally {

    btn.disabled = false;

  }

}

// ============================================================
// PRÉPARER MOIS SUIVANT
// ============================================================
async function sheetExists(name, year=viewYear) {
  const resp=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}?fields=sheets.properties.title`,{headers:{Authorization:'Bearer '+accessToken}});
  if(!resp.ok){if(resp.status===401)refreshToken();throw new Error('Accès au budget '+year+' impossible ('+resp.status+')');}
  const json=await resp.json();return (json.sheets||[]).some(s=>s.properties.title===name);
}

function addMonths(dateStr, n) {
  if (!dateStr) return dateStr;

  if (typeof dateStr !== 'string') return dateStr;

  const parts = dateStr.split('/');

  if (parts.length !== 3) return dateStr;

  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const y = parseInt(parts[2], 10);

  if (!d || !m || !y) return dateStr;

  const dt = new Date(y, m - 1 + n, d);

  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}


async function prepareNextMonth() {

  const period=settingsPeriod;
  if(!period||!isViewedPeriod(period.mois,period.year))return;
  const year=period.year,moisActuel=period.mois,next=shiftPeriod(year,viewMonth,1);
  if(legacyPeriod(year,moisActuel)||!hasElodieAccount(year,moisActuel)){showToast('Onglet historique : création non disponible');return;}
  if(!next||next.year!==year){showToast('Le prochain exercice doit être préparé séparément.');return;}
  const moisSuivant=next.name;

  const btn = document.getElementById('btn-prepare-month');
  btn.disabled = true;

  document.getElementById('btn-prepare-label').textContent = 'Préparation...';

  const parseMoney = (v) => {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return v;

    return parseFloat(
      String(v)
        .replace(/[\u00a0\u202f ]/g, '')
        .replace(/€/g, '')
        .replace(/,/g, '.')
        .replace(/[^0-9.\-]/g, '')
    ) || 0;
  };

  const buildBatchGetUrl = (ranges, valueRenderOption = 'FORMATTED_VALUE') => {
    const params = new URLSearchParams();

    ranges.forEach(r => {
      params.append('ranges', r);
    });

    params.set('valueRenderOption', valueRenderOption);

    return `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values:batchGet?${params.toString()}`;
  };

  try {
    if(await sheetExists(moisSuivant,year))throw new Error(`${moisSuivant} ${year} existe déjà : aucune modification.`);

    // 1. Récupérer l'onglet du mois actuel
    const metaResp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}?fields=sheets.properties`,
      {
        headers: {
          Authorization: 'Bearer ' + accessToken
        }
      }
    );

    if (!metaResp.ok) {
      throw new Error('Erreur métadonnées: ' + metaResp.status);
    }

    const meta = await metaResp.json();

    const cur = meta.sheets.find(
      s => s.properties.title === moisActuel
    );

    if (!cur) {
      throw new Error('Onglet ' + moisActuel + ' introuvable');
    }

    // 2. Dupliquer l'onglet
    const duplicateResp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requests: [
            {
              duplicateSheet: {
                sourceSheetId: cur.properties.sheetId,
                insertSheetIndex: cur.properties.index + 1,
                newSheetName: moisSuivant
              }
            }
          ]
        })
      }
    );

    if (!duplicateResp.ok) {
      throw new Error('Erreur duplication: ' + duplicateResp.status);
    }

    // 3. Lire les soldes fin de mois à reporter
    const soldeRanges = [
      `${moisActuel}!C5`, // Épargne
      `${moisActuel}!I5`, // Perso Yoann
      `${moisActuel}!P5`, // Joint
      `${moisActuel}!Y5`  // Perso Élodie
    ];

    const soldeResp = await fetch(
      buildBatchGetUrl(soldeRanges, 'FORMATTED_VALUE'),
      {
        headers: {
          Authorization: 'Bearer ' + accessToken
        }
      }
    );

    if (!soldeResp.ok) {
      throw new Error('Erreur lecture soldes: ' + soldeResp.status);
    }

    const soldeJson = await soldeResp.json();
    const vrs = soldeJson.valueRanges || [];

    const sE = parseMoney(vrs[0]?.values?.[0]?.[0]);
    const sP = parseMoney(vrs[1]?.values?.[0]?.[0]);
    const sJ = parseMoney(vrs[2]?.values?.[0]?.[0]);
    const sElodie = parseMoney(vrs[3]?.values?.[0]?.[0]);

    // 4. Lire les lignes à conserver depuis l'onglet déjà dupliqué
    const keptRanges = [
  `${moisSuivant}!A13:C13`,   // Épargne ancien solde
  `${moisSuivant}!H13:J30`,   // Revenus Perso Yoann
  `${moisSuivant}!O13:Q30`,   // Revenus Joint
  `${moisSuivant}!X13:Z30`,   // Revenus Perso Élodie
  `${moisSuivant}!H33:J55`,   // Charges fixes Yoann
  `${moisSuivant}!O33:Q55`,   // Charges fixes Joint
  `${moisSuivant}!X33:Z55`,   // Charges fixes Élodie
  `${moisSuivant}!O58:O60`    // Dates budget prévisionnel Joint
];

    const keptResp = await fetch(
      buildBatchGetUrl(keptRanges, 'FORMATTED_VALUE'),
      {
        headers: {
          Authorization: 'Bearer ' + accessToken
        }
      }
    );

    if (!keptResp.ok) {
      throw new Error('Erreur lecture lignes conservées: ' + keptResp.status);
    }

    const keptJson = await keptResp.json();

    // Épargne ancien solde
    const oldEpargne =
      (keptJson.valueRanges?.[0]?.values || [])[0] || [];

    const epargneReport = [
      [
        oldEpargne[0] ? addMonths(oldEpargne[0], 1) : '',
        oldEpargne[1] || 'Ancien Solde',
        sE
      ]
    ];

    // Revenus Yoann
    const revenusPerso =
      (keptJson.valueRanges?.[1]?.values || []).map((r, idx) => {
        const row = r?.[0]
          ? [addMonths(r[0], 1), r[1] || '', r[2] || '']
          : ['', r?.[1] || '', r?.[2] || ''];

        if (idx === 0) row[2] = sP;

        return row;
      });

    // Revenus Joint
    const revenusJoint =
      (keptJson.valueRanges?.[2]?.values || []).map((r, idx) => {
        const row = r?.[0]
          ? [addMonths(r[0], 1), r[1] || '', r[2] || '']
          : ['', r?.[1] || '', r?.[2] || ''];

        if (idx === 0) row[2] = sJ;

        return row;
      });

    // Revenus Élodie
    const revenusElodie =
      (keptJson.valueRanges?.[3]?.values || []).map((r, idx) => {
        const row = r?.[0]
          ? [addMonths(r[0], 1), r[1] || '', r[2] || '']
          : ['', r?.[1] || '', r?.[2] || ''];

        if (idx === 0) row[2] = sElodie;

        return row;
      });

    // Charges fixes Yoann
    const fixesPerso =
      (keptJson.valueRanges?.[4]?.values || []).map(r =>
        r?.[0]
          ? [addMonths(r[0], 1), r[1] || '', r[2] || '']
          : r
      );

    // Charges fixes Joint
    const fixesJoint =
      (keptJson.valueRanges?.[5]?.values || []).map(r =>
        r?.[0]
          ? [addMonths(r[0], 1), r[1] || '', r[2] || '']
          : r
      );

    // Charges fixes Élodie
    const fixesElodie =
      (keptJson.valueRanges?.[6]?.values || []).map(r =>
        r?.[0]
          ? [addMonths(r[0], 1), r[1] || '', r[2] || '']
          : r
      );

// Dates des lignes budget prévisionnel Joint : O58:O60
// On ne modifie que les dates pour ne pas écraser les formules en Q58:Q60
const budgetJointDates =
  (keptJson.valueRanges?.[7]?.values || []).map(r => [
    r?.[0] ? addMonths(r[0], 1) : ''
  ]);

    // 5. Réécrire les reports, revenus et charges fixes
    const updateResp = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + accessToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: [
            {
              range: `${moisSuivant}!B1`,
              values: [[moisSuivant]]
            },
            {
              range: `${moisSuivant}!A13:C13`,
              values: epargneReport
            },

            ...(revenusPerso.length
              ? [{ range: `${moisSuivant}!H13:J30`, values: revenusPerso }]
              : []),

            ...(revenusJoint.length
              ? [{ range: `${moisSuivant}!O13:Q30`, values: revenusJoint }]
              : []),

            ...(revenusElodie.length
              ? [{ range: `${moisSuivant}!X13:Z30`, values: revenusElodie }]
              : []),

            ...(fixesPerso.length
              ? [{ range: `${moisSuivant}!H33:J55`, values: fixesPerso }]
              : []),

            ...(fixesJoint.length
              ? [{ range: `${moisSuivant}!O33:Q55`, values: fixesJoint }]
              : []),

            ...(fixesElodie.length
              ? [{ range: `${moisSuivant}!X33:Z55`, values: fixesElodie }]
              : []),
              
            ...(budgetJointDates.length
              ? [{ range: `${moisSuivant}!O58:O60`, values: budgetJointDates }]
              : [])

          ]
        })
      }
    );

    if (!updateResp.ok) {
      throw new Error('Erreur mise à jour mois suivant: ' + updateResp.status);
    }

    // 6. Nettoyer les zones mensuelles à ne pas conserver
    const clearResp = await fetch(
  `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetIdFor(year)}/values:batchClear`,
  {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ranges: [
        `${moisSuivant}!A14:D30`,    // Épargne revenus hors ancien solde
        `${moisSuivant}!A33:D50`,    // Épargne dépenses
        `${moisSuivant}!H58:K148`,   // Variables Yoann
        `${moisSuivant}!O61:R148`,   // Variables Joint réelles
        `${moisSuivant}!X58:AA148`   // Variables Élodie
      ]
    })
  }
);

if (!clearResp.ok) {
  throw new Error('Erreur nettoyage mois suivant: ' + clearResp.status);
}

// ✅ Sécurité supplémentaire : forcer l'effacement des charges variables Élodie
await sheetsUpdate(
  `${moisSuivant}!X58:AA148`,
  Array.from(
    { length: 91 },
    () => ['', '', '', '']
  ),year
);

  

    // 7. Nettoyer les caches locaux
    invalidatePeriod(year,moisSuivant);

    closeSettings();

    showToast('✅ Onglet ' + moisSuivant + ' créé !', 3000);

  } catch (e) {

    showToast('❌ ' + e.message, 4000);

    btn.disabled = false;

    document.getElementById('btn-prepare-label').textContent =
      `Préparer ${moisSuivant} ${year}`;

  }

}


function colToNumber(col) {
  let n = 0;
  for (let i = 0; i < col.length; i++) n = n * 26 + (col.charCodeAt(i) - 64);
  return n;
}
function numberToCol(n) {
  let col = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    col = String.fromCharCode(65 + r) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}
function offsetCol(col, offset) { return numberToCol(colToNumber(col) + offset); }
function isBlankCell(v) { return v === undefined || v === null || String(v).trim() === ''; }
async function findFirstEmptyTableRow(mois, compte, type, year=viewYear) {
  assertWritablePeriod(year,mois,compte);
  const table = tableFor(compte,type,year,mois);
  if (!table) throw new Error(`Tableau introuvable pour ${compte} / ${type}`);
  const range = `${mois}!${table.startCol}${table.firstRow}:${table.endCol}${table.lastRow}`;
  const data = await sheetsGet(range,year);
  if (!data) return null;
  const rows = data.values || [];
  const rowCount = table.lastRow - table.firstRow + 1;
  for (let i = 0; i < rowCount; i++) {
    const row = rows[i] || [];
    if (isBlankCell(row[0]) && isBlankCell(row[1]) && isBlankCell(row[2])) return table.firstRow + i;
  }
  throw new Error(`Aucune ligne vide disponible pour ${compte} / ${type}. Ajoute une ligne préformatée dans Google Sheets ou libère une ligne.`);
}

// ============================================================
// AJOUT DÉPENSE
// ============================================================

async function submitDepense() {
  if(document.getElementById('btn-submit').disabled)return;

const selectedCompte = getChipVal('chips-compte');
const selectedType = getChipVal('chips-type');

const compte = selectedCompte;
const type = selectedType;

  const montant = parseFloat(document.getElementById('input-montant').value);
  const libelle = document.getElementById('input-libelle').value.trim();
  const date = document.getElementById('input-date').value;

  let categorie = getChipVal('chips-cat');

  // ✅ sécurité : recalcul au moment du submit
  const autoCat = autoCategorieSmart(libelle);

  if (autoCat) {
    categorie = autoCat;
  }

  const mois = document.getElementById('input-mois').value;
  const year = Number(document.getElementById('input-year').value);
  const edit = editingTransaction;

  const errEl=document.getElementById('submit-error');
  if(!montant||isNaN(montant)){errEl.textContent='Montant invalide';errEl.classList.remove('hidden');return;}
  if(!libelle){errEl.textContent='Libellé requis';errEl.classList.remove('hidden');return;}
  errEl.classList.add('hidden');
  if(!SPREADSHEETS_BY_YEAR[year]||!MONTHS.includes(mois)||!date){errEl.textContent='Sélectionne le mois, l’année et la date';errEl.classList.remove('hidden');return;}
  if(edit && (edit.year!==year||edit.mois!==mois||edit.compte!==compte||edit.type!==type)){errEl.textContent='Pour déplacer une opération, supprime-la puis ajoute-la dans le bon compte et exercice.';errEl.classList.remove('hidden');return;}
  if(!ZONES[compte]||!ZONES[compte][type]){errEl.textContent=`Combinaison "${compte}" / "${type}" non valide`;errEl.classList.remove('hidden');return;}
  const zone=ZONES[compte][type];
  const [y,m,d]=date.split('-');
  const dateStr=`${d}/${m}/${y}`;
  const row=compte==='Épargne'?[dateStr,libelle,montant]:[dateStr,libelle,montant,categorie];
  const btn=document.getElementById('btn-submit');
  btn.disabled=true; document.getElementById('btn-submit-label').textContent='Enregistrement...';
  try {
    assertWritablePeriod(year,mois,compte);
    const table = tableFor(compte,type,year,mois);
    if (!table) throw new Error(`Tableau introuvable pour ${compte} / ${type}`);

    let targetRow;

if (edit) {
  targetRow = edit.sheetRow;
} else {
  targetRow = await findFirstEmptyTableRow(mois, compte, type,year);
}

if (!targetRow) {
  btn.disabled = false;
  document.getElementById('btn-submit-label').textContent = 'Enregistrer';
  return;
}

const endCol = offsetCol(table.startCol, row.length - 1);

const result = await sheetsUpdate(
  `${mois}!${table.startCol}${targetRow}:${endCol}${targetRow}`,
  [row],year
);
    if (!result) {
      btn.disabled=false;
      document.getElementById('btn-submit-label').textContent='Enregistrer';
      return;
    }
    if(navigator.vibrate) navigator.vibrate(50);
    closeModal(true);

showToast(
  `${edit?'✅ Opération modifiée':'✅ Enregistré'} — ${mois} ${year}`
);

editingTransaction = null;

invalidatePeriod(year,mois);
if(isViewedPeriod(mois,year))await loadMonth(mois,year);
  } catch(e) {errEl.textContent='Erreur: '+e.message;errEl.classList.remove('hidden');
  } finally {btn.disabled=false;document.getElementById('btn-submit-label').textContent='Enregistrer';}
}

// ============================================================
// HELPERS
// ============================================================
// ============================================================
// AUTO CATEGORIE (SAFE)
// ============================================================

function autoCategorieSmart(libelle) {
  if (!libelle) return null;

  const l = libelle.trim().toLowerCase();

  if (l.includes("leclerc") || l.includes("carrefour") || l.includes("intermarch"))
    return "Courses";

  if (l.includes("total") || l.includes("essence") || l.includes("station"))
    return "Carburant/transport";

  if (l.includes("pharmacie") || l.includes("médecin"))
    return "Santé";

  if (l.includes("restaurant") || l.includes("ciné") || l.includes("netflix"))
    return "Loisir";

  return null; // important → ne force pas
}


function fmt(val) {
  if(val===null||val===undefined||isNaN(val)) return '—';
  return (val<0?'−':'')+Math.abs(val).toLocaleString('fr-FR',{minimumFractionDigits:0,maximumFractionDigits:2})+' €';
}

function parseDate(d) {
  if(!d && d!==0) return null;
  // Serial Excel (nombre entier comme 46977)
  if(typeof d==='number') {
    return new Date(Date.UTC(1899, 11, 30) + d * 86400000);
  }
  // Format DD/MM/YYYY
  if(typeof d==='string' && d.match(/^\d{2}\/\d{2}\/\d{4}$/)) {
    const[day,m,y]=d.split('/');
    return new Date(parseInt(y),parseInt(m)-1,parseInt(day));
  }
  // Format ISO YYYY-MM-DD
  if(typeof d==='string' && d.match(/^\d{4}-\d{2}-\d{2}/)) return new Date(d);
  // Format YYYY-MM-DDThh:mm:ss
  if(typeof d==='string' && d.includes('T')) return new Date(d);
  return null;
}

function fmtDate(d) {
  if(!d) return '';
  try {
    const date=parseDate(d);
    if(!date||isNaN(date)) return d;
    return date.toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
  } catch{return d;}
}

function escHtml(s){return(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function getChipVal(gid){const s=document.querySelector(`#${gid} .chip.selected`);return s?s.dataset.val:'';}

function getIconClass(cat,isIncome){
  if(isIncome) return 'income';
  const c=(cat||'').toLowerCase();
  if(c.includes('cours')||c.includes('alim')||c.includes('leclerc')||c.includes('carrefour')) return 'courses';
  if(c.includes('carbu')||c.includes('transport')||c.includes('essence')) return 'transport';
  if(c.includes('santé')||c.includes('médec')||c.includes('pharmac')) return 'sante';
  if(c.includes('loisir')||c.includes('vacance')||c.includes('cadeau')) return 'loisir';
  if(c.includes('fix')||c.includes('pret')||c.includes('crèche')) return 'fix';
  return 'autre';
}

function getIcon(cat,isIncome){
  if(isIncome) return 'ti-arrow-down-circle';
  const c=(cat||'').toLowerCase();
  if(c.includes('cours')||c.includes('alim')) return 'ti-shopping-cart';
  if(c.includes('carbu')||c.includes('essence')) return 'ti-gas-station';
  if(c.includes('santé')||c.includes('médec')) return 'ti-heart-rate-monitor';
  if(c.includes('loisir')) return 'ti-confetti';
  if(c.includes('pret')||c.includes('prêt')) return 'ti-building-bank';
  if(c.includes('crèche')) return 'ti-school';
  if(c.includes('cadeau')) return 'ti-gift';
  if(c.includes('animal')||c.includes('vét')) return 'ti-paw';
  return 'ti-receipt';
}

function showToast(msg,duration=2500){
  const t=document.getElementById('toast');
  t.textContent=msg; t.classList.remove('hidden');
  setTimeout(()=>t.classList.add('hidden'),duration);
}

function openModal(){
  if(navigationBusy)return;
  const today=new Date();
  document.getElementById('input-date').value=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  document.getElementById('input-mois').disabled=false;
  document.getElementById('input-year').disabled=false;
  document.getElementById('input-mois').value=getViewMonthName();
  document.getElementById('input-year').value=String(viewYear);
  document.getElementById('modal').classList.add('open');
  document.getElementById('submit-error').classList.add('hidden');
  document.getElementById('input-montant').value='';
  document.getElementById('input-libelle').value='';
  updateTypeChoicesForCompte();
  applyUserMode();
  // forcer un compte valide
const firstVisible = Array.from(document.querySelectorAll('#chips-compte .chip'))
  .find(c => c.style.display !== 'none');

if (firstVisible) {
  document.querySelectorAll('#chips-compte .chip').forEach(c => c.classList.remove('selected'));
  firstVisible.classList.add('selected');
}
}


function closeModal(force=false) {
  if(!force&&document.getElementById('btn-submit').disabled)return;
  document.getElementById('modal').classList.remove('open');

  editingTransaction = null;
  document.getElementById('input-mois').disabled=false;
  document.getElementById('input-year').disabled=false;

  const submitLabel = document.getElementById('btn-submit-label');

  if (submitLabel) {
    submitLabel.textContent = 'Enregistrer';
  }
}


function updateTypeChoicesForCompte() {
  const compte = getChipVal('chips-compte');

const allowedTypes = {
  'Compte Joint': ['Charge variable', 'Charge fixe', 'Revenu'],
  'Compte Perso': ['Charge variable', 'Charge fixe', 'Revenu'],
  'Compte Perso Elodie': ['Charge variable', 'Charge fixe', 'Revenu'],
  'Épargne': ['Revenu', 'Dépense']
};


  const allowed = allowedTypes[compte] || [];
  const chips = Array.from(document.querySelectorAll('#chips-type .chip'));
  let selectedStillVisible = false;

  chips.forEach(chip => {
    const isAllowed = allowed.includes(chip.dataset.val);
    chip.style.display = isAllowed ? '' : 'none';

    if (!isAllowed) chip.classList.remove('selected');
    if (isAllowed && chip.classList.contains('selected')) selectedStillVisible = true;
  });

  if (!selectedStillVisible) {
    const firstAllowedChip = chips.find(chip => allowed.includes(chip.dataset.val));
    if (firstAllowedChip) firstAllowedChip.classList.add('selected');
  }
}

function applyUserMode() {

  const chips = document.querySelectorAll('#chips-compte .chip');

  chips.forEach(chip => {

    const val = chip.dataset.val;

    if (USER_MODE === 'TOI') {
      if (val === 'Compte Perso Elodie') {
        chip.style.display = 'none';
      }
    }

    if (USER_MODE === 'ELODIE') {
      if (val === 'Compte Perso' || val === 'Épargne') {
        chip.style.display = 'none';
      }
    }

  });

}

async function clearCacheAndReconnect() {
  const ok = confirm("Cette action va vider le cache local, supprimer la session Google actuelle et relancer une connexion propre.\n\nContinuer ?");
  if (!ok) return;
  try {
    showToast('🧹 Nettoyage du cache...', 2000);
    localStorage.removeItem('gtoken'); localStorage.removeItem('gtoken_expiry');
    Object.keys(localStorage).forEach(key => { if (key.indexOf('cache_rows_') === 0 || key.indexOf('cache_soldes_') === 0 || key.indexOf('cache_budgets_') === 0 || key === 'last_alerts') localStorage.removeItem(key); });
    sheetData = {}; accessToken = null;
    if ('caches' in window) { const cacheNames = await caches.keys(); await Promise.all(cacheNames.map(name => caches.delete(name))); }
    if ('serviceWorker' in navigator) { const registrations = await navigator.serviceWorker.getRegistrations(); await Promise.all(registrations.map(reg => reg.unregister())); }
    showToast('✅ Cache vidé. Reconnexion...', 1500);
    setTimeout(() => { login(); }, 800);
  } catch (e) { showToast('❌ Erreur nettoyage : ' + e.message, 4000); }
}


function updateAppVersionDisplay() {
  const versionEl = document.getElementById('app-version-value');
  if (versionEl) versionEl.textContent = APP_VERSION + ' · ' + DATA_SCHEMA_VERSION;
}

function setUserMode(mode) {

  USER_MODE = mode;

  localStorage.setItem(
    'force_user_mode',
    mode
  );

  applyUserTabs();

  if (USER_MODE === 'ELODIE') {
    currentCompteFilter = 'Compte Perso Elodie';
  } else {
    currentCompteFilter = 'Compte Joint';
  }

  document.querySelectorAll('.compte-tab').forEach(tab => {
    tab.classList.toggle(
      'active',
      tab.dataset.compte === currentCompteFilter
    );
  });

  const mois = getViewMonthName();

  if (viewRows()) {

    renderTransactions(viewRows());
    renderStats(viewRows());
    renderChart(mois);
    loadSoldes(mois);

  }

}

function initTransactionSwipeEvents() {
  const container = document.getElementById('tx-list');

  if (!container) return;

  let startX = 0;
  let currentSwipe = null;

  container.addEventListener('touchstart', e => {
    const swipe = e.target.closest('.tx-swipe');

    if (!swipe) return;

    startX = e.touches[0].clientX;
    currentSwipe = swipe;
  }, { passive: true });

  container.addEventListener('touchend', e => {
    if (!currentSwipe) return;

    const endX = e.changedTouches[0].clientX;
    const dx = endX - startX;

    document.querySelectorAll('.tx-swipe.open').forEach(el => {
      if (el !== currentSwipe) {
        el.classList.remove('open');
      }
    });

    if (dx < -50) {
      currentSwipe.classList.add('open');
    } else if (dx > 30) {
      currentSwipe.classList.remove('open');
    }

    currentSwipe = null;
  }, { passive: true });

  container.addEventListener('click', e => {

    const editBtn = e.target.closest('.tx-edit');

    if (editBtn) {
      const key = editBtn.dataset.key;
      openEditTransaction(key);
      return;
    }

    const delBtn = e.target.closest('.tx-delete');

    if (delBtn) {
      const key = delBtn.dataset.key;
      deleteTransactionByKey(key);
    }

  });
}

// ============================================================
// EVENTS
// ============================================================
document.getElementById('btn-login').addEventListener('click',login);
document.getElementById('btn-logout').addEventListener('click',logout);
document.getElementById('btn-settings').addEventListener('click',openSettings);
document.getElementById('btn-save-settings').addEventListener('click',saveSettingsHandler);
document.getElementById('btn-prepare-month').addEventListener('click',prepareNextMonth);
document.getElementById('btn-clear-cache-reconnect').addEventListener('click', clearCacheAndReconnect);
document.getElementById('btn-reset-profile-passwords').addEventListener('click', () => {
  const ok = confirm(
    "Cette action va supprimer les mots de passe des profils Yoann et Élodie sur cet appareil uniquement.\n\nContinuer ?"
  );

  if (!ok) return;

  localStorage.removeItem('pwd_TOI');
  localStorage.removeItem('pwd_ELODIE');

  showToast('✅ Mots de passe profils réinitialisés');

  setTimeout(() => {
    location.reload();
  }, 800);
});
document.getElementById('btn-month-prev').addEventListener('click',()=>changeMonth(-1));
document.getElementById('btn-month-next').addEventListener('click',()=>changeMonth(+1));
for(const id of ['header-year','input-year']) {const sel=document.getElementById(id);sel.innerHTML=AVAILABLE_YEARS.map(y=>`<option value="${y}">${y}</option>`).join('');}
document.getElementById('header-year').addEventListener('change',e=>changeYear(e.target.value));

// Swipe gauche/droite pour changer de mois
(function() {
  let startX = 0;
  let startY = 0;

  const app = document.getElementById('app');

  app.addEventListener('touchstart', e => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  // Verrouille les gestes clairement horizontaux : iOS ne doit pas
  // déplacer physiquement toute la page pendant un changement de mois.
  app.addEventListener('touchmove', e => {
    if (e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      e.preventDefault();
    }
  }, { passive: false });

  app.addEventListener('touchend', e => {

    // Ignorer si un modal est ouvert
    if (document.getElementById('modal').classList.contains('open')) return;
    if (document.getElementById('modal-settings').classList.contains('open')) return;

    // ✅ Important :
    // Dans l'onglet Dépenses, on réserve le swipe aux opérations
    const activeScreen = document.querySelector('.screen.active');

    if (activeScreen && activeScreen.id === 'screen-transactions') {
      return;
    }

    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;

    // Ignorer si c'est un scroll vertical ou un mouvement trop court
    if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) < 60) return;

    if (dx < 0) {
      changeMonth(+1); // swipe gauche → mois suivant
    } else {
      changeMonth(-1); // swipe droit → mois précédent
    }

  }, { passive: true });
})();

document.getElementById('modal-settings').addEventListener('click',e=>{if(e.target===document.getElementById('modal-settings'))closeSettings();});
document.getElementById('btn-submit').addEventListener('click',submitDepense);
initTransactionSwipeEvents();
document.getElementById('modal').addEventListener('click',e=>{if(e.target===document.getElementById('modal'))closeModal();});

document.getElementById('bottom-add').addEventListener('click', openModal);

document.querySelectorAll('.nav-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.nav-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
    btn.classList.add('active');
    const screen=btn.dataset.screen;
    document.getElementById('screen-'+screen).classList.add('active');
    if(screen==='annuel') loadAnnuel();
  });
});

document.querySelectorAll('.compte-tab').forEach(tab => {

  tab.addEventListener('click', () => {

    const val = tab.dataset.compte;

    // 🔐 sécurité utilisateur
    if (USER_MODE === 'ELODIE' && (val === 'Compte Perso' || val === 'Épargne')) {
      showToast("Accès non autorisé");
      return;
    }

    document.querySelectorAll('.compte-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    currentCompteFilter = val;

    const mois = getViewMonthName();
    if (viewRows()) renderTransactions(viewRows());

  });

});

document.querySelectorAll('#chart-tabs .chart-tab').forEach(tab=>{
  tab.addEventListener('click',()=>{
    document.querySelectorAll('.chart-tab').forEach(t=>t.classList.remove('active'));
    tab.classList.add('active'); currentChartCompte=tab.dataset.compte;
    renderChart(getViewMonthName());
  });
});

document.querySelectorAll('.chips').forEach(group=>{
  group.addEventListener('click',e=>{
    const chip=e.target.closest('.chip'); if(!chip) return;
    group.querySelectorAll('.chip').forEach(c=>c.classList.remove('selected'));
    chip.classList.add('selected');

    if (group.id === 'chips-compte') {
      updateTypeChoicesForCompte();
    }
  });
});

// ============================================================
// AUTO CATEGORIE TRIGGER (SAFE)
// ============================================================

const inputLib = document.getElementById('input-libelle');

if (inputLib) {
  inputLib.addEventListener('input', (e) => {

    const cat = autoCategorieSmart(e.target.value);

    if (!cat) return; // si inconnu → ne rien faire

    document.querySelectorAll('#chips-cat .chip').forEach(chip => {
      chip.classList.toggle('selected', chip.dataset.val === cat);
    });

  });
}
// Détection offline/online
window.addEventListener('online',()=>{ showToast('✅ Connexion rétablie'); sheetData={}; loadMonth(getViewMonthName()); });
window.addEventListener('offline',()=>{ showToast('📡 Hors-ligne — données en cache',3000); });

function applyUserTabs() {

  document.querySelectorAll('.compte-tab').forEach(tab => {

    const val = tab.dataset.compte;

    if (USER_MODE === 'TOI') {

      // cacher Perso Elodie
      if (val === 'Compte Perso Elodie') {
        tab.style.display = 'none';
      } else {
        tab.style.display = '';
      }

    }

    if (USER_MODE === 'ELODIE') {

      // cacher TON perso + épargne
      if (val === 'Compte Perso' || val === 'Épargne') {
        tab.style.display = 'none';
      } else {
        tab.style.display = '';
      }

    }

  });

}

// ============================================================
// INIT
// ============================================================
registerSW();
updateAppVersionDisplay();

USER_MODE =
  localStorage.getItem('force_user_mode') || 'TOI';

checkAuth();