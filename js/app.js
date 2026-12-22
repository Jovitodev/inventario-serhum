import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=30';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ================= Constantes ================= */
const STATUS = {
  em_uso:     { label: 'Em uso',      color: 'blue',   hex: '#2e90fa', icon: 'user-check' },
  disponivel: { label: 'Disponível',  color: 'green',  hex: '#12b76a', icon: 'package-check' },
  avaliacao:  { label: 'Avaliação',   color: 'purple', hex: '#9e5cf7', icon: 'clipboard-check' },
  manutencao: { label: 'Manutenção',  color: 'amber',  hex: '#f79009', icon: 'wrench' },
  baixa:      { label: 'Baixa',       color: 'gray',   hex: '#7d8398', icon: 'archive' },
};
const TIPO = {
  notebook: { label: 'Notebook', icon: 'laptop', prefix: 'NBK' },
  celular:  { label: 'Celular',  icon: 'smartphone', prefix: 'CEL' },
};
const KNOWN_BRANDS = ['DELL','HP','LENOVO','ACER','ASUS','APPLE','SAMSUNG','MOTOROLA','XIAOMI','LG','POSITIVO','MULTILASER','REALME','NOKIA','INFINIX','VAIO','MICROSOFT'];

const FIELDS = [
  { k: 'patrimonio', label: 'Patrimônio', req: true },
  { k: 'marca', label: 'Marca', list: 'brands' },
  { k: 'modelo', label: 'Modelo', list: 'models' },
  { k: 'serial', label: 'Nº de série (S/N)' },
  { k: 'so', label: 'Sistema operacional', sel: true },
  { k: 'senha', label: 'Senha / PIN', secret: true },
  { k: 'utilizador', label: 'Utilizador atual', user: true, span: 2 },
  { k: 'sala_id', label: 'Setor / Sala', sala: true },
  // notebook
  { k: 'ram', label: 'Memória RAM', only: 'notebook', sel: true },
  { k: 'velocidade', label: 'Velocidade RAM', only: 'notebook', suffix: 'MT/s' },
  { k: 'slots', label: 'Slots usados', only: 'notebook', sel: true },
  // celular
  { k: 'imei', label: 'IMEI 1', only: 'celular' },
  { k: 'imei2', label: 'IMEI 2', only: 'celular' },
  { k: 'linha', label: 'Nº da linha', only: 'celular', ph: '(98) 9 0000-0000' },
  { k: 'operadora', label: 'Operadora', only: 'celular', list: 'operadoras' },
  { k: 'chip', label: 'ICCID do chip', only: 'celular' },
  // comum
  { k: 'armazenamento', label: 'Armazenamento', sel: true },
  { k: 'valor', label: 'Valor (R$)', type: 'number' },
];

/* ================= Estado ================= */
const state = {
  user: null, me: null,
  devices: [], admins: [], history: [], salas: [], ars: [], arManut: [],
  arTab: 'aparelhos', arF: { q: '', sala: '', due: '' },
  view: 'table',
  page: 1,
  pageSize: 20,
  filters: { q: '', tipo: '', status: '', marca: '', so: '', ram: '', flag: '', sala: '' },
  sort: { k: 'patrimonio', dir: 1 },
  kanbanTipo: '', kanbanQ: '',
  probTab: 'defeitos',
  posse: null, colab: { tab: 'pessoas', q: '', sel: null },
};

/* ================= Utils ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icons = () => window.lucide?.createIcons();
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const money = v => v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const initials = s => (s || '?').replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const patNum = p => { const m = String(p).match(/(\d+)/); return m ? +m[1] : 0; };
const ago = d => {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d`;
  return new Date(d).toLocaleDateString('pt-BR');
};
const fmtDate = d => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const statusBadge = s => { const x = STATUS[s] || STATUS.disponivel; return `<span class="badge c-${x.color}">${x.label}</span>`; };
const tipoIcon = (t, cls = 'c-primary') => `<div class="kpi-icon ${t === 'celular' ? 'c-purple' : cls}"><i data-lucide="${TIPO[t]?.icon || 'laptop'}"></i></div>`;
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ================= Toasts / Modais ================= */
function toast(type, title, msg = '') {
  const ic = { success: 'check-circle-2', error: 'x-circle', info: 'info', warn: 'triangle-alert' }[type];
  const cls = { success: 'c-green', error: 'c-red', info: 'c-primary', warn: 'c-amber' }[type];
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<div class="kpi-icon ${cls}"><i data-lucide="${ic}"></i></div><div><b>${esc(title)}</b>${msg ? `<small>${esc(msg)}</small>` : ''}</div>`;
  $('#toasts').appendChild(el); icons();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 4000);
}

function openModal(html, cls = '') {
  const wrap = $('#modal'); const m = $('.modal', wrap);
  m.className = `modal ${cls}`; m.innerHTML = html;
  wrap.classList.remove('hidden', 'closing'); icons();
  $$('[data-close]', m).forEach(b => b.onclick = closeModal);
  wrap.onmousedown = e => { if (e.target === wrap) closeModal(); };
  setTimeout(() => $('input:not([type=radio]):not([type=hidden]), select', m)?.focus(), 50);
  return m;
}
function closeModal() {
  const wrap = $('#modal'); if (wrap.classList.contains('hidden')) return;
  wrap.classList.add('closing'); setTimeout(() => wrap.classList.add('hidden'), 240);
}
function confirmBox({ title, text, ok = 'Confirmar', danger = true, icon = 'trash-2' }) {
  return new Promise(res => {
    const m = openModal(`
      <div class="modal-body">
        <div class="confirm-icon ${danger ? 'c-red' : 'c-primary'}"><i data-lucide="${icon}"></i></div>
        <div class="confirm-text"><h2>${esc(title)}</h2><p>${text}</p></div>
      </div>
      <div class="modal-foot"><button class="btn ghost" data-no>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(ok)}</button></div>`, 'sm');
    $('[data-no]', m).onclick = () => { closeModal(); res(false); };
    $('[data-yes]', m).onclick = () => { closeModal(); res(true); };
  });
}
function openDrawer(html) {
  const wrap = $('#drawer'); $('.drawer', wrap).innerHTML = html;
  wrap.classList.remove('hidden', 'closing'); icons();
  wrap.onmousedown = e => { if (e.target === wrap) closeDrawer(); };
  $$('[data-close]', wrap).forEach(b => b.onclick = closeDrawer);
}
function closeDrawer() {
  const wrap = $('#drawer'); if (wrap.classList.contains('hidden')) return;
  wrap.classList.add('closing'); setTimeout(() => wrap.classList.add('hidden'), 280);
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeDrawer(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#globalSearch')?.focus(); }
});

/* ================= Análise de problemas ================= */
function issuesOf(d, all = state.devices) {
  const out = [];
  const marca = (d.marca || '').trim().toUpperCase();
  const modelo = (d.modelo || '').toUpperCase();
  if (!marca) out.push('Marca não informada');
  else if (!KNOWN_BRANDS.includes(marca)) out.push(`Marca suspeita: "${d.marca}"`);
  if (marca === 'DELL' && /THINKPAD|IDEAPAD/.test(modelo)) out.push('Modelo Lenovo cadastrado como DELL');
  if ((marca === 'HP' || marca === 'LENOVO') && /INSPIRON|VOSTRO|LATITUDE/.test(modelo)) out.push('Modelo Dell com outra marca');
  if (!d.modelo || /n[aã]o identificado/i.test(d.modelo)) out.push('Modelo não identificado');
  if (!d.so) out.push('Sistema operacional não informado');
  if (!d.serial || /sem numera/i.test(d.serial)) out.push('Sem número de série');
  else {
    const dup = all.filter(x => x.id !== d.id && x.serial && norm(x.serial) === norm(d.serial));
    if (dup.length) out.push(`Serial repetido em ${dup.map(x => x.patrimonio).join(', ')}`);
  }
  if (d.tipo === 'notebook') {
    if (!d.ram) out.push('RAM não informada');
    else if (/sem/i.test(d.ram)) out.push('Sem memória RAM');
    const m = String(d.slots || '').match(/(\d+)\s*de\s*(\d+)/i);
    if (m && +m[1] > +m[2]) out.push(`Slots inválidos (${d.slots})`);
  }
  if (d.tipo === 'celular' && !d.imei) out.push('IMEI não informado');
  if (d.status === 'em_uso' && !d.utilizador) out.push('Em uso sem utilizador');
  if (d.status !== 'em_uso' && d.utilizador && d.status !== 'manutencao') out.push('Tem utilizador mas não está "Em uso"');
  if (/n[aã]o identificad/i.test(d.senha || '')) out.push('Senha não identificada');
  if (d.utilizador && d.utilizador.includes('?')) out.push('Utilizador incerto');
  return out;
}
const hasDefect = d => !!(d.defeitos && d.defeitos.trim());

/* ================= Auth ================= */
let authMode = 'login';
function showScreen(id) {
  ['auth', 'denied', 'app'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id));
  $('#splash').classList.add('out');
  icons();
}
function setAuthMode(mode) {
  authMode = mode;
  $$('.auth-tabs button').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('#authSubmit span').textContent = mode === 'login' ? 'Entrar' : 'Criar minha senha';
  $('#authHint').textContent = mode === 'login'
    ? 'Acesso restrito a administradores cadastrados.'
    : 'Use o e-mail liberado e o código de convite que você recebeu por e-mail. O código vale uma única vez.';
  $('#codeField').classList.toggle('hidden', mode === 'login');
  $('[name=convite]').required = mode !== 'login';
  $('#forgotBtn').classList.toggle('hidden', mode !== 'login');
  $('[name=password]').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
}
$$('.auth-tabs button').forEach(b => b.onclick = () => setAuthMode(b.dataset.mode));
$$('[data-eye]').forEach(b => b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password'; });

$('#authForm').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const email = String(f.get('email')).trim().toLowerCase(), password = String(f.get('password'));
  const btn = $('#authSubmit'); btn.disabled = true;
  const old = btn.innerHTML; btn.innerHTML = '<i data-lucide="loader-2" class="spin"></i> Aguarde…'; icons();
  try {
    if (authMode === 'login') {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else {
      const convite = String(f.get('convite') || '').trim().toUpperCase();
      if (!convite) throw new Error('Informe o código de convite recebido por e-mail.');
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { convite }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) { toast('success', 'Conta criada!', 'Agora entre com o seu e-mail e a senha que você criou.'); setAuthMode('login'); }
    }
  } catch (err) {
    const msg = /Invalid login/i.test(err.message) ? 'E-mail ou senha incorretos.'
      : /Email not confirmed/i.test(err.message) ? 'Confirme seu e-mail pelo link recebido antes de entrar.'
      : /already registered/i.test(err.message) ? 'Este e-mail já tem conta. Use "Entrar".'
      : /saving new user|não foi liberado|convite inválido/i.test(err.message) ? 'E-mail não liberado ou código de convite inválido. Confira o código recebido no e-mail de convite.'
      : err.message;
    toast('error', 'Não foi possível continuar', msg);
    $('.auth-card').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 });
  } finally { btn.disabled = false; btn.innerHTML = old; icons(); }
};
$('#forgotBtn').onclick = async () => {
  const email = $('[name=email]').value.trim();
  if (!email) return toast('warn', 'Informe seu e-mail', 'Digite o e-mail no campo acima.');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  error ? toast('error', 'Erro', error.message) : toast('success', 'E-mail enviado', 'Verifique sua caixa de entrada para redefinir a senha.');
};
$$('[data-logout]').forEach(b => b.onclick = async () => { await sb.auth.signOut(); });

function askNewPassword() {
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="key-round"></i></div><div><h2>Nova senha</h2><p>Defina a nova senha da sua conta</p></div></div>
    <form class="modal-body" id="pwForm"><label class="field"><span>Nova senha</span><input class="input" type="password" name="pw" minlength="6" required autocomplete="new-password"></label></form>
    <div class="modal-foot"><button class="btn primary" form="pwForm">Salvar senha</button></div>`, 'sm');
  $('#pwForm', m).onsubmit = async e => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: e.target.pw.value });
    if (error) return toast('error', 'Erro', error.message);
    closeModal(); toast('success', 'Senha alterada');
  };
}

let booted = false, entering = false;
sb.auth.onAuthStateChange(async (event, session) => {
  if (event === 'PASSWORD_RECOVERY') setTimeout(askNewPassword, 400);
  if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
  const email = session?.user?.email?.toLowerCase();
  if (!session) { state.user = null; booted = false; showScreen('auth'); return; }
  if ((booted || entering) && state.user?.email === email) return;
  state.user = session.user;
  entering = true;
  setTimeout(() => enterApp().finally(() => { entering = false; }), 0);
});

async function enterApp() {
  const { data: isAdmin, error } = await sb.rpc('inv_is_admin');
  if (error || !isAdmin) { $('#deniedEmail').textContent = state.user.email; showScreen('denied'); return; }
  booted = true;
  await loadAll();
  state.me = state.admins.find(a => a.email === state.user.email.toLowerCase()) || { email: state.user.email, role: 'admin' };
  $('#meName').textContent = state.me.nome || state.me.email.split('@')[0];
  $('#meRole').textContent = state.me.role === 'owner' ? 'Administrador principal' : 'Administrador';
  $('#meAvatar').textContent = initials(state.me.nome || state.me.email);
  showScreen('app');
  route();
  toast('success', `Olá, ${(state.me.nome || state.me.email).split(' ')[0]}!`, `${state.devices.length} dispositivos carregados.`);
}

/* ================= Dados ================= */
async function loadAll() {
  const [d, a, s, ar, am] = await Promise.all([
    sb.from('inv_devices').select('*'),
    sb.from('inv_admins').select('*').order('created_at'),
    sb.from('inv_salas').select('*').order('nome'),
    sb.from('inv_ar').select('*').order('codigo'),
    sb.from('inv_ar_manutencoes').select('*').order('data', { ascending: false }),
  ]);
  if (d.error) toast('error', 'Erro ao carregar dispositivos', d.error.message);
  state.salas = s.data || []; sortSalas();
  state.ars = ar.data || [];
  state.arManut = am.data || [];
  state.devices = (d.data || []).sort((x, y) => patNum(x.patrimonio) - patNum(y.patrimonio) || x.patrimonio.localeCompare(y.patrimonio));
  state.admins = a.data || [];
  updateBadges();
}
async function loadHistory(deviceId) {
  let q = sb.from('inv_history').select('*').order('created_at', { ascending: false }).limit(deviceId ? 50 : 200);
  if (deviceId) q = q.eq('device_id', deviceId);
  const { data, error } = await q;
  if (error) toast('error', 'Erro no histórico', error.message);
  return data || [];
}
function updateBadges() {
  $('#navCount').textContent = state.devices.length || '';
  const p = state.devices.filter(hasDefect).length;
  $('#navProblems').textContent = p || '';
  $('#navSalas').textContent = state.salas.length || '';
  $('#navAr').textContent = state.ars.filter(a => ['vencida', 'proxima'].includes(arDue(a).state)).length || '';
}
const salaName = id => state.salas.find(s => s.id === id)?.nome || '';
const sortSalas = () => state.salas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
const uniq = k => [...new Set(state.devices.map(d => (d[k] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

/* Opções fixas do formulário */
const OPTS = {
  so: { notebook: ['Windows 10', 'Windows 11', 'Linux'], celular: ['Android', 'iOS'] },
  ram: ['4GB', '6GB', '8GB', '10GB', '12GB', '16GB'],
  slots: ['1 de 2', '2 de 2'],
  armazenamento: { notebook: ['240GB', '500GB', '1TB'], celular: ['64GB', '128GB', '256GB', '512GB'] },
};
const optsFor = (k, tipo) => Array.isArray(OPTS[k]) ? OPTS[k] : (OPTS[k]?.[tipo] || []);
// Converte valores antigos da planilha (ex.: "W11 Home", "8 GB") para a opção padrão
function mapOpt(k, v) {
  if (v == null || v === '') return '';
  const s = String(v).toUpperCase().replace(/\s+/g, '');
  if (k === 'so') {
    if (/^W(IN(DOWS)?)?11/.test(s)) return 'Windows 11';
    if (/^W(IN(DOWS)?)?10/.test(s)) return 'Windows 10';
    if (/LINUX|UBUNTU/.test(s)) return 'Linux';
    if (/ANDROID/.test(s)) return 'Android';
    if (/^IOS/.test(s)) return 'iOS';
  }
  if (k === 'ram' || k === 'armazenamento') { const m = s.match(/^(\d+)(GB|TB)$/); if (m) return m[1] + m[2]; }
  if (k === 'slots') { const m = s.match(/^(\d)DE(\d)$/); if (m) return `${m[1]} de ${m[2]}`; }
  return String(v).trim();
}
// Nomes de colaboradores: utilizadores atuais + quem já apareceu no histórico de posse
function colabNames() {
  const m = new Map();
  const add = n => { n = String(n || '').trim(); if (n && !m.has(norm(n))) m.set(norm(n), n); };
  state.devices.forEach(d => add(d.utilizador));
  (state.posse || []).forEach(h => { const c = h.alteracoes?.utilizador; if (c) { add(c.de); add(c.para); } });
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/* ================= Router ================= */
const routes = { dashboard: renderDashboard, dispositivos: renderDevices, kanban: renderKanban, salas: renderSalas, colaboradores: renderColaboradores, ar: renderAr, problemas: renderProblems, historico: renderHistory, admins: renderAdmins };
function route() {
  if (!booted) return;
  const r = (location.hash.replace('#/', '') || 'dashboard').split('?')[0];
  const fn = routes[r] || renderDashboard;
  $$('.sidebar nav a').forEach(a => a.classList.toggle('active', a.dataset.route === r));
  closeSide();
  const act = $('.sidebar nav a.active'); if ($('#mTitle')) $('#mTitle').textContent = act ? act.textContent.replace(/\d+/g, '').trim() : 'Inventário';
  const v = $('#view'); v.style.animation = 'none'; v.offsetHeight; v.style.animation = '';
  fn(v); icons();
}
window.addEventListener('hashchange', route);
const go = (r, filters) => { if (filters) state.page = 1; if (filters) Object.assign(state.filters, { q: '', tipo: '', status: '', marca: '', so: '', ram: '', flag: '', sala: '' }, filters); location.hash = '#/' + r; if (location.hash === '#/' + r) route(); };

/* ================= Dashboard ================= */
function renderDashboard(v) {
  const D = state.devices;
  const count = f => D.filter(f).length;
  const total = D.length || 1;
  const defects = D.filter(hasDefect);
  const incons = D.filter(d => issuesOf(d).length);
  const ok = count(d => !hasDefect(d) && !issuesOf(d).length);
  const health = Math.round(ok / total * 100);
  const valor = D.reduce((s, d) => s + (+d.valor || 0), 0);
  const acLate = state.ars.filter(a => ['vencida', 'proxima'].includes(arDue(a).state));
  const nAr = state.ars.length || 1;
  const kpis = [
    { l: 'Total de dispositivos', v: D.length, i: 'boxes', hex: '#5b5bf0', sub: `${state.salas.length} sala(s) cadastrada(s)`, go: () => go('dispositivos', {}) },
    { l: 'Notebooks', v: count(d => d.tipo === 'notebook'), i: 'laptop', hex: '#2e90fa', of: total, go: () => go('dispositivos', { tipo: 'notebook' }) },
    { l: 'Celulares', v: count(d => d.tipo === 'celular'), i: 'smartphone', hex: '#9e5cf7', of: total, go: () => go('dispositivos', { tipo: 'celular' }) },
    { l: 'Disponíveis', v: count(d => d.status === 'disponivel'), i: 'package-check', hex: '#12b76a', of: total, go: () => go('dispositivos', { status: 'disponivel' }) },
    { l: 'Com defeito', v: defects.length, i: 'triangle-alert', hex: '#f04438', of: total, go: () => go('problemas') },
    { l: 'Dados inconsistentes', v: incons.length, i: 'file-warning', hex: '#f79009', of: total, go: () => { state.probTab = 'inconsistentes'; go('problemas'); } },
    { l: 'Ar-condicionados', v: state.ars.length, i: 'air-vent', hex: '#06aed4', sub: `${state.ars.filter(a => arDue(a).state === 'emdia').length} com manutenção em dia`, go: () => { state.arF.due = ''; go('ar'); } },
    { l: 'Manutenção de AC pendente', v: acLate.length, i: 'clock-alert', hex: '#f04438', of: nAr, go: () => { state.arTab = 'aparelhos'; state.arF.due = state.ars.some(a => arDue(a).state === 'vencida') ? 'vencida' : 'proxima'; go('ar'); } },
  ];
  const st = Object.entries(STATUS).map(([k, s]) => ({ k, ...s, n: count(d => d.status === k) }));
  let acc = 0;
  const grad = st.filter(s => s.n).map(s => { const a0 = acc; acc += s.n / total * 360; return `${s.hex} ${a0}deg ${acc}deg`; }).join(',') || 'var(--border) 0 360deg';
  const groupBy = key => uniq(key).map(m => ({ m, n: count(d => (d[key] || '').trim() === m) })).sort((x, y) => y.n - x.n);
  const brands = groupBy('marca').slice(0, 6), rams = groupBy('ram').slice(0, 5), sos = groupBy('so').slice(0, 4);
  const salasTop = state.salas.map(s => ({ s, n: count(d => d.sala_id === s.id) })).filter(x => x.n).sort((x, y) => y.n - x.n).slice(0, 5);
  const recent = [...D].sort((x, y) => new Date(y.updated_at) - new Date(x.updated_at)).slice(0, 6);
  const bars = (arr, attr, grad2) => { const mx = Math.max(1, ...arr.map(x => x.n)); return arr.length ? arr.map(x => `<div class="bar-row" ${attr}="${esc(x.id || x.m)}"><span title="${esc(x.m)}">${esc(x.m)}</span><div class="bar-track"><div class="bar-fill" data-w="${x.n / mx * 100}" style="background:${grad2}"></div></div><b>${x.n}</b></div>`).join('') : '<p class="muted dash-empty">Sem dados ainda.</p>'; };
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const first = (state.me?.nome || state.me?.email || '').split(/[ @.]/)[0];
  const today = (s => s[0].toUpperCase() + s.slice(1))(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
  const attention = defects.length + acLate.length;
  const healthColor = health >= 80 ? '#12b76a' : health >= 60 ? '#f79009' : '#f04438';

  v.innerHTML = `
    <div class="dash-hero">
      <div class="dash-hero-main">
        <span class="dash-date"><i data-lucide="calendar-days"></i>${today}</span>
        <h1>${hello}, ${esc(first)}!</h1>
        <p>${attention ? `Há <b>${attention}</b> item(ns) precisando de atenção: ${defects.length} dispositivo(s) com defeito${acLate.length ? ` e ${acLate.length} ar-condicionado(s) com manutenção pendente` : ''}.` : 'Tudo em ordem: nenhum defeito ou manutenção pendente.'}</p>
        <div class="dash-hero-actions">
          <button class="btn hero-btn" id="dNew"><i data-lucide="plus"></i> Novo dispositivo</button>
          <button class="btn hero-ghost" id="dProb"><i data-lucide="triangle-alert"></i> Ver problemas</button>
          <button class="btn hero-ghost" id="expBtn"><i data-lucide="download"></i> Exportar CSV</button>
        </div>
      </div>
      <div class="dash-health" title="Dispositivos sem defeito e sem dados inconsistentes">
        <div class="ring" style="--p:${health};--rc:${healthColor}"><div><b data-count="${health}">0</b><small>%</small></div></div>
        <span>Saúde do parque</span><small>${ok} de ${D.length} sem problemas</small>
      </div>
    </div>
    <div class="kpis">${kpis.map((k, i) => {
      const pct = k.of ? Math.round(k.v / k.of * 100) : null;
      return `<div class="card kpi" data-k="${i}" style="--kc:${k.hex};animation-delay:${i * 50}ms">
        <div class="kpi-top"><div class="kpi-ico"><i data-lucide="${k.i}"></i></div><i data-lucide="arrow-up-right" class="kpi-go"></i></div>
        <b data-count="${k.v}">0</b><span>${k.l}</span>
        ${pct !== null ? `<div class="kpi-bar"><div style="width:${pct}%"></div></div><small>${pct}% do total</small>` : `<small class="kpi-sub">${k.sub}</small>`}
      </div>`; }).join('')}</div>
    <div class="grid-2">
      <div class="card card-pad"><h3><span class="h3-ico"><i data-lucide="pie-chart"></i></span> Status dos dispositivos <small>clique para filtrar</small></h3>
        <div class="donut-wrap"><div class="donut" style="background:conic-gradient(${grad})"><div class="donut-center"><b>${D.length}</b><span>dispositivos</span></div></div>
        <div class="legend">${st.map(s => `<div data-st="${s.k}"><i style="background:${s.hex}"></i><span>${s.label}</span><div class="legend-bar"><div style="width:${s.n / total * 100}%;background:${s.hex}"></div></div><b>${s.n}</b></div>`).join('')}</div></div>
        <div class="dash-foot"><span><i data-lucide="wallet"></i> Valor estimado registrado</span><b>${money(valor)}</b></div>
      </div>
      <div class="card card-pad"><h3><span class="h3-ico red"><i data-lucide="bell-ring"></i></span> Alertas <small>${defects.length + acLate.length} item(ns)</small></h3>
        <div class="mini-list">${defects.length || acLate.length ? [
          ...acLate.map(a => { const du = DUE[arDue(a).state]; return `<div class="mini-item" data-ar="${a.id}"><div class="kpi-icon c-blue"><i data-lucide="air-vent"></i></div><div><b>${esc(a.codigo)} · ${esc(salaName(a.sala_id) || 'Sem sala')}</b><small>Manutenção do ar-condicionado</small></div><span class="tag c-${du.color}">${du.label}</span></div>`; }),
          ...defects.map(d => `<div class="mini-item" data-id="${d.id}"><div class="kpi-icon c-red"><i data-lucide="wrench"></i></div><div><b>${esc(d.patrimonio)} · ${esc(d.marca || '')} ${esc(d.modelo || '')}</b><small>${esc(d.defeitos)}</small></div>${statusBadge(d.status)}</div>`)].join('')
          : '<div class="dash-ok"><i data-lucide="party-popper"></i><b>Nenhum alerta</b><span>Todos os dispositivos estão sem defeitos.</span></div>'}</div>
      </div>
    </div>
    <div class="grid-3">
      <div class="card card-pad"><h3><span class="h3-ico"><i data-lucide="tag"></i></span> Por marca</h3><div class="bars">${bars(brands, 'data-marca', 'linear-gradient(90deg,#5b5bf0,#9e5cf7)')}</div>
        <h3 class="mt"><span class="h3-ico cyan"><i data-lucide="door-open"></i></span> Salas com mais dispositivos</h3><div class="bars">${bars(salasTop.map(x => ({ m: x.s.nome, n: x.n, id: x.s.id })), 'data-sala', 'linear-gradient(90deg,#06aed4,#2e90fa)')}</div></div>
      <div class="card card-pad"><h3><span class="h3-ico purple"><i data-lucide="memory-stick"></i></span> Memória RAM</h3><div class="bars">${bars(rams, 'data-ram', 'linear-gradient(90deg,#9e5cf7,#ee46bc)')}</div>
        <h3 class="mt"><span class="h3-ico green"><i data-lucide="monitor"></i></span> Sistema operacional</h3><div class="bars">${bars(sos, 'data-so', 'linear-gradient(90deg,#12b76a,#06aed4)')}</div></div>
      <div class="card card-pad"><h3><span class="h3-ico amber"><i data-lucide="activity"></i></span> Atualizados recentemente</h3><div class="mini-list">${recent.map(d => `<div class="mini-item" data-id="${d.id}">${tipoIcon(d.tipo)}<div><b>${esc(d.patrimonio)}</b><small>${esc(d.utilizador || STATUS[d.status]?.label)}</small></div><time>${ago(d.updated_at)}</time></div>`).join('')}</div></div>
    </div>`;
  $$('.kpi', v).forEach(el => el.onclick = () => kpis[el.dataset.k].go());
  $$('[data-st]', v).forEach(el => el.onclick = () => go('dispositivos', { status: el.dataset.st }));
  $$('[data-marca]', v).forEach(el => el.onclick = () => go('dispositivos', { marca: el.dataset.marca }));
  $$('[data-ram]', v).forEach(el => el.onclick = () => go('dispositivos', { ram: el.dataset.ram }));
  $$('[data-so]', v).forEach(el => el.onclick = () => go('dispositivos', { so: el.dataset.so }));
  $$('[data-sala]', v).forEach(el => el.onclick = () => { go('salas'); setTimeout(() => showSala(el.dataset.sala), 350); });
  $$('[data-id]', v).forEach(el => el.onclick = () => showDevice(el.dataset.id));
  $$('[data-ar]', v).forEach(el => el.onclick = () => showAr(el.dataset.ar));
  $('#expBtn', v).onclick = () => exportCSV(state.devices);
  $('#dNew', v).onclick = () => $('#newBtn').click();
  $('#dProb', v).onclick = () => go('problemas');
  requestAnimationFrame(() => setTimeout(() => $$('.bar-fill', v).forEach(el => el.style.width = el.dataset.w + '%'), 50));
  $$('[data-count]', v).forEach(el => countUp(el, +el.dataset.count));
}
function countUp(el, to) {
  const start = performance.now(), dur = 900;
  const step = t => { const p = Math.min(1, (t - start) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ================= Lista de dispositivos ================= */
function filtered() {
  const f = state.filters; const q = norm(f.q);
  let list = state.devices.filter(d => {
    if (f.tipo && d.tipo !== f.tipo) return false;
    if (f.status && d.status !== f.status) return false;
    if (f.marca && (d.marca || '').trim() !== f.marca) return false;
    if (f.so && (d.so || '').trim() !== f.so) return false;
    if (f.ram && (d.ram || '').trim() !== f.ram) return false;
    if (f.sala === '__none' && d.sala_id) return false;
    if (f.sala && f.sala !== '__none' && d.sala_id !== f.sala) return false;
    if (f.flag === 'defeito' && !hasDefect(d)) return false;
    if (f.flag === 'ok' && (hasDefect(d) || issuesOf(d).length)) return false;
    if (f.flag === 'inconsistente' && !issuesOf(d).length) return false;
    if (f.flag === 'sem_usuario' && d.utilizador) return false;
    if (q) {
      const hay = norm([d.patrimonio, d.marca, d.modelo, d.serial, d.utilizador, d.setor, d.so, d.ram, d.defeitos, d.imei, d.linha, d.operadora, d.observacoes, STATUS[d.status]?.label].join(' '));
      if (!q.split(/\s+/).every(w => hay.includes(w))) return false;
    }
    return true;
  });
  const { k, dir } = state.sort;
  list.sort((a, b) => {
    if (k === 'patrimonio') return (patNum(a.patrimonio) - patNum(b.patrimonio) || a.patrimonio.localeCompare(b.patrimonio)) * dir;
    if (k === 'valor') return ((+a.valor || 0) - (+b.valor || 0)) * dir;
    return String(a[k] || '').localeCompare(String(b[k] || ''), 'pt-BR', { numeric: true }) * dir;
  });
  return list;
}

function renderDevices(v) {
  const f = state.filters;
  const opt = (arr, cur, all) => `<option value="">${all}</option>` + arr.map(x => `<option ${x === cur ? 'selected' : ''} value="${esc(x)}">${esc(x)}</option>`).join('');
  v.innerHTML = `
    <div class="page-head"><div><h1>Dispositivos</h1><p>Notebooks e celulares corporativos</p></div>
      <div class="actions"><button class="btn ghost" id="expBtn"><i data-lucide="download"></i> Exportar</button><button class="btn ghost" id="impBtn"><i data-lucide="upload"></i> Importar CSV</button></div></div>
    <div class="card toolbar">
      <div class="search-local"><i data-lucide="search"></i><input class="input" id="fq" placeholder="Filtrar nesta lista…" value="${esc(f.q)}"></div>
      <div class="chips" id="tipoChips">
        <button class="chip ${!f.tipo ? 'active' : ''}" data-tipo="">Todos</button>
        <button class="chip ${f.tipo === 'notebook' ? 'active' : ''}" data-tipo="notebook"><i data-lucide="laptop"></i>Notebooks</button>
        <button class="chip ${f.tipo === 'celular' ? 'active' : ''}" data-tipo="celular"><i data-lucide="smartphone"></i>Celulares</button>
      </div>
      <button class="chip f-toggle" id="fTog"><i data-lucide="sliders-horizontal"></i>Filtros<em id="fCount"></em></button>
      <select class="input" data-f="status"><option value="">Todos os status</option>${Object.entries(STATUS).map(([k, s]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
      <select class="input" data-f="marca">${opt(uniq('marca'), f.marca, 'Todas as marcas')}</select>
      <select class="input" data-f="so">${opt(uniq('so'), f.so, 'Todos os SO')}</select>
      <select class="input" data-f="ram">${opt(uniq('ram'), f.ram, 'Toda RAM')}</select>
      <select class="input" data-f="sala"><option value="">Todas as salas</option><option value="__none" ${f.sala === '__none' ? 'selected' : ''}>Sem sala</option>${state.salas.map(s => `<option value="${s.id}" ${f.sala === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select>
      <select class="input" data-f="flag">
        <option value="">Qualquer condição</option>
        <option value="ok" ${f.flag === 'ok' ? 'selected' : ''}>✅ Sem problemas</option>
        <option value="defeito" ${f.flag === 'defeito' ? 'selected' : ''}>🔧 Com defeito</option>
        <option value="inconsistente" ${f.flag === 'inconsistente' ? 'selected' : ''}>⚠️ Dados inconsistentes</option>
        <option value="sem_usuario" ${f.flag === 'sem_usuario' ? 'selected' : ''}>👤 Sem utilizador</option>
      </select>
      <div class="seg"><button data-view="table" class="${state.view === 'table' ? 'active' : ''}" title="Tabela"><i data-lucide="table-2"></i></button><button data-view="cards" class="${state.view === 'cards' ? 'active' : ''}" title="Cartões"><i data-lucide="layout-grid"></i></button></div>
    </div>
    <div class="result-info"><span id="resInfo"></span><button class="clear-filters" id="clearF">Limpar filtros</button></div>
    <div id="list"></div>`;
  const draw = () => {
    const list = filtered();
    $('#resInfo').textContent = `${list.length} de ${state.devices.length} dispositivo(s)`;
    $('#clearF').classList.toggle('hidden', !Object.values(state.filters).some(Boolean));
    const L = $('#list');
    if (!list.length) { L.innerHTML = `<div class="card empty"><div class="kpi-icon c-gray"><i data-lucide="search-x"></i></div><b>Nada encontrado</b><span>Ajuste os filtros ou cadastre um novo dispositivo.</span></div>`; icons(); return; }
    const pages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > pages) state.page = pages;
    const from = (state.page - 1) * state.pageSize, slice = list.slice(from, from + state.pageSize);
    const view = matchMedia('(max-width: 760px)').matches ? 'cards' : state.view;
    L.innerHTML = (view === 'table' ? tableHTML(slice) : cardsHTML(slice)) + pagerHTML(list.length, from, slice.length, pages);
    bindList(L); icons();
    $$('[data-pg]', L).forEach(b => b.onclick = () => {
      const p = b.dataset.pg; state.page = p === 'prev' ? state.page - 1 : p === 'next' ? state.page + 1 : +p;
      draw(); $('#list').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const ps = $('#pgSize', L); if (ps) ps.onchange = () => { state.pageSize = +ps.value; state.page = 1; draw(); };
  };
  $('#fq').oninput = debounce(e => { if (e.isTrusted) state.page = 1; state.filters.q = e.target.value; draw(); }, 150);
  $$('[data-tipo]', v).forEach(b => b.onclick = () => { state.page = 1; state.filters.tipo = b.dataset.tipo; $$('[data-tipo]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $$('[data-f]', v).forEach(s => s.onchange = () => { state.page = 1; state.filters[s.dataset.f] = s.value; draw(); });
  $$('[data-view]', v).forEach(b => b.onclick = () => { state.view = b.dataset.view; $$('[data-view]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $('#clearF').onclick = () => { go('dispositivos', {}); };
  const fCount = () => { const n = ['status', 'marca', 'so', 'ram', 'sala', 'flag'].filter(k => state.filters[k]).length; $('#fCount').textContent = n || ''; };
  fCount(); $$('[data-f]', v).forEach(s => s.addEventListener('change', fCount));
  $('#fTog').onclick = () => $('.toolbar', v).classList.toggle('f-open');
  $('#expBtn').onclick = () => exportCSV(filtered());
  $('#impBtn').onclick = importCSV;
  draw();
}

function pagerHTML(n, from, shown, pages) {
  const p = state.page;
  const nums = [];
  for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - p) <= 1) nums.push(i); else if (nums[nums.length - 1] !== '…') nums.push('…');
  return `<div class="pager">
    <span class="pager-info">Mostrando <b>${from + 1}–${from + shown}</b> de <b>${n}</b></span>
    <div class="pager-pages">
      <button class="pg" data-pg="prev" ${p <= 1 ? 'disabled' : ''} title="Página anterior"><i data-lucide="chevron-left"></i></button>
      ${nums.map(x => x === '…' ? '<span class="pg-gap">…</span>' : `<button class="pg ${x === p ? 'active' : ''}" data-pg="${x}">${x}</button>`).join('')}
      <button class="pg" data-pg="next" ${p >= pages ? 'disabled' : ''} title="Próxima página"><i data-lucide="chevron-right"></i></button>
    </div>
    <label class="pager-size">Por página <select class="input" id="pgSize">${[10, 20, 50, 100].map(s => `<option value="${s}" ${s === state.pageSize ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  </div>`;
}
function tableHTML(list) {
  const cols = [['patrimonio', 'Patrimônio'], ['marca', 'Marca / Modelo'], ['utilizador', 'Utilizador'], ['status', 'Status'], ['ram', 'Config.'], ['senha', 'Senha'], ['defeitos', 'Condição']];
  const s = state.sort;
  return `<div class="card table-wrap"><table class="dev-table"><thead><tr>${cols.map(([k, l]) => `<th data-sort="${k}" class="${s.k === k ? 'sorted' : ''}">${l} <span class="sort">${s.k === k ? (s.dir > 0 ? '▲' : '▼') : '↕'}</span></th>`).join('')}<th></th></tr></thead><tbody>
  ${list.map((d, i) => {
    const iss = issuesOf(d);
    return `<tr data-id="${d.id}" style="animation-delay:${Math.min(i, 25) * 15}ms">
      <td><div class="pat">${tipoIcon(d.tipo)}${esc(d.patrimonio)}</div></td>
      <td><b>${esc(d.marca || '—')}</b><div class="cell-sub">${esc(d.modelo || '')}</div></td>
      <td class="wrap">${d.utilizador ? esc(d.utilizador) : `<span class="muted">${esc(d.setor || '—')}</span>`}${d.sala_id ? `<div class="cell-sub"><i data-lucide="door-open" style="width:12px;height:12px;vertical-align:-2px"></i> ${esc(salaName(d.sala_id))}</div>` : ''}</td>
      <td>${statusBadge(d.status)}</td>
      <td class="cfg-cell">${cfgCell(d)}</td>
      <td>${secretHTML(d.senha)}</td>
      <td>${hasDefect(d) ? `<span class="badge c-red plain" title="${esc(d.defeitos)}"><i data-lucide="wrench"></i>${esc(d.defeitos.length > 16 ? d.defeitos.slice(0, 16) + '…' : d.defeitos)}</span>` : iss.length ? `<span class="badge c-amber plain" title="${esc(iss.join('\n'))}"><i data-lucide="file-warning"></i>${iss.length} aviso(s)</span>` : `<span class="badge c-green plain"><i data-lucide="check"></i>OK</span>`}</td>
      <td><div class="row-actions"><button class="icon-btn" data-edit title="Editar"><i data-lucide="pencil"></i></button><button class="icon-btn danger" data-del title="Excluir"><i data-lucide="trash-2"></i></button></div></td>
    </tr>`;
  }).join('')}</tbody></table></div>`;
}
function secretHTML(s) {
  if (!s) return '<span class="muted">—</span>';
  return `<span class="secret" data-secret="${esc(s)}"><span>••••••</span><button data-reveal title="Mostrar"><i data-lucide="eye"></i></button><button data-copy title="Copiar"><i data-lucide="copy"></i></button></span>`;
}
function cardsHTML(list) {
  return `<div class="dev-grid">${list.map((d, i) => {
    const iss = issuesOf(d);
    return `<div class="card dev-card" data-id="${d.id}" style="animation-delay:${Math.min(i, 20) * 25}ms">
      <div class="dev-card-head">${tipoIcon(d.tipo)}<div><b>${esc(d.patrimonio)}</b><small>${esc(d.marca || '')} ${esc(d.modelo || '')}</small></div>${statusBadge(d.status)}</div>
      <div class="specs">${d.ram ? `<span><i data-lucide="memory-stick"></i>${esc(d.ram)}</span>` : ''}${d.armazenamento ? `<span><i data-lucide="hard-drive"></i>${esc(d.armazenamento)}</span>` : ''}${d.so ? `<span><i data-lucide="monitor"></i>${esc(d.so)}</span>` : ''}${d.linha ? `<span><i data-lucide="phone"></i>${esc(d.linha)}</span>` : ''}</div>
      ${hasDefect(d) ? `<div class="alert red"><i data-lucide="wrench"></i>${esc(d.defeitos)}</div>` : iss.length ? `<div class="alert amber"><i data-lucide="file-warning"></i>${esc(iss[0])}${iss.length > 1 ? ` (+${iss.length - 1})` : ''}</div>` : ''}
      <div class="dev-card-user"><div class="avatar">${initials(d.utilizador || d.setor || '—')}</div>${esc(d.utilizador || d.setor || 'Sem utilizador')}</div>
    </div>`;
  }).join('')}</div>`;
}
function bindList(L) {
  $$('[data-sort]', L).forEach(th => th.onclick = () => {
    const k = th.dataset.sort; state.sort = { k, dir: state.sort.k === k ? -state.sort.dir : 1 };
    renderDevicesListOnly();
  });
  $$('[data-id]', L).forEach(r => r.onclick = e => {
    if (e.target.closest('[data-secret]')) return;
    if (e.target.closest('[data-edit]')) return editDevice(r.dataset.id);
    if (e.target.closest('[data-del]')) return deleteDevice(r.dataset.id);
    showDevice(r.dataset.id);
  });
  bindSecrets(L);
}
function renderDevicesListOnly() { const sel = $('#list'); if (sel) { const ev = new Event('input'); $('#fq').dispatchEvent(ev); } }
function bindSecrets(root) {
  $$('[data-secret]', root).forEach(s => {
    $('[data-reveal]', s).onclick = e => { e.stopPropagation(); const sp = s.firstElementChild; const shown = sp.textContent !== '••••••'; sp.textContent = shown ? '••••••' : s.dataset.secret; };
    $('[data-copy]', s).onclick = async e => { e.stopPropagation(); await navigator.clipboard.writeText(s.dataset.secret); toast('info', 'Senha copiada'); };
  });
}

/* ================= Detalhe ================= */
async function showDevice(id) {
  const d = state.devices.find(x => x.id === id); if (!d) return;
  const iss = issuesOf(d);
  const kv = (l, v, full) => `<div class="${full ? 'full' : ''}"><small>${l}</small><b>${v || '—'}</b></div>`;
  const s = STATUS[d.status];
  openDrawer(`
    <div class="drawer-hero"><button class="icon-btn" data-close><i data-lucide="x"></i></button>
      <div class="kpi-icon"><i data-lucide="${TIPO[d.tipo].icon}"></i></div>
      <h2>${esc(d.patrimonio)}</h2><p>${esc(d.marca || '')} ${esc(d.modelo || '')} · ${TIPO[d.tipo].label}</p>
      <span class="badge">${s.label}</span>
    </div>
    <div class="drawer-body">
      ${hasDefect(d) ? `<div class="alert red"><i data-lucide="wrench"></i><div><b>Defeito registrado</b><br>${esc(d.defeitos)}</div></div>` : ''}
      ${iss.length ? `<div class="alert amber"><i data-lucide="file-warning"></i><div><b>Verifique os dados</b><ul>${iss.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div></div>` : ''}
      ${!hasDefect(d) && !iss.length ? `<div class="alert" style="background:var(--green-soft);color:var(--green)"><i data-lucide="shield-check"></i><b>Tudo certo com este dispositivo</b></div>` : ''}
      <div class="drawer-section"><h4>Responsável <button class="link-btn" data-posse><i data-lucide="route"></i> Histórico de posse</button></h4><div class="kv">${kv('Utilizador', esc(d.utilizador))}${kv('Setor / Sala', esc(salaName(d.sala_id) || d.setor))}${kv('Líder da sala', esc(state.salas.find(s => s.id === d.sala_id)?.lider))}</div></div>
      <div class="drawer-section"><h4>Identificação</h4><div class="kv">${kv('Nº de série', esc(d.serial))}${kv('Sistema', esc(d.so))}${kv('Senha / PIN', d.senha ? secretHTML(d.senha) : '')}${kv('Valor', money(d.valor))}</div></div>
      ${d.tipo === 'notebook'
        ? `<div class="drawer-section"><h4>Hardware</h4><div class="kv">${kv('Memória RAM', esc(d.ram))}${kv('Velocidade', esc(d.velocidade))}${kv('Slots usados', esc(d.slots))}${kv('Armazenamento', esc(d.armazenamento))}</div></div>`
        : `<div class="drawer-section"><h4>Linha e aparelho</h4><div class="kv">${kv('IMEI 1', esc(d.imei))}${kv('IMEI 2', esc(d.imei2))}${kv('Linha', esc(d.linha))}${kv('Operadora', esc(d.operadora))}${kv('ICCID', esc(d.chip))}${kv('Armazenamento', esc(d.armazenamento))}</div></div>`}
      ${d.observacoes ? `<div class="drawer-section"><h4>Observações</h4><div class="kv">${kv('', esc(d.observacoes).replace(/\n/g, '<br>'), true)}</div></div>` : ''}
      <div class="drawer-section"><h4>Histórico</h4><div class="timeline" id="devTl"><div class="skel" style="height:50px"></div></div></div>
      <small class="muted">Atualizado ${fmtDate(d.updated_at)}${d.updated_by ? ' por ' + esc(d.updated_by) : ''}</small>
    </div>
    <div class="drawer-foot"><button class="btn ghost" data-del><i data-lucide="trash-2"></i> Excluir</button><button class="btn primary" data-edit><i data-lucide="pencil"></i> Editar</button></div>`);
  const dr = $('#drawer');
  bindSecrets(dr);
  $('[data-edit]', dr).onclick = () => { closeDrawer(); setTimeout(() => editDevice(id), 200); };
  $('[data-del]', dr).onclick = () => deleteDevice(id);
  $('[data-posse]', dr).onclick = () => { closeDrawer(); Object.assign(state.colab, { tab: 'dispositivos', sel: id }); go('colaboradores'); };
  const h = await loadHistory(id);
  const tl = $('#devTl'); if (tl) { tl.innerHTML = h.length ? h.map(timelineItem).join('') : '<span class="muted">Sem alterações registradas ainda.</span>'; icons(); }
}


/* Coluna "Config.": etiquetas de RAM e armazenamento, velocidade e slots em barrinhas */
function cfgCell(d) {
  const chip = (icon, val, cls, title) => val
    ? `<span class="cfg-chip ${cls}" title="${title}"><i data-lucide="${icon}"></i>${esc(val)}</span>`
    : `<span class="cfg-chip empty" title="${title} não informado"><i data-lucide="${icon}"></i>—</span>`;
  if (d.tipo === 'celular') {
    const line = [d.operadora, d.linha].filter(Boolean).map(esc).join(' · ');
    return `<div class="cfg">${chip('hard-drive', d.armazenamento, 'disk', 'Armazenamento')}</div>${line ? `<div class="cfg-meta"><i data-lucide="phone"></i>${line}</div>` : ''}`;
  }
  const noRam = d.ram && /sem/i.test(d.ram);
  const ram = noRam ? `<span class="cfg-chip bad" title="Memória RAM"><i data-lucide="memory-stick"></i>Sem RAM</span>` : chip('memory-stick', d.ram, 'ram', 'Memória RAM');
  const m = String(d.slots || '').match(/(\d+)\s*de\s*(\d+)/i);
  let slots = '';
  if (m) {
    const used = +m[1], total = +m[2], over = used > total;
    slots = `<span class="cfg-slots${over ? ' over' : ''}" title="Slots de memória: ${used} de ${total} em uso${over ? ' (valor inconsistente)' : ''}">${Array.from({ length: Math.max(total, used) }, (_, i) => `<b class="${i < used ? 'on' : ''}"></b>`).join('')}<em>${used}/${total}</em></span>`;
  }
  const speed = d.velocidade ? `<span title="Velocidade da memória"><i data-lucide="zap"></i>${esc(d.velocidade.replace(/\s*MT\/s/i, ''))}<small>MT/s</small></span>` : '';
  return `<div class="cfg">${ram}${chip('hard-drive', d.armazenamento, 'disk', 'Armazenamento')}</div>${speed || slots ? `<div class="cfg-meta">${speed}${slots}</div>` : ''}`;
}
/* Campo de pessoa: digita livremente e recebe sugestões dos colaboradores já salvos */
function userAutocomplete(inp, people) {
  const wrap = inp.closest('.user-ac'), clear = $('.ac-clear', wrap), hint = wrap.nextElementSibling;
  let panel = null, shown = [], active = -1;
  const hl = label => { const s = norm(inp.value).trim(); const i = s ? norm(label).indexOf(s) : -1; return i < 0 ? esc(label) : esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + s.length)) + '</mark>' + esc(label.slice(i + s.length)); };
  const updHint = () => {
    const v = inp.value.trim();
    wrap.classList.toggle('has-value', !!v);
    hint.innerHTML = !v ? 'Deixe vazio se ninguém estiver usando.' : people.some(p => norm(p) === norm(v)) ? '<i data-lucide="check"></i> Colaborador já cadastrado' : '<i data-lucide="user-plus"></i> Novo colaborador: será salvo com este nome';
    hint.className = 'ac-hint' + (v && !people.some(p => norm(p) === norm(v)) ? ' new' : '');
    icons();
  };
  const close = () => { if (panel) { panel.remove(); panel = null; } active = -1; };
  const place = () => { if (!panel) return; const rc = inp.getBoundingClientRect(); const up = innerHeight - rc.bottom < 260 && rc.top > 260; panel.style.left = rc.left + 'px'; panel.style.width = rc.width + 'px'; panel.style.top = up ? '' : rc.bottom + 6 + 'px'; panel.style.bottom = up ? innerHeight - rc.top + 6 + 'px' : ''; };
  const render = () => {
    const q = norm(inp.value).trim();
    shown = people.filter(p => !q || norm(p).includes(q)).slice(0, 50);
    if (!shown.length || (shown.length === 1 && norm(shown[0]) === q)) return close();
    if (!panel) { panel = document.createElement('div'); panel.className = 'combo-panel ac-panel'; document.body.appendChild(panel); panel.onmousedown = e => e.preventDefault(); panel.onclick = e => { const el = e.target.closest('[data-k]'); if (el) pick(shown[+el.dataset.k]); }; }
    panel.innerHTML = `<div class="combo-list" style="max-height:240px">${shown.map((p, k) => `<div class="combo-opt${k === active ? ' active' : ''}" data-k="${k}"><span><span class="ac-av">${initials(p)}</span>${hl(p)}</span></div>`).join('')}</div>`;
    place();
  };
  const pick = p => { inp.value = p; close(); updHint(); inp.dispatchEvent(new Event('change', { bubbles: true })); };
  inp.addEventListener('input', () => { active = -1; render(); updHint(); });
  inp.addEventListener('focus', render);
  inp.addEventListener('blur', () => setTimeout(close, 120));
  inp.addEventListener('keydown', e => {
    if (!panel) { if (e.key === 'ArrowDown') { render(); e.preventDefault(); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; render(); panel?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(shown[active]); }
    else if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
  clear.onclick = () => { inp.value = ''; updHint(); inp.focus(); };
  inp.closest('.modal-body')?.addEventListener('scroll', place, { passive: true });
  addEventListener('resize', place);
  new MutationObserver((_, o) => { if (!inp.isConnected) { close(); o.disconnect(); } }).observe(document.body, { childList: true, subtree: true });
  updHint();
}
/* ================= Form ================= */
function nextPatrimonio(tipo) {
  const p = TIPO[tipo].prefix;
  const max = Math.max(0, ...state.devices.filter(d => d.patrimonio.toUpperCase().startsWith(p)).map(d => patNum(d.patrimonio)));
  return `${p} ${String(max + 1).padStart(2, '0')}`;
}
function deviceForm(d = null) {
  const isNew = !d;
  d = d || { tipo: 'notebook', status: 'disponivel', patrimonio: nextPatrimonio('notebook') };
  const lists = { brands: uniq('marca').concat(KNOWN_BRANDS), models: uniq('modelo'), operadoras: ['Vivo', 'Claro', 'TIM', 'Oi', ...uniq('operadora')] };
  const dl = Object.entries(lists).map(([k, arr]) => `<datalist id="dl-${k}">${[...new Set(arr)].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`).join('');
  // Setor/Sala: usa o vínculo atual ou tenta casar o texto antigo de "setor" com uma sala cadastrada
  const salaSel = d.sala_id || state.salas.find(s => d.setor && norm(s.nome) === norm(d.setor))?.id || '';
  const people = colabNames();
  const fieldHTML = f => `<label class="field ${f.span === 2 ? 'span-2' : ''}" data-only="${f.only || ''}"><span>${f.label}${f.req ? ' <b>*</b>' : ''}</span>
    ${f.secret ? `<div class="input-icon"><i data-lucide="key-round"></i><input class="input masked" type="text" name="${f.k}" value="${esc(d[f.k])}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"><button type="button" class="eye" data-eye2><i data-lucide="eye"></i></button></div>`
      : f.sel ? `<select class="input" name="${f.k}" data-sel="${f.k}" data-cur="${esc(mapOpt(f.k, d[f.k]))}"></select>`
      : f.sala ? `<select class="input" name="sala_id"><option value="">— Sem setor / sala —</option>${state.salas.map(s => `<option value="${s.id}" ${salaSel === s.id ? 'selected' : ''}>${esc(s.nome)}${s.lider ? ' · ' + esc(s.lider) : ''}</option>`).join('')}</select>`
      : f.user ? `<div class="user-ac input-icon"><i data-lucide="user-round"></i><input class="input" name="utilizador" value="${esc(d.utilizador || '')}" placeholder="Digite o nome ou escolha da lista" autocomplete="off" spellcheck="false"><button type="button" class="ac-clear" title="Limpar (sem utilizador)"><i data-lucide="x"></i></button></div><small class="ac-hint"></small>`
      : f.suffix ? `<div class="input-suffix"><input class="input" type="number" min="0" step="1" name="${f.k}" value="${esc(String(d[f.k] || '').replace(/\D/g, ''))}" placeholder="Ex.: 3200"><span>${f.suffix}</span></div>`
      : `<input class="input" name="${f.k}" ${f.type ? `type="${f.type}" step="0.01" min="0"` : ''} ${f.list ? `list="dl-${f.list}"` : ''} ${f.req ? 'required' : ''} placeholder="${esc(f.ph || '')}" value="${esc(d[f.k])}" autocomplete="off">`}</label>`;
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="${isNew ? 'plus' : 'pencil'}"></i></div><div><h2>${isNew ? 'Novo dispositivo' : 'Editar ' + esc(d.patrimonio)}</h2><p>${isNew ? 'Cadastre um notebook ou celular' : 'Altere as informações e salve'}</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <form class="modal-body" id="devForm" novalidate autocomplete="off" data-form-type="other">${dl}
      <div class="form-grid">
        <div class="type-switch">
          <label><input type="radio" name="tipo" value="notebook" ${d.tipo === 'notebook' ? 'checked' : ''}><div class="kpi-icon c-blue"><i data-lucide="laptop"></i></div><div><b>Notebook</b><small>Computador portátil</small></div></label>
          <label><input type="radio" name="tipo" value="celular" ${d.tipo === 'celular' ? 'checked' : ''}><div class="kpi-icon c-purple"><i data-lucide="smartphone"></i></div><div><b>Celular</b><small>Smartphone corporativo</small></div></label>
        </div>
        <div class="form-section">Status</div>
        <div class="status-pick">${Object.entries(STATUS).map(([k, s]) => `<label style="color:${s.hex}"><input type="radio" name="status" value="${k}" ${d.status === k ? 'checked' : ''}><i style="background:${s.hex}"></i><span style="color:var(--text)">${s.label}</span></label>`).join('')}</div>
        <div class="form-section">Dados do dispositivo</div>
        ${FIELDS.map(fieldHTML).join('')}
        <div class="form-section">Condição</div>
        <label class="field span-3"><span>Defeitos / pendências <small class="muted">(deixe vazio se estiver tudo OK)</small></span><input class="input" name="defeitos" value="${esc(d.defeitos)}" placeholder="Ex.: SEM CARREGADOR, DEFEITO NA TELA…"></label>
        <label class="field span-3"><span>Observações</span><textarea class="input" name="observacoes">${esc(d.observacoes)}</textarea></label>
      </div>
    </form>
    <div class="modal-foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="devForm" id="saveBtn"><i data-lucide="save"></i> ${isNew ? 'Cadastrar' : 'Salvar alterações'}</button></div>`);
  const form = $('#devForm', m);
  const applyTipo = () => {
    const t = form.tipo.value;
    $$('[data-only]', form).forEach(el => el.classList.toggle('hidden', !!el.dataset.only && el.dataset.only !== t));
    if (isNew) { const p = form.patrimonio; if (!p.dataset.touched) p.value = nextPatrimonio(t); }
    // Listas de opções que dependem do tipo (SO e armazenamento mudam entre notebook e celular)
    $$('[data-sel]', form).forEach(sel => {
      const k = sel.dataset.sel, cur = sel.value || sel.dataset.cur || '';
      const list = optsFor(k, t);
      const extra = cur && !list.includes(cur) ? [cur] : [];
      sel.innerHTML = `<option value="">— Selecione —</option>${[...list, ...extra].map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}`;
    });
  };
  userAutocomplete(form.utilizador, people.filter(p => !/[?\uFFFD]/.test(p)));
  form.patrimonio.oninput = () => form.patrimonio.dataset.touched = 1;
  $$('[name=tipo]', form).forEach(r => r.onchange = applyTipo); applyTipo();
  $$('[data-eye2]', form).forEach(b => b.onclick = () => { const i = b.previousElementSibling; i.classList.toggle('masked'); b.innerHTML = '<i data-lucide="' + (i.classList.contains('masked') ? 'eye' : 'eye-off') + '"></i>'; icons(); });
  form.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(form); const row = {};
    const tipo = fd.get('tipo');
    for (const [k, val] of fd.entries()) row[k] = String(val).trim() || null;
    FIELDS.filter(f => f.only && f.only !== tipo).forEach(f => row[f.k] = null);
    if (row.utilizador) { row.utilizador = row.utilizador.replace(/\s+/g, ' '); const known = people.find(p => norm(p) === norm(row.utilizador)); if (known) row.utilizador = known; }
    if (row.velocidade) row.velocidade = row.velocidade.replace(/\D/g, '') + 'MT/s';
    row.setor = row.sala_id ? salaName(row.sala_id) : null;
    row.valor = row.valor ? Number(String(row.valor).replace(',', '.')) : null;
    if (row.marca) row.marca = row.marca.toUpperCase();
    if (!row.patrimonio) { form.patrimonio.closest('.field').classList.add('invalid'); return toast('warn', 'Informe o patrimônio'); }
    row.patrimonio = row.patrimonio.toUpperCase();
    const dup = state.devices.find(x => x.patrimonio.toUpperCase() === row.patrimonio && x.id !== d.id);
    if (dup) { form.patrimonio.closest('.field').classList.add('invalid'); return toast('error', 'Patrimônio já existe', `${row.patrimonio} já está cadastrado.`); }
    if (row.status === 'em_uso' && !row.utilizador) toast('warn', 'Atenção', 'Status "Em uso" sem utilizador informado.');
    const btn = $('#saveBtn'); btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-2" class="spin"></i> Salvando…'; icons();
    const res = isNew ? await sb.from('inv_devices').insert(row).select().single() : await sb.from('inv_devices').update(row).eq('id', d.id).select().single();
    btn.disabled = false;
    if (res.error) { btn.innerHTML = 'Tentar novamente'; return toast('error', 'Erro ao salvar', res.error.message); }
    if (isNew) state.devices.push(res.data); else Object.assign(state.devices.find(x => x.id === d.id), res.data);
    state.devices.sort((x, y) => patNum(x.patrimonio) - patNum(y.patrimonio));
    updateBadges(); closeModal(); route();
    toast('success', isNew ? 'Dispositivo cadastrado' : 'Alterações salvas', res.data.patrimonio);
  };
}
const editDevice = id => deviceForm(state.devices.find(x => x.id === id));
async function deleteDevice(id) {
  const d = state.devices.find(x => x.id === id); if (!d) return;
  const ok = await confirmBox({ title: `Excluir ${d.patrimonio}?`, text: `O dispositivo <b>${esc(d.marca || '')} ${esc(d.modelo || '')}</b> será removido do inventário. Esta ação não pode ser desfeita (fica registrada no histórico).<br><br>Se ele só saiu de uso, prefira mudar o status para <b>Baixa</b>.`, ok: 'Excluir' });
  if (!ok) return;
  const { error } = await sb.from('inv_devices').delete().eq('id', id);
  if (error) return toast('error', 'Erro ao excluir', error.message);
  state.devices = state.devices.filter(x => x.id !== id);
  updateBadges(); closeDrawer(); route();
  toast('success', 'Dispositivo excluído', d.patrimonio);
}
async function quickUpdate(id, patch, msg) {
  const d = state.devices.find(x => x.id === id);
  const backup = { ...d }; Object.assign(d, patch);
  const { data, error } = await sb.from('inv_devices').update(patch).eq('id', id).select().single();
  if (error) { Object.assign(d, backup); toast('error', 'Erro ao atualizar', error.message); route(); return false; }
  Object.assign(d, data); updateBadges();
  if (msg) toast('success', msg, d.patrimonio);
  return true;
}

/* ================= Kanban ================= */
function renderKanban(v) {
  v.innerHTML = `
    <div class="page-head"><div><h1>Kanban</h1><p>Arraste os cartões entre as colunas para mudar o status</p></div></div>
    <div class="card toolbar">
      <div class="search-local"><i data-lucide="search"></i><input class="input" id="kq" placeholder="Filtrar cartões…" value="${esc(state.kanbanQ)}"></div>
      <div class="chips">
        <button class="chip ${!state.kanbanTipo ? 'active' : ''}" data-kt="">Todos</button>
        <button class="chip ${state.kanbanTipo === 'notebook' ? 'active' : ''}" data-kt="notebook"><i data-lucide="laptop"></i>Notebooks</button>
        <button class="chip ${state.kanbanTipo === 'celular' ? 'active' : ''}" data-kt="celular"><i data-lucide="smartphone"></i>Celulares</button>
      </div>
    </div>
    <div class="kanban" id="kb"></div>`;
  const draw = () => {
    const q = norm(state.kanbanQ);
    const list = state.devices.filter(d => (!state.kanbanTipo || d.tipo === state.kanbanTipo) && (!q || norm([d.patrimonio, d.marca, d.modelo, d.utilizador, d.defeitos, d.setor].join(' ')).includes(q)));
    $('#kb').innerHTML = Object.entries(STATUS).map(([k, s], ci) => {
      const items = list.filter(d => d.status === k);
      const def = items.filter(hasDefect).length;
      return `<div class="kcol" data-col="${k}" style="--kc:${s.hex};animation-delay:${ci * 70}ms">
        <div class="kcol-head"><div class="kcol-ico"><i data-lucide="${s.icon}"></i></div>
          <div class="kcol-title"><b>${s.label}</b><small>${items.length ? (def ? `${def} com defeito` : 'Tudo certo') : 'Vazio'}</small></div><em>${items.length}</em></div>
        <div class="kcol-body">${items.map(d => {
          const specs = [d.ram, d.armazenamento].filter(Boolean);
          return `<div class="kcard${hasDefect(d) ? ' bad' : ''}" draggable="true" data-id="${d.id}">
          <div class="kcard-top"><div class="kcard-ico"><i data-lucide="${TIPO[d.tipo].icon}"></i></div><div class="kcard-id"><b>${esc(d.patrimonio)}</b><small>${esc([d.marca, d.modelo].filter(Boolean).join(' ') || 'Modelo não informado')}</small></div><i data-lucide="grip-vertical" class="kgrip"></i></div>
          ${specs.length ? `<div class="kcard-specs">${specs.map(x => `<span>${esc(x)}</span>`).join('')}${d.sala_id ? `<span class="kroom"><i data-lucide="door-open"></i>${esc(salaName(d.sala_id))}</span>` : ''}</div>` : ''}
          ${hasDefect(d) ? `<div class="warn-line"><i data-lucide="wrench"></i><span>${esc(d.defeitos)}</span></div>` : ''}
          <div class="kcard-foot">${d.utilizador ? `<div class="avatar xs">${initials(d.utilizador)}</div><span>${esc(d.utilizador)}</span>` : '<span class="muted"><i data-lucide="user-round-x"></i>Sem utilizador</span>'}</div>
        </div>`; }).join('') || `<div class="kempty"><i data-lucide="inbox"></i><span>Solte cartões aqui</span></div>`}</div></div>`;
    }).join('');
    icons(); bindKanban();
  };
  $('#kq').oninput = debounce(e => { state.kanbanQ = e.target.value; draw(); }, 150);
  $$('[data-kt]', v).forEach(b => b.onclick = () => { state.kanbanTipo = b.dataset.kt; $$('[data-kt]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  draw();

  function bindKanban() {
    let dragId = null;
    $$('.kcard').forEach(c => {
      c.ondragstart = e => { dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); };
      c.ondragend = () => { c.classList.remove('dragging'); $$('.kcol').forEach(x => x.classList.remove('over')); };
      c.onclick = () => showDevice(c.dataset.id);
    });
    $$('.kcol').forEach(col => {
      col.ondragover = e => { e.preventDefault(); col.classList.add('over'); };
      col.ondragleave = e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); };
      col.ondrop = async e => {
        e.preventDefault(); col.classList.remove('over');
        const id = e.dataTransfer.getData('text/plain') || dragId; const to = col.dataset.col;
        const d = state.devices.find(x => x.id === id); if (!d || d.status === to) return;
        const patch = { status: to };
        if ((to === 'disponivel' || to === 'baixa') && d.utilizador) {
          const ok = await confirmBox({ title: 'Remover utilizador?', text: `${esc(d.patrimonio)} está com <b>${esc(d.utilizador)}</b>. Ao mover para <b>${STATUS[to].label}</b>, deseja liberar o utilizador?`, ok: 'Sim, liberar', danger: false, icon: 'user-minus' });
          if (ok) { patch.utilizador = null; if (to === 'disponivel') patch.setor = 'Sala de T.I'; }
        }
        if (to === 'em_uso' && !d.utilizador) {
          const name = await promptBox('Quem vai usar?', `Informe o utilizador de ${d.patrimonio}`, uniq('utilizador'));
          if (name === null) return;
          if (name) patch.utilizador = name;
        }
        if (await quickUpdate(id, patch, `Movido para ${STATUS[to].label}`)) {
          draw(); const el = $(`.kcard[data-id="${id}"]`); el?.classList.add('dropped');
        }
      };
    });
  }
}
function promptBox(title, text, list = []) {
  return new Promise(res => {
    const m = openModal(`
      <div class="modal-head"><div class="kpi-icon c-blue"><i data-lucide="user-plus"></i></div><div><h2>${esc(title)}</h2><p>${esc(text)}</p></div></div>
      <form class="modal-body" id="pf"><datalist id="pl">${list.map(x => `<option value="${esc(x)}">`).join('')}</datalist><input class="input" name="v" list="pl" placeholder="Nome do colaborador"></form>
      <div class="modal-foot"><button class="btn ghost" data-no>Cancelar</button><button class="btn primary" form="pf">Confirmar</button></div>`, 'sm');
    $('[data-no]', m).onclick = () => { closeModal(); res(null); };
    $('#pf', m).onsubmit = e => { e.preventDefault(); closeModal(); res(e.target.v.value.trim()); };
  });
}

/* ================= Salas ================= */
let salaQ = '';
function renderSalas(v) {
  const semSala = state.devices.filter(d => !d.sala_id && d.status !== 'baixa').length;
  const q = norm(salaQ);
  const salas = state.salas.filter(s => !q || norm(s.nome + ' ' + (s.lider || '')).includes(q));
  v.innerHTML = `
    <div class="page-head"><div><h1>Salas</h1><p>Organize os dispositivos por sala e líder responsável</p></div>
      <div class="actions"><button class="btn primary" id="addSala"><i data-lucide="plus"></i> Nova sala</button></div></div>
    ${state.salas.length ? `<div class="card toolbar">
      <div class="search-local"><i data-lucide="search"></i><input class="input" id="sq" placeholder="Buscar sala ou líder…" value="${esc(salaQ)}"></div>
      <button class="chip" id="semSala"><i data-lucide="package-open"></i>${semSala} dispositivo(s) sem sala</button>
    </div>` : ''}
    ${!state.salas.length ? `<div class="card empty"><div class="kpi-icon c-primary"><i data-lucide="door-open"></i></div><b>Nenhuma sala cadastrada</b><span>Cadastre as salas com o nome e o líder responsável e depois vincule os notebooks.</span><button class="btn primary" id="addSala2" style="margin-top:6px"><i data-lucide="plus"></i> Cadastrar primeira sala</button></div>`
    : !salas.length ? `<div class="card empty"><div class="kpi-icon c-gray"><i data-lucide="search-x"></i></div><b>Nenhuma sala encontrada</b></div>`
    : `<div class="sala-grid">${salas.map((s, i) => salaCardHTML(s, i)).join('')}</div>`}`;
  $('#addSala', v).onclick = () => salaForm();
  $('#addSala2', v) && ($('#addSala2', v).onclick = () => salaForm());
  $('#semSala', v) && ($('#semSala', v).onclick = () => go('dispositivos', { sala: '__none' }));
  $('#sq', v) && ($('#sq', v).oninput = debounce(e => { salaQ = e.target.value; renderSalas(v); icons(); const i = $('#sq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 200));
  $$('.sala-card', v).forEach(c => {
    const id = c.dataset.sala;
    c.onclick = e => { if (!e.target.closest('button')) showSala(id); };
    c.onkeydown = e => { if (e.key === 'Enter' && e.target === c) showSala(id); };
    $('[data-edit-sala]', c).onclick = () => salaForm(state.salas.find(s => s.id === id));
    $('[data-del-sala]', c).onclick = () => deleteSala(id);
    $('[data-link]', c).onclick = () => linkDevices(id);
    $('[data-open]', c).onclick = () => showSala(id);
  });
}
/* Cartão da sala: resumo limpo; o conteúdo completo abre no painel lateral */
function salaCardHTML(s, i) {
  const devs = state.devices.filter(d => d.sala_id === s.id);
  const acs = state.ars.filter(a => a.sala_id === s.id);
  const nb = devs.filter(d => d.tipo === 'notebook').length, cel = devs.length - nb;
  const prob = devs.filter(hasDefect).length;
  const acLate = acs.filter(a => ['vencida', 'proxima'].includes(arDue(a).state)).length;
  const order = ['em_uso', 'disponivel', 'avaliacao', 'manutencao', 'baixa'];
  const counts = order.map(k => [k, devs.filter(d => d.status === k).length]).filter(([, n]) => n);
  const stat = (icon, n, label, cls) => `<div class="sala-num ${cls}"><i data-lucide="${icon}"></i><b>${n}</b><small>${label}</small></div>`;
  return `<div class="card sala-card" data-sala="${s.id}" tabindex="0" role="button" aria-label="Abrir ${esc(s.nome)}" style="animation-delay:${Math.min(i, 20) * 50}ms">
    <div class="sala-head">
      <div class="kpi-icon c-primary"><i data-lucide="door-open"></i></div>
      <div class="sala-title"><b>${esc(s.nome)}</b><small><i data-lucide="user-round"></i>${s.lider ? esc(s.lider) : '<span class="muted">Sem líder definido</span>'}</small></div>
      <div class="sala-menu"><button class="icon-btn" data-edit-sala title="Editar sala"><i data-lucide="pencil"></i></button><button class="icon-btn danger" data-del-sala title="Excluir sala"><i data-lucide="trash-2"></i></button></div>
    </div>
    <div class="sala-nums">${stat('laptop', nb, 'Notebooks', 'blue')}${cel ? stat('smartphone', cel, 'Celulares', 'purple') : ''}${stat('air-vent', acs.length, 'Ar-cond.', 'cyan')}</div>
    ${devs.length ? `<div class="sala-bar" title="${counts.map(([k, n]) => STATUS[k].label + ': ' + n).join(' · ')}">${counts.map(([k, n]) => `<span style="flex:${n};background:${STATUS[k].hex}"></span>`).join('')}</div>
    <div class="sala-legend">${counts.map(([k, n]) => `<span><i style="background:${STATUS[k].hex}"></i>${STATUS[k].label} <b>${n}</b></span>`).join('')}</div>`
    : '<div class="sala-empty-mini"><i data-lucide="package-open"></i>Nenhum dispositivo vinculado</div>'}
    ${prob || acLate ? `<div class="sala-alerts">${prob ? `<span class="c-red"><i data-lucide="wrench"></i>${prob} com defeito</span>` : ''}${acLate ? `<span class="c-amber"><i data-lucide="clock-alert"></i>${acLate} AC com manutenção pendente</span>` : ''}</div>` : ''}
    <div class="sala-foot"><button class="btn ghost sm" data-link><i data-lucide="link"></i> Vincular</button><button class="btn primary sm" data-open>Ver sala <i data-lucide="arrow-right"></i></button></div>
  </div>`;
}
/* Painel da sala: tudo o que tem nela, com busca e filtro por status */
function showSala(id, keep = {}) {
  const s = state.salas.find(x => x.id === id); if (!s) return;
  const devs = state.devices.filter(d => d.sala_id === id).sort((a, b) => patNum(a.patrimonio) - patNum(b.patrimonio));
  const acs = state.ars.filter(a => a.sala_id === id);
  const order = ['em_uso', 'disponivel', 'avaliacao', 'manutencao', 'baixa'];
  const prob = devs.filter(hasDefect).length;
  const chips = [['', 'Todos', devs.length], ...order.map(k => [k, STATUS[k].label, devs.filter(d => d.status === k).length]).filter(c => c[2]), ...(prob ? [['__def', 'Com defeito', prob]] : [])];
  openDrawer(`
    <div class="drawer-hero sala-hero"><button class="icon-btn" data-close><i data-lucide="x"></i></button>
      <div class="kpi-icon"><i data-lucide="door-open"></i></div><h2>${esc(s.nome)}</h2>
      <p><i data-lucide="user-round"></i> ${s.lider ? 'Líder: ' + esc(s.lider) : 'Sem líder definido'}</p>
      <div class="sala-hero-nums"><span><b>${devs.filter(d => d.tipo === 'notebook').length}</b> notebooks</span>${devs.some(d => d.tipo === 'celular') ? `<span><b>${devs.filter(d => d.tipo === 'celular').length}</b> celulares</span>` : ''}<span><b>${acs.length}</b> ar-cond.</span>${prob ? `<span class="warn"><b>${prob}</b> com defeito</span>` : ''}</div>
    </div>
    <div class="drawer-body">
      <div class="drawer-section">
        <h4>Dispositivos <em class="sala-count" id="salaCount">${devs.length}</em></h4>
        ${devs.length ? `<div class="search-local input-icon sala-search"><i data-lucide="search"></i><input class="input" id="salaQ" placeholder="Buscar patrimônio, marca ou pessoa…" autocomplete="off"></div>
        <div class="sala-chips">${chips.map(([k, l, n]) => `<button class="chip${(keep.f || '') === k ? ' active' : ''}" data-f="${k}">${k && k !== '__def' ? `<i class="dot" style="background:${STATUS[k].hex}"></i>` : ''}${l} <em>${n}</em></button>`).join('')}</div>` : ''}
        <div class="sala-list" id="salaList"></div>
      </div>
      <div class="drawer-section"><h4>Ar-condicionados <em class="sala-count">${acs.length}</em></h4>
        <div class="sala-list">${acs.length ? acs.map(a => { const du = DUE[arDue(a).state]; return `<div class="sala-row" data-arc="${a.id}"><div class="kpi-icon c-blue"><i data-lucide="air-vent"></i></div><div class="sala-row-main"><b>${esc(a.codigo)}</b><small>${fmtBtu(a.btu)} · ${esc(a.marca || '')}</small></div><span class="tag c-${du.color}">${du.label}</span><i data-lucide="chevron-right" class="sala-row-go"></i></div>`; }).join('')
          : '<div class="sala-empty">Nenhum ar-condicionado nesta sala.</div>'}</div>
      </div>
    </div>
    <div class="drawer-foot"><button class="btn ghost" data-edit><i data-lucide="pencil"></i> Editar sala</button><button class="btn primary" data-link><i data-lucide="link"></i> Vincular dispositivos</button></div>`);
  const dr = $('#drawer');
  let f = keep.f || '', q = keep.q || '';
  const list = $('#salaList', dr);
  const draw = () => {
    const nq = norm(q);
    const rows = devs.filter(d => (!f || (f === '__def' ? hasDefect(d) : d.status === f)) && (!nq || norm([d.patrimonio, d.marca, d.modelo, d.utilizador, d.serial].join(' ')).includes(nq)));
    $('#salaCount', dr).textContent = rows.length === devs.length ? devs.length : rows.length + ' de ' + devs.length;
    list.innerHTML = !devs.length ? '<div class="sala-empty">Nenhum dispositivo vinculado. Use <b>Vincular dispositivos</b> abaixo.</div>'
      : !rows.length ? '<div class="sala-empty">Nada encontrado com esse filtro.</div>'
      : rows.map((d, i) => `<div class="sala-row${hasDefect(d) ? ' bad' : ''}" data-dev="${d.id}" style="animation-delay:${Math.min(i, 15) * 25}ms">
          ${tipoIcon(d.tipo)}
          <div class="sala-row-main"><b>${esc(d.patrimonio)} <span>${esc([d.marca, d.modelo].filter(Boolean).join(' '))}</span></b>
            <small>${d.utilizador ? `<i data-lucide="user-round"></i>${esc(d.utilizador)}` : '<span class="muted">Sem utilizador</span>'}${hasDefect(d) ? `<span class="c-red"><i data-lucide="wrench"></i>${esc(d.defeitos)}</span>` : ''}</small></div>
          ${statusBadge(d.status)}
          <button class="icon-btn sala-unlink" data-unlink title="Desvincular da sala"><i data-lucide="unlink"></i></button>
        </div>`).join('');
    icons();
  };
  draw();
  const qi = $('#salaQ', dr);
  if (qi) { qi.value = q; qi.oninput = debounce(e => { q = e.target.value; draw(); }, 150); }
  $$('.sala-chips .chip', dr).forEach(b => b.onclick = () => { f = b.dataset.f; $$('.sala-chips .chip', dr).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  list.onclick = async e => {
    const row = e.target.closest('[data-dev]'); if (!row) return;
    const did = row.dataset.dev;
    if (e.target.closest('[data-unlink]')) {
      const d = state.devices.find(x => x.id === did);
      if (!await confirmBox({ title: `Desvincular ${esc(d.patrimonio)}?`, text: `O dispositivo sai da sala <b>${esc(s.nome)}</b>, mas continua cadastrado.`, ok: 'Desvincular', danger: false, icon: 'unlink' })) return;
      if (await quickUpdate(did, { sala_id: null }, 'Desvinculado da sala')) { route(); showSala(id, { f, q }); }
      return;
    }
    showDevice(did);
  };
  $$('[data-arc]', dr).forEach(el => el.onclick = () => showAr(el.dataset.arc));
  $('[data-edit]', dr).onclick = () => { closeDrawer(); setTimeout(() => salaForm(s), 200); };
  $('[data-link]', dr).onclick = () => { closeDrawer(); setTimeout(() => linkDevices(id), 200); };
}

function salaForm(s = null) {
  const isNew = !s;
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="${isNew ? 'door-open' : 'pencil'}"></i></div><div><h2>${isNew ? 'Nova sala' : 'Editar sala'}</h2><p>Nome da sala e líder responsável</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <form class="modal-body" id="salaF" style="display:grid;gap:14px">
      <datalist id="dl-lideres">${[...new Set([...uniq('utilizador'), ...state.salas.map(x => x.lider).filter(Boolean)])].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      <label class="field"><span>Nome da sala <b>*</b></span><input class="input" name="nome" required placeholder="Ex.: Sala ADM/TI" value="${esc(s?.nome)}"></label>
      <label class="field"><span>Líder responsável</span><input class="input" name="lider" list="dl-lideres" placeholder="Nome do líder" value="${esc(s?.lider)}"></label>
    </form>
    <div class="modal-foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="salaF"><i data-lucide="check"></i> ${isNew ? 'Cadastrar' : 'Salvar'}</button></div>`, 'sm');
  $('#salaF', m).onsubmit = async e => {
    e.preventDefault();
    const row = { nome: e.target.nome.value.trim(), lider: e.target.lider.value.trim() || null };
    if (!row.nome) return toast('warn', 'Informe o nome da sala');
    if (state.salas.some(x => norm(x.nome) === norm(row.nome) && x.id !== s?.id)) return toast('error', 'Sala já existe', row.nome);
    const res = isNew ? await sb.from('inv_salas').insert(row).select().single() : await sb.from('inv_salas').update(row).eq('id', s.id).select().single();
    if (res.error) return toast('error', 'Erro ao salvar sala', res.error.message);
    if (isNew) state.salas.push(res.data); else Object.assign(state.salas.find(x => x.id === s.id), res.data);
    sortSalas(); updateBadges(); closeModal(); route();
    toast('success', isNew ? 'Sala cadastrada' : 'Sala atualizada', row.nome);
  };
}
async function deleteSala(id) {
  const s = state.salas.find(x => x.id === id);
  const n = state.devices.filter(d => d.sala_id === id).length + state.ars.filter(a => a.sala_id === id).length;
  const ok = await confirmBox({ title: `Excluir ${s.nome}?`, text: n ? `Os <b>${n}</b> dispositivo(s) desta sala continuam cadastrados, apenas ficarão <b>sem sala</b>.` : 'A sala está vazia.', ok: 'Excluir sala' });
  if (!ok) return;
  const { error } = await sb.from('inv_salas').delete().eq('id', id);
  if (error) return toast('error', 'Erro ao excluir', error.message);
  state.salas = state.salas.filter(x => x.id !== id);
  state.devices.forEach(d => { if (d.sala_id === id) d.sala_id = null; });
  state.ars.forEach(a => { if (a.sala_id === id) a.sala_id = null; });
  updateBadges(); route(); toast('success', 'Sala excluída', s.nome);
}
function linkDevices(salaId) {
  const sala = state.salas.find(s => s.id === salaId);
  let q = '', onlyFree = true;
  const selected = new Set(state.devices.filter(d => d.sala_id === salaId).map(d => d.id));
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="link"></i></div><div><h2>Vincular à ${esc(sala.nome)}</h2><p>Marque os dispositivos que ficam nesta sala</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <div class="modal-body">
      <div class="link-tools"><div class="search-local input-icon"><i data-lucide="search"></i><input class="input" id="lq" placeholder="Buscar patrimônio, utilizador, modelo…"></div>
        <label class="check"><input type="checkbox" id="lfree" checked> Só sem sala</label></div>
      <div class="link-list" id="ll"></div>
    </div>
    <div class="modal-foot"><span class="muted" id="lcount" style="margin-right:auto;align-self:center"></span><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="lsave"><i data-lucide="check"></i> Salvar vínculos</button></div>`);
  const draw = () => {
    const nq = norm(q);
    const list = state.devices.filter(d => (!onlyFree || !d.sala_id || d.sala_id === salaId) && (!nq || norm([d.patrimonio, d.utilizador, d.marca, d.modelo, d.setor].join(' ')).includes(nq)));
    $('#ll', m).innerHTML = list.length ? list.map(d => `<label class="link-item ${selected.has(d.id) ? 'on' : ''}">
      <input type="checkbox" value="${d.id}" ${selected.has(d.id) ? 'checked' : ''}>
      ${tipoIcon(d.tipo)}<div><b>${esc(d.patrimonio)}</b><small>${esc(d.marca || '')} ${esc(d.modelo || '')} · ${esc(d.utilizador || STATUS[d.status].label)}</small></div>
      ${d.sala_id && d.sala_id !== salaId ? `<span class="tag c-amber">${esc(salaName(d.sala_id))}</span>` : ''}</label>`).join('')
      : '<p class="muted" style="padding:20px;text-align:center">Nenhum dispositivo encontrado.</p>';
    $$('input[type=checkbox]', $('#ll', m)).forEach(c => c.onchange = () => { c.checked ? selected.add(c.value) : selected.delete(c.value); c.closest('.link-item').classList.toggle('on', c.checked); count(); });
    count(); icons();
  };
  const count = () => $('#lcount', m).textContent = `${selected.size} selecionado(s)`;
  $('#lq', m).oninput = debounce(e => { q = e.target.value; draw(); }, 150);
  $('#lfree', m).onchange = e => { onlyFree = e.target.checked; draw(); };
  $('#lsave', m).onclick = async () => {
    const before = new Set(state.devices.filter(d => d.sala_id === salaId).map(d => d.id));
    const add = [...selected].filter(id => !before.has(id)), rem = [...before].filter(id => !selected.has(id));
    if (!add.length && !rem.length) return closeModal();
    const btn = $('#lsave', m); btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-2" class="spin"></i> Salvando…'; icons();
    const ops = [];
    if (add.length) ops.push(sb.from('inv_devices').update({ sala_id: salaId }).in('id', add));
    if (rem.length) ops.push(sb.from('inv_devices').update({ sala_id: null }).in('id', rem));
    const res = await Promise.all(ops); const err = res.find(r => r.error);
    btn.disabled = false;
    if (err) { btn.innerHTML = 'Tentar novamente'; return toast('error', 'Erro ao vincular', err.error.message); }
    state.devices.forEach(d => { if (add.includes(d.id)) d.sala_id = salaId; if (rem.includes(d.id)) d.sala_id = null; });
    closeModal(); route();
    toast('success', 'Vínculos salvos', `${add.length} adicionado(s), ${rem.length} removido(s) em ${sala.nome}.`);
  };
  draw();
}

/* ================= Ar-condicionados ================= */
const AR_STATUS = {
  funcionando: { label: 'Funcionando', color: 'green', hex: '#12b76a' },
  manutencao:  { label: 'Em manutenção', color: 'amber', hex: '#f79009' },
  defeito:     { label: 'Com defeito', color: 'red', hex: '#f04438' },
  desativado:  { label: 'Desativado', color: 'gray', hex: '#7d8398' },
};
const DUE = {
  emdia:   { label: 'Em dia', color: 'green', icon: 'shield-check' },
  proxima: { label: 'Vence em breve', color: 'amber', icon: 'clock-alert' },
  vencida: { label: 'Vencida', color: 'red', icon: 'siren' },
  sem:     { label: 'Sem registro', color: 'gray', icon: 'circle-help' },
  inativo: { label: 'Desativado', color: 'gray', icon: 'power-off' },
};
const MANUT_TIPO = { preventiva: 'Preventiva', corretiva: 'Corretiva', limpeza: 'Limpeza', instalacao: 'Instalação' };
const BTUS = [7000, 9000, 12000, 18000, 22000, 24000, 30000, 36000, 48000, 60000];
const parseD = s => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const fmtD = s => s ? parseD(s).toLocaleDateString('pt-BR') : '—';
const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtBtu = b => b ? Number(b).toLocaleString('pt-BR') + ' BTU' : '—';
function arDue(a) {
  if (a.status === 'desativado') return { state: 'inativo', days: null, next: null, pct: 0 };
  const last = parseD(a.ultima_manutencao);
  if (!last) return { state: 'sem', days: null, next: null, pct: 100 };
  const next = new Date(last); next.setMonth(next.getMonth() + (a.periodicidade_meses || 6));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((next - today) / 864e5);
  const pct = Math.min(100, Math.max(0, (today - last) / (next - last) * 100));
  return { state: days < 0 ? 'vencida' : days <= 30 ? 'proxima' : 'emdia', days, next, pct };
}
const dueText = d => d.state === 'inativo' ? 'Aparelho desativado' : d.days == null ? 'Nenhuma manutenção registrada'
  : d.days < 0 ? `Vencida há ${-d.days} dia(s)` : d.days === 0 ? 'Vence hoje' : `Em ${d.days} dia(s)`;
const arIssues = a => { const d = arDue(a); const o = []; if (d.state === 'vencida') o.push('Manutenção vencida'); if (d.state === 'proxima') o.push('Manutenção vence em breve'); if (d.state === 'sem') o.push('Sem manutenção registrada'); if (a.status === 'defeito') o.push('Com defeito'); if (a.status === 'manutencao') o.push('Em manutenção'); if (!a.sala_id) o.push('Sem sala'); return o; };

function renderAr(v) {
  const A = state.ars;
  const dues = A.map(a => ({ a, d: arDue(a) }));
  const cnt = s => dues.filter(x => x.d.state === s).length;
  const active = dues.filter(x => x.d.next).sort((x, y) => x.d.next - y.d.next);
  const nextUp = active[0];
  const totalBtu = A.filter(a => a.status !== 'desativado').reduce((s, a) => s + (+a.btu || 0), 0);
  const tab = state.arTab;
  v.innerHTML = `
    <div class="page-head"><div><h1>Ar-condicionados</h1><p>Aparelhos instalados e cronograma de manutenção</p></div>
      <div class="actions"><button class="btn ghost" id="arManutBtn"><i data-lucide="wrench"></i> Registrar manutenção</button><button class="btn primary" id="arNew"><i data-lucide="plus"></i> Novo aparelho</button></div></div>
    <div class="kpis">
      ${[['Aparelhos', A.length, 'air-vent', 'c-blue', ''], ['Em dia', cnt('emdia'), 'shield-check', 'c-green', 'emdia'], ['Vencem em 30 dias', cnt('proxima'), 'clock-alert', 'c-amber', 'proxima'], ['Vencidas', cnt('vencida'), 'siren', 'c-red', 'vencida'], ['Capacidade ativa', (totalBtu / 1000).toLocaleString('pt-BR') + 'k', 'thermometer-snowflake', 'c-purple', null]]
        .map(([l, n, i, c, f], k) => `<div class="card kpi" ${f !== null ? `data-due="${f}"` : ''} style="animation-delay:${k * 60}ms"><div class="kpi-icon ${c}"><i data-lucide="${i}"></i></div><div><b>${n}</b><span>${l}${l === 'Capacidade ativa' ? ' (BTU)' : ''}</span></div></div>`).join('')}
    </div>
    ${nextUp ? `<div class="ar-banner ${nextUp.d.state}"><i data-lucide="${DUE[nextUp.d.state].icon}"></i><div><b>Próxima manutenção: ${nextUp.d.next.toLocaleDateString('pt-BR')}</b><span>${dueText(nextUp.d)} · ${active.filter(x => isoD(x.d.next) === isoD(nextUp.d.next)).length} aparelho(s) nesta data · periodicidade de ${nextUp.a.periodicidade_meses} meses</span></div><button class="btn sm primary" id="arBannerBtn"><i data-lucide="calendar-check"></i> Registrar</button></div>` : ''}
    <div class="tabs"><button data-artab="aparelhos" class="${tab === 'aparelhos' ? 'active' : ''}"><i data-lucide="air-vent"></i> Aparelhos <em>${A.length}</em></button><button data-artab="manutencoes" class="${tab === 'manutencoes' ? 'active' : ''}"><i data-lucide="calendar-clock"></i> Manutenções <em>${state.arManut.length}</em></button></div>
    <div id="arBody"></div>`;
  $$('[data-artab]', v).forEach(b => b.onclick = () => { state.arTab = b.dataset.artab; renderAr(v); icons(); });
  $$('[data-due]', v).forEach(k => k.onclick = () => { state.arTab = 'aparelhos'; state.arF.due = k.dataset.due; renderAr(v); icons(); });
  $('#arNew', v).onclick = () => arForm();
  $('#arManutBtn', v).onclick = () => manutForm();
  $('#arBannerBtn', v) && ($('#arBannerBtn', v).onclick = () => manutForm(active.filter(x => x.d.state !== 'emdia' || isoD(x.d.next) === isoD(nextUp.d.next)).map(x => x.a.id)));
  tab === 'aparelhos' ? arList($('#arBody', v)) : manutList($('#arBody', v));
}

function arList(el) {
  const f = state.arF;
  el.innerHTML = `
    <div class="card toolbar">
      <div class="search-local"><i data-lucide="search"></i><input class="input" id="arq" placeholder="Buscar código, sala, marca…" value="${esc(f.q)}"></div>
      <div class="chips">${[['', 'Todos'], ['emdia', 'Em dia'], ['proxima', 'Vencem em breve'], ['vencida', 'Vencidas']].map(([k, l]) => `<button class="chip ${f.due === k ? 'active' : ''}" data-fdue="${k}">${l}</button>`).join('')}</div>
      <select class="input" id="arSala"><option value="">Todas as salas</option><option value="__none" ${f.sala === '__none' ? 'selected' : ''}>Sem sala</option>${state.salas.map(s => `<option value="${s.id}" ${f.sala === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select>
    </div><div id="arGrid"></div>`;
  const draw = () => {
    const q = norm(f.q);
    const list = state.ars.filter(a => {
      if (f.due && arDue(a).state !== f.due) return false;
      if (f.sala === '__none' && a.sala_id) return false;
      if (f.sala && f.sala !== '__none' && a.sala_id !== f.sala) return false;
      return !q || norm([a.codigo, salaName(a.sala_id), a.marca, a.modelo, a.btu, a.tipo].join(' ')).includes(q);
    });
    const g = $('#arGrid', el);
    if (!list.length) { g.innerHTML = `<div class="card empty"><div class="kpi-icon c-gray"><i data-lucide="${state.ars.length ? 'search-x' : 'air-vent'}"></i></div><b>${state.ars.length ? 'Nenhum aparelho encontrado' : 'Nenhum ar-condicionado cadastrado'}</b></div>`; icons(); return; }
    g.innerHTML = `<div class="ar-grid">${list.map((a, i) => {
      const d = arDue(a), st = AR_STATUS[a.status], du = DUE[d.state];
      return `<div class="card ar-card ${d.state}" data-ar="${a.id}" style="animation-delay:${Math.min(i, 20) * 40}ms">
        <div class="ar-head"><div class="kpi-icon c-blue"><i data-lucide="air-vent"></i></div>
          <div class="ar-title"><b>${esc(a.codigo)}</b><small><i data-lucide="door-open"></i>${esc(salaName(a.sala_id) || 'Sem sala')}</small></div>
          <span class="badge c-${st.color}">${st.label}</span></div>
        <div class="specs"><span><i data-lucide="snowflake"></i>${fmtBtu(a.btu)}</span><span><i data-lucide="tag"></i>${esc(a.marca || '—')}${a.modelo ? ' ' + esc(a.modelo) : ''}</span>${a.tipo ? `<span><i data-lucide="box"></i>${esc(a.tipo)}</span>` : ''}</div>
        <div class="ar-due">
          <div class="ar-due-top"><span class="tag c-${du.color}"><i data-lucide="${du.icon}"></i>${du.label}</span><small>${dueText(d)}</small></div>
          <div class="ar-bar"><span class="c-${du.color}" style="width:0" data-w="${d.pct}"></span></div>
          <div class="ar-due-dates"><small>Última: <b>${fmtD(a.ultima_manutencao)}</b></small><small>Próxima: <b>${d.next ? d.next.toLocaleDateString('pt-BR') : '—'}</b></small></div>
        </div>
        <div class="ar-actions"><button class="btn ghost sm" data-manut><i data-lucide="wrench"></i> Manutenção</button><button class="icon-btn" data-edit-ar title="Editar"><i data-lucide="pencil"></i></button><button class="icon-btn danger" data-del-ar title="Excluir"><i data-lucide="trash-2"></i></button></div>
      </div>`;
    }).join('')}</div>`;
    icons();
    requestAnimationFrame(() => setTimeout(() => $$('.ar-bar span', g).forEach(b => b.style.width = b.dataset.w + '%'), 60));
    $$('.ar-card', g).forEach(c => c.onclick = e => {
      const id = c.dataset.ar;
      if (e.target.closest('[data-manut]')) return manutForm([id]);
      if (e.target.closest('[data-edit-ar]')) return arForm(state.ars.find(a => a.id === id));
      if (e.target.closest('[data-del-ar]')) return deleteAr(id);
      showAr(id);
    });
  };
  $('#arq', el).oninput = debounce(e => { f.q = e.target.value; draw(); }, 150);
  $('#arSala', el).onchange = e => { f.sala = e.target.value; draw(); };
  $$('[data-fdue]', el).forEach(b => b.onclick = () => { f.due = b.dataset.fdue; $$('[data-fdue]', el).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  draw();
}

function manutList(el) {
  const M = state.arManut;
  el.innerHTML = !M.length ? `<div class="card empty"><div class="kpi-icon c-gray"><i data-lucide="calendar-clock"></i></div><b>Nenhuma manutenção registrada</b></div>`
    : `<div class="card table-wrap"><table style="min-width:720px"><thead><tr><th>Data</th><th>Aparelho</th><th>Tipo</th><th>Situação</th><th>Empresa / Responsável</th><th>Descrição</th><th></th></tr></thead><tbody>
    ${M.map((m, i) => {
      const a = state.ars.find(x => x.id === m.ar_id);
      return `<tr data-m="${m.id}" style="animation-delay:${Math.min(i, 25) * 15}ms;cursor:default">
        <td><b>${fmtD(m.data)}</b></td>
        <td>${a ? `<b>${esc(a.codigo)}</b><div class="cell-sub">${esc(salaName(a.sala_id))}</div>` : m.ar_codigo ? `<b>${esc(m.ar_codigo)}</b><div class="cell-sub">removido</div>` : '<span class="tag c-primary">Geral</span>'}</td>
        <td>${MANUT_TIPO[m.tipo] || m.tipo}</td>
        <td><span class="badge c-${m.situacao === 'realizado' ? 'green' : 'blue'}">${m.situacao === 'realizado' ? 'Realizado' : 'Previsto'}</span></td>
        <td class="wrap">${esc(m.empresa || '—')}${m.responsavel ? `<div class="cell-sub">${esc(m.responsavel)}</div>` : ''}</td>
        <td class="wrap" style="max-width:260px">${esc(m.descricao || '—')}</td>
        <td><div class="row-actions">${m.situacao === 'previsto' ? `<button class="icon-btn" data-done title="Marcar como realizado"><i data-lucide="check-check"></i></button>` : ''}<button class="icon-btn danger" data-delm title="Excluir registro"><i data-lucide="trash-2"></i></button></div></td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
  $$('[data-m]', el).forEach(r => r.onclick = async e => {
    const id = r.dataset.m, m = state.arManut.find(x => x.id === id);
    if (e.target.closest('[data-done]')) {
      const { data, error } = await sb.from('inv_ar_manutencoes').update({ situacao: 'realizado' }).eq('id', id).select().single();
      if (error) return toast('error', 'Erro', error.message);
      Object.assign(m, data); await reloadArs(); route(); return toast('success', 'Manutenção concluída');
    }
    if (e.target.closest('[data-delm]')) {
      if (!await confirmBox({ title: 'Excluir registro?', text: `Manutenção de <b>${fmtD(m.data)}</b> será removida do histórico. A data da última manutenção do aparelho não é alterada.`, ok: 'Excluir' })) return;
      const { error } = await sb.from('inv_ar_manutencoes').delete().eq('id', id);
      if (error) return toast('error', 'Erro', error.message);
      state.arManut = state.arManut.filter(x => x.id !== id); route(); toast('success', 'Registro excluído');
    }
  });
}
async function reloadArs() {
  const { data } = await sb.from('inv_ar').select('*').order('codigo');
  if (data) state.ars = data; updateBadges();
}

function nextArCode() {
  const max = Math.max(0, ...state.ars.map(a => patNum(a.codigo)));
  return `AC ${String(max + 1).padStart(2, '0')}`;
}
function arForm(a = null) {
  const isNew = !a;
  a = a || { codigo: nextArCode(), status: 'funcionando', periodicidade_meses: 6, tipo: 'Split' };
  const marcas = [...new Set([...state.ars.map(x => x.marca).filter(Boolean), 'GREE', 'TEMPESTAR', 'HITACHI', 'MAXIFLEX', 'ELETROLUX', 'LG', 'SAMSUNG', 'MIDEA', 'SPRINGER', 'DAIKIN', 'CONSUL', 'FUJITSU'])];
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-blue"><i data-lucide="${isNew ? 'air-vent' : 'pencil'}"></i></div><div><h2>${isNew ? 'Novo ar-condicionado' : 'Editar ' + esc(a.codigo)}</h2><p>Dados do aparelho e da manutenção</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <form class="modal-body" id="arF">
      <datalist id="dl-btu">${BTUS.map(b => `<option value="${b}">`).join('')}</datalist>
      <datalist id="dl-marca-ar">${marcas.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="form-grid">
        <div class="form-section">Status</div>
        <div class="status-pick">${Object.entries(AR_STATUS).map(([k, s]) => `<label style="color:${s.hex}"><input type="radio" name="status" value="${k}" ${a.status === k ? 'checked' : ''}><i style="background:${s.hex}"></i><span style="color:var(--text)">${s.label}</span></label>`).join('')}</div>
        <div class="form-section">Aparelho</div>
        <label class="field"><span>Código <b>*</b></span><input class="input" name="codigo" required value="${esc(a.codigo)}"></label>
        <label class="field span-2"><span>Sala</span><select class="input" name="sala_id"><option value="">— Sem sala —</option>${state.salas.map(s => `<option value="${s.id}" ${a.sala_id === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></label>
        <label class="field"><span>Capacidade (BTU)</span><input class="input" name="btu" type="number" min="0" step="1000" list="dl-btu" value="${esc(a.btu)}"></label>
        <label class="field"><span>Marca</span><input class="input" name="marca" list="dl-marca-ar" value="${esc(a.marca)}"></label>
        <label class="field"><span>Modelo</span><input class="input" name="modelo" value="${esc(a.modelo)}"></label>
        <label class="field"><span>Tipo</span><select class="input" name="tipo">${['Split', 'Split Inverter', 'Janela', 'Piso-teto', 'Cassete', 'Portátil'].map(t => `<option ${a.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <div class="form-section">Manutenção</div>
        <label class="field"><span>Última manutenção</span><input class="input" type="date" name="ultima_manutencao" value="${esc(a.ultima_manutencao || '')}"></label>
        <label class="field"><span>Periodicidade (meses)</span><input class="input" type="number" min="1" max="36" name="periodicidade_meses" value="${esc(a.periodicidade_meses)}"></label>
        <label class="field span-3"><span>Observações</span><textarea class="input" name="observacoes">${esc(a.observacoes)}</textarea></label>
      </div>
    </form>
    <div class="modal-foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="arF"><i data-lucide="save"></i> ${isNew ? 'Cadastrar' : 'Salvar'}</button></div>`);
  $('#arF', m).onsubmit = async e => {
    e.preventDefault();
    const row = {}; for (const [k, val] of new FormData(e.target).entries()) row[k] = String(val).trim() || null;
    row.codigo = (row.codigo || '').toUpperCase(); row.btu = row.btu ? +row.btu : null; row.periodicidade_meses = +row.periodicidade_meses || 6;
    if (row.marca) row.marca = row.marca.toUpperCase();
    if (!row.codigo) return toast('warn', 'Informe o código');
    if (state.ars.some(x => x.codigo.toUpperCase() === row.codigo && x.id !== a.id)) return toast('error', 'Código já existe', row.codigo);
    const res = isNew ? await sb.from('inv_ar').insert(row).select().single() : await sb.from('inv_ar').update(row).eq('id', a.id).select().single();
    if (res.error) return toast('error', 'Erro ao salvar', res.error.message);
    if (isNew) state.ars.push(res.data); else Object.assign(state.ars.find(x => x.id === a.id), res.data);
    state.ars.sort((x, y) => patNum(x.codigo) - patNum(y.codigo));
    updateBadges(); closeModal(); route(); toast('success', isNew ? 'Aparelho cadastrado' : 'Alterações salvas', row.codigo);
  };
}
async function deleteAr(id) {
  const a = state.ars.find(x => x.id === id);
  if (!await confirmBox({ title: `Excluir ${a.codigo}?`, text: `O aparelho será removido. O histórico de manutenções é mantido.<br><br>Se ele apenas foi retirado, prefira o status <b>Desativado</b>.`, ok: 'Excluir' })) return;
  const { error } = await sb.from('inv_ar').delete().eq('id', id);
  if (error) return toast('error', 'Erro ao excluir', error.message);
  state.ars = state.ars.filter(x => x.id !== id);
  state.arManut.forEach(mm => { if (mm.ar_id === id) { mm.ar_id = null; mm.ar_codigo = a.codigo; } });
  updateBadges(); closeDrawer(); route(); toast('success', 'Aparelho excluído', a.codigo);
}
function manutForm(preIds = []) {
  if (!state.ars.length) return toast('warn', 'Cadastre um aparelho primeiro');
  const sel = new Set(preIds);
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-amber"><i data-lucide="wrench"></i></div><div><h2>Registrar manutenção</h2><p>Selecione os aparelhos atendidos</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <form class="modal-body" id="mF">
      <div class="form-grid">
        <label class="field"><span>Data <b>*</b></span><input class="input" type="date" name="data" required value="${isoD(new Date())}"></label>
        <label class="field"><span>Tipo</span><select class="input" name="tipo">${Object.entries(MANUT_TIPO).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        <label class="field"><span>Situação</span><select class="input" name="situacao"><option value="realizado">Realizada</option><option value="previsto">Agendada (prevista)</option></select></label>
        <label class="field"><span>Empresa</span><input class="input" name="empresa" list="dl-emp"><datalist id="dl-emp">${[...new Set(state.arManut.map(x => x.empresa).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
        <label class="field span-2"><span>Técnico / responsável</span><input class="input" name="responsavel"></label>
        <label class="field span-3"><span>Descrição</span><input class="input" name="descricao" placeholder="Ex.: limpeza de filtros e higienização"></label>
        <div class="form-section">Aparelhos <button type="button" class="link" id="mAll" style="margin-left:auto">Selecionar todos</button></div>
        <div class="link-list span-3" id="mList" style="max-height:34vh">${state.ars.map(a => { const d = arDue(a); return `<label class="link-item ${sel.has(a.id) ? 'on' : ''}"><input type="checkbox" value="${a.id}" ${sel.has(a.id) ? 'checked' : ''}><div class="kpi-icon c-blue"><i data-lucide="air-vent"></i></div><div><b>${esc(a.codigo)} · ${esc(salaName(a.sala_id) || 'Sem sala')}</b><small>${fmtBtu(a.btu)} · ${esc(a.marca || '')} · última ${fmtD(a.ultima_manutencao)}</small></div><span class="tag c-${DUE[d.state].color}">${DUE[d.state].label}</span></label>`; }).join('')}</div>
      </div>
    </form>
    <div class="modal-foot"><span class="muted" id="mCount" style="margin-right:auto;align-self:center"></span><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="mF" id="mSave"><i data-lucide="check"></i> Registrar</button></div>`);
  const count = () => $('#mCount', m).textContent = `${sel.size} aparelho(s)`;
  $$('#mList input', m).forEach(c => c.onchange = () => { c.checked ? sel.add(c.value) : sel.delete(c.value); c.closest('.link-item').classList.toggle('on', c.checked); count(); });
  $('#mAll', m).onclick = () => { const all = sel.size !== state.ars.length; $$('#mList input', m).forEach(c => { c.checked = all; c.dispatchEvent(new Event('change')); }); };
  count();
  $('#mF', m).onsubmit = async e => {
    e.preventDefault();
    if (!sel.size) return toast('warn', 'Selecione ao menos um aparelho');
    const f = Object.fromEntries([...new FormData(e.target).entries()].map(([k, val]) => [k, String(val).trim() || null]));
    const rows = [...sel].map(id => ({ ar_id: id, data: f.data, tipo: f.tipo, situacao: f.situacao, empresa: f.empresa, responsavel: f.responsavel, descricao: f.descricao }));
    const btn = $('#mSave', m); btn.disabled = true;
    const { data, error } = await sb.from('inv_ar_manutencoes').insert(rows).select();
    btn.disabled = false;
    if (error) return toast('error', 'Erro ao registrar', error.message);
    state.arManut.unshift(...data); state.arManut.sort((x, y) => String(y.data).localeCompare(String(x.data)));
    await reloadArs(); closeModal(); route();
    toast('success', f.situacao === 'realizado' ? 'Manutenção registrada' : 'Manutenção agendada', `${rows.length} aparelho(s) em ${fmtD(f.data)}`);
  };
}
function showAr(id) {
  const a = state.ars.find(x => x.id === id); if (!a) return;
  const d = arDue(a), du = DUE[d.state], st = AR_STATUS[a.status];
  const hist = state.arManut.filter(mm => mm.ar_id === id);
  const kv = (l, val) => `<div><small>${l}</small><b>${val || '—'}</b></div>`;
  const sala = state.salas.find(s => s.id === a.sala_id);
  openDrawer(`
    <div class="drawer-hero" style="background:linear-gradient(135deg,#2e90fa,#5b5bf0)"><button class="icon-btn" data-close><i data-lucide="x"></i></button>
      <div class="kpi-icon"><i data-lucide="air-vent"></i></div><h2>${esc(a.codigo)}</h2><p>${esc(sala?.nome || 'Sem sala')} · ${fmtBtu(a.btu)}</p><span class="badge">${st.label}</span></div>
    <div class="drawer-body">
      <div class="alert ${d.state === 'vencida' ? 'red' : d.state === 'proxima' ? 'amber' : ''}" style="${d.state === 'emdia' ? 'background:var(--green-soft);color:var(--green)' : d.state === 'sem' || d.state === 'inativo' ? 'background:var(--gray-soft);color:var(--muted)' : ''}"><i data-lucide="${du.icon}"></i><div><b>${du.label}</b><br>${dueText(d)}${d.next ? ' · próxima em ' + d.next.toLocaleDateString('pt-BR') : ''}</div></div>
      <div class="drawer-section"><h4>Localização</h4><div class="kv">${kv('Sala', esc(sala?.nome))}${kv('Líder da sala', esc(sala?.lider))}</div></div>
      <div class="drawer-section"><h4>Aparelho</h4><div class="kv">${kv('Capacidade', fmtBtu(a.btu))}${kv('Tipo', esc(a.tipo))}${kv('Marca', esc(a.marca))}${kv('Modelo', esc(a.modelo))}</div></div>
      <div class="drawer-section"><h4>Manutenção</h4><div class="kv">${kv('Última', fmtD(a.ultima_manutencao))}${kv('Próxima', d.next ? d.next.toLocaleDateString('pt-BR') : '')}${kv('Periodicidade', a.periodicidade_meses + ' meses')}${kv('Registros', hist.length)}</div></div>
      ${a.observacoes ? `<div class="drawer-section"><h4>Observações</h4><div class="kv"><div class="full"><b>${esc(a.observacoes).replace(/\n/g, '<br>')}</b></div></div></div>` : ''}
      <div class="drawer-section"><h4>Histórico de manutenções</h4><div class="timeline">${hist.length ? hist.map(h => `<div class="tl-item"><div class="kpi-icon ${h.situacao === 'previsto' ? 'c-blue' : 'c-green'}"><i data-lucide="${h.situacao === 'previsto' ? 'calendar-clock' : 'wrench'}"></i></div><div class="tl-body"><b>${MANUT_TIPO[h.tipo] || h.tipo}</b> · ${fmtD(h.data)}${h.situacao === 'previsto' ? ' <span class="tag c-blue">Prevista</span>' : ''}<small>${esc([h.empresa, h.responsavel].filter(Boolean).join(' · ') || '')}</small>${h.descricao ? `<small>${esc(h.descricao)}</small>` : ''}</div></div>`).join('') : '<span class="muted">Nenhuma manutenção registrada.</span>'}</div></div>
    </div>
    <div class="drawer-foot"><button class="btn ghost" data-edit><i data-lucide="pencil"></i> Editar</button><button class="btn primary" data-manut><i data-lucide="wrench"></i> Registrar manutenção</button></div>`);
  const dr = $('#drawer');
  $('[data-edit]', dr).onclick = () => { closeDrawer(); setTimeout(() => arForm(a), 200); };
  $('[data-manut]', dr).onclick = () => { closeDrawer(); setTimeout(() => manutForm([id]), 200); };
}

/* ================= Problemas ================= */
function renderProblems(v) {
  const defects = state.devices.filter(hasDefect);
  const incons = state.devices.filter(d => issuesOf(d).length);
  const tab = state.probTab;
  const arProb = state.ars.filter(a => arIssues(a).filter(x => x !== 'Sem sala').length);
  const list = tab === 'defeitos' ? defects : incons;
  v.innerHTML = `
    <div class="page-head"><div><h1>Problemas</h1><p>Defeitos registrados e dados que precisam ser revisados</p></div></div>
    <div class="tabs"><button data-tab="defeitos" class="${tab === 'defeitos' ? 'active' : ''}"><i data-lucide="wrench"></i> Defeitos <em>${defects.length}</em></button><button data-tab="inconsistentes" class="${tab === 'inconsistentes' ? 'active' : ''}"><i data-lucide="file-warning"></i> Dados inconsistentes <em>${incons.length}</em></button><button data-tab="ar" class="${tab === 'ar' ? 'active' : ''}"><i data-lucide="air-vent"></i> Ar-condicionados <em>${arProb.length}</em></button></div>
    ${tab === 'ar' ? arProblemsHTML(arProb) : ''}<div class="prob-list ${tab === 'ar' ? 'hidden' : ''}">${tab !== 'ar' && list.length ? list.map((d, i) => {
      const iss = issuesOf(d);
      return `<div class="card prob ${tab === 'defeitos' ? '' : 'inc'}" data-id="${d.id}" style="animation-delay:${Math.min(i, 20) * 30}ms">
        ${tipoIcon(d.tipo, tab === 'defeitos' ? 'c-red' : 'c-amber')}
        <div class="prob-main"><b>${esc(d.patrimonio)} · ${esc(d.marca || '?')} ${esc(d.modelo || '')}</b> ${statusBadge(d.status)}
          <p>${esc(d.utilizador || d.setor || 'Sem utilizador')}</p>
          <div class="prob-issues">${tab === 'defeitos' ? d.defeitos.split('/').map(x => `<span class="tag c-red">${esc(x.trim())}</span>`).join('') : iss.map(x => `<span class="tag c-amber">${esc(x)}</span>`).join('')}</div>
        </div>
        <div class="row-actions" style="opacity:1">
          ${tab === 'defeitos' ? `<button class="btn ghost sm" data-fix><i data-lucide="check-check"></i> Resolvido</button>` : ''}
          <button class="icon-btn" data-edit title="Editar"><i data-lucide="pencil"></i></button>
        </div></div>`;
    }).join('') : tab === 'ar' ? '' : `<div class="card empty"><div class="kpi-icon c-green"><i data-lucide="party-popper"></i></div><b>Nenhum problema por aqui!</b><span>Tudo certo nesta categoria.</span></div>`}</div>`;
  $$('[data-tab]', v).forEach(b => b.onclick = () => { state.probTab = b.dataset.tab; route(); });
  $$('[data-arp]', v).forEach(p => p.onclick = e => { const id = p.dataset.arp; if (e.target.closest('[data-manut]')) return manutForm([id]); showAr(id); });
  $$('.prob', v).forEach(p => p.onclick = async e => {
    const id = p.dataset.id;
    if (e.target.closest('[data-edit]')) return editDevice(id);
    if (e.target.closest('[data-fix]')) {
      const d = state.devices.find(x => x.id === id);
      const ok = await confirmBox({ title: 'Marcar como resolvido?', text: `O defeito "<b>${esc(d.defeitos)}</b>" de ${esc(d.patrimonio)} será removido.${d.status === 'manutencao' ? ' O status passará para <b>Disponível</b>.' : ''}`, ok: 'Resolvido', danger: false, icon: 'check-check' });
      if (!ok) return;
      const patch = { defeitos: null }; if (d.status === 'manutencao') patch.status = 'disponivel';
      p.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(40px)' }], { duration: 300, fill: 'forwards' });
      if (await quickUpdate(id, patch, 'Defeito resolvido')) setTimeout(route, 300);
      return;
    }
    showDevice(id);
  });
}

/* ================= Colaboradores (histórico de posse) ================= */
async function loadPosse() {
  const { data, error } = await sb.from('inv_history').select('device_id,patrimonio,acao,alteracoes,autor,created_at')
    .in('acao', ['criado', 'editado', 'excluido']).order('created_at', { ascending: true }).limit(10000);
  if (error) { toast('error', 'Erro ao carregar o histórico', error.message); return state.posse || []; }
  return state.posse = data || [];
}
// Monta, para cada dispositivo, os períodos com cada responsável (pessoa ou sala)
function buildPosse() {
  const arIds = new Set(state.ars.map(a => a.id));
  const byDev = new Map();
  for (const h of state.posse || []) {
    if (!h.device_id || arIds.has(h.device_id) || /^AC\s*\d/i.test(h.patrimonio || '')) continue;
    let e = byDev.get(h.device_id);
    if (!e) byDev.set(h.device_id, e = { id: h.device_id, patrimonio: h.patrimonio, rows: [] });
    if (h.patrimonio) e.patrimonio = h.patrimonio;
    e.rows.push(h);
  }
  for (const d of state.devices) if (!byDev.has(d.id)) byDev.set(d.id, { id: d.id, patrimonio: d.patrimonio, rows: [] });
  const out = [];
  for (const e of byDev.values()) {
    const d = state.devices.find(x => x.id === e.id);
    const del = e.rows.find(h => h.acao === 'excluido');
    if (!d && !del) continue;
    const created = e.rows.find(h => h.acao === 'criado');
    const changes = e.rows.filter(h => h.acao === 'editado' && h.alteracoes && ('utilizador' in h.alteracoes || 'sala_id' in h.alteracoes));
    // Estado final e, voltando no tempo, o estado antes de cada mudança
    let st = d ? { user: d.utilizador || null, sala: d.sala_id || null } : { user: del.alteracoes?.utilizador || null, sala: del.alteracoes?.sala_id || null };
    const states = [st];
    for (let i = changes.length - 1; i >= 0; i--) {
      const a = changes[i].alteracoes; st = { ...st };
      if ('utilizador' in a) st.user = a.utilizador.de || null;
      if ('sala_id' in a) st.sala = a.sala_id.de || null;
      states.unshift(st);
    }
    const segs = states.map((s, i) => ({
      ...s, start: i === 0 ? (created?.created_at || null) : changes[i - 1].created_at,
      por: i === 0 ? created?.autor : changes[i - 1].autor,
      end: i < changes.length ? changes[i].created_at : (del?.created_at || null),
    }));
    segs.forEach((s, i) => { s.prev = segs[i - 1] || null; s.next = segs[i + 1] || null; });
    out.push({ id: e.id, patrimonio: d?.patrimonio || e.patrimonio, device: d, deleted: !d, segs });
  }
  return out.sort((a, b) => patNum(a.patrimonio) - patNum(b.patrimonio) || String(a.patrimonio).localeCompare(b.patrimonio));
}
const holderLabel = s => s ? (s.user || (s.sala ? (salaName(s.sala) || 'Sala removida') : 'Sem responsável')) : '';
const holderIcon = s => s.user ? 'user-round' : s.sala ? 'door-open' : 'package-open';
const dOnly = t => t ? new Date(t).toLocaleDateString('pt-BR') : '';
function periodText(s) {
  const ini = s.start ? dOnly(s.start) : 'antes do registro';
  return s.end ? `${ini} → ${dOnly(s.end)}` : `desde ${ini}`;
}
const avHue = s => [...norm(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avStyle = s => { const h = avHue(s); return `style="background:linear-gradient(135deg,hsl(${h} 72% 58%),hsl(${(h + 40) % 360} 70% 48%))"`; };
async function renderColaboradores(v) {
  if (!state.posse) v.innerHTML = `<div class="page-head"><div><h1>Colaboradores</h1><p>Quem está com cada dispositivo e por onde ele já passou</p></div></div>
    <div class="card card-pad">${'<div class="skel" style="height:48px;margin-bottom:10px"></div>'.repeat(5)}</div>`;
  else drawColab(v);
  await loadPosse();
  if (location.hash.startsWith('#/colaboradores')) drawColab(v);
}
function drawColab(v) {
  const C = state.colab;
  const tls = buildPosse();
  // Pessoas: junta todos os períodos com utilizador
  const people = new Map();
  for (const t of tls) for (const s of t.segs) if (s.user) {
    const k = norm(s.user.trim());
    let p = people.get(k); if (!p) people.set(k, p = { key: k, nome: s.user.trim(), atual: [], antes: [], _last: null });
    const last = p._last;
    if (last && last.t === t && last.s.next === s) {
      const m = { ...last.s, end: s.end, next: s.next };
      (last.s.end ? p.antes : p.atual).splice((last.s.end ? p.antes : p.atual).indexOf(last), 1);
      p._last = { t, s: m }; (m.end ? p.antes : p.atual).push(p._last);
    } else { p._last = { t, s }; (s.end ? p.antes : p.atual).push(p._last); }
  }
  const P = [...people.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const q = norm(C.q);
  const tab = C.tab;
  const listP = P.filter(p => !q || norm(p.nome + ' ' + [...p.atual, ...p.antes].map(x => x.t.patrimonio).join(' ')).includes(q));
  const listD = tls.filter(t => !q || norm([t.patrimonio, t.device?.marca, t.device?.modelo, ...t.segs.map(holderLabel)].join(' ')).includes(q));
  if (tab === 'pessoas' && !people.has(C.sel)) C.sel = listP[0]?.key || null;
  if (tab === 'dispositivos' && !tls.some(t => t.id === C.sel)) C.sel = listD[0]?.id || null;
  const firstLog = (state.posse || [])[0]?.created_at;
  const moves = tls.reduce((n, t) => n + t.segs.length - 1, 0);

  const personItem = p => `<button class="colab-item ${C.sel === p.key ? 'active' : ''}" data-p="${esc(p.key)}"><div class="avatar" ${avStyle(p.nome)}>${initials(p.nome)}${p.atual.length ? '<i class="av-on"></i>' : ''}</div><div><b>${esc(p.nome)}</b><small>${p.atual.length ? p.atual.map(x => esc(x.t.patrimonio)).join(', ') : '<span class="muted">Sem dispositivo agora</span>'}</small></div>${p.antes.length ? `<em title="Dispositivos que já passaram por esta pessoa">${p.antes.length}</em>` : ''}</button>`;
  const devItem = t => { const cur = t.segs[t.segs.length - 1]; return `<button class="colab-item ${C.sel === t.id ? 'active' : ''}" data-d="${t.id}"><div class="kpi-icon ${t.deleted ? 'c-gray' : 'c-blue'}"><i data-lucide="${TIPO[t.device?.tipo || 'notebook'].icon}"></i></div><div><b>${esc(t.patrimonio)}${t.deleted ? ' <span class="tag c-gray">excluído</span>' : ''}</b><small>${t.deleted ? '—' : esc(holderLabel(cur))}</small></div>${t.segs.length > 1 ? `<em title="Mudanças de responsável">${t.segs.length - 1}</em>` : ''}</button>`; };

  let detail = '';
  if (tab === 'pessoas' && C.sel) {
    const p = people.get(C.sel);
    const all = [...p.atual, ...p.antes].sort((a, b) => new Date(b.s.start || 0) - new Date(a.s.start || 0));
    const h = avHue(p.nome);
    const devCard = ({ t, s }, i) => `<div class="colab-dev${t.deleted ? ' gone' : ''}" data-dev="${t.deleted ? '' : t.id}" style="animation-delay:${i * 50}ms">
        <div class="kpi-icon c-blue"><i data-lucide="${TIPO[t.device?.tipo || 'notebook'].icon}"></i></div>
        <div class="colab-dev-main"><b>${esc(t.patrimonio)}</b><small>${t.device ? esc([t.device.marca, t.device.modelo].filter(Boolean).join(' ')) : 'Dispositivo excluído'}</small></div>
        ${t.device ? statusBadge(t.device.status) : ''}
        <div class="colab-dev-foot"><span><i data-lucide="calendar-check"></i>${periodText(s)}</span>${s.sala ? `<span><i data-lucide="door-open"></i>${esc(salaName(s.sala))}</span>` : ''}</div>
      </div>`;
    const atual = all.filter(x => !x.s.end), antes = all.filter(x => x.s.end);
    detail = `<div class="colab-hero" style="--h:${h}">
        <div class="avatar xl" ${avStyle(p.nome)}>${initials(p.nome)}</div>
        <div class="colab-hero-main"><h2>${esc(p.nome)}</h2>
          <div class="colab-pills"><span class="${atual.length ? 'on' : ''}"><i data-lucide="laptop"></i>${atual.length} com ele(a) agora</span><span><i data-lucide="history"></i>${antes.length} anterior(es)</span></div></div>
      </div>
      <div class="colab-sec"><h4><i data-lucide="circle-check"></i>Com ele(a) agora</h4>
        ${atual.length ? `<div class="colab-devs">${atual.map(devCard).join('')}</div>` : '<div class="colab-none"><i data-lucide="package-open"></i>Nenhum dispositivo com esta pessoa no momento.</div>'}</div>
      ${antes.length ? `<div class="colab-sec"><h4><i data-lucide="history"></i>Já passaram por ele(a)</h4>
      <div class="timeline">${antes.map(({ t, s }, i) => `<div class="tl-item" style="animation-delay:${i * 40}ms"><div class="kpi-icon c-gray"><i data-lucide="${TIPO[t.device?.tipo || 'notebook'].icon}"></i></div><div class="tl-body">
        <b class="dev-link" data-dev="${t.deleted ? '' : t.id}">${esc(t.patrimonio)}</b> ${t.device ? `<span class="muted">${esc(t.device.marca || '')} ${esc(t.device.modelo || '')}</span>` : ''}
        <small>${periodText(s)}</small>
        <div class="posse-flow">${s.prev ? `<span><i data-lucide="${holderIcon(s.prev)}"></i>Veio de: <b>${esc(holderLabel(s.prev))}</b></span>` : ''}${s.next ? `<span><i data-lucide="${holderIcon(s.next)}"></i>Foi para: <b>${esc(holderLabel(s.next))}</b></span>` : ''}${s.sala ? `<span><i data-lucide="door-open"></i>${esc(salaName(s.sala))}</span>` : ''}</div>
      </div></div>`).join('')}</div></div>` : ''}`;
  } else if (tab === 'dispositivos' && C.sel) {
    const t = tls.find(x => x.id === C.sel);
    const segs = [...t.segs].reverse();
    detail = `<div class="colab-head colab-hero dev"><div class="kpi-icon c-blue lg"><i data-lucide="${TIPO[t.device?.tipo || 'notebook'].icon}"></i></div><div><h2>${esc(t.patrimonio)}</h2><p>${t.device ? `${esc(t.device.marca || '')} ${esc(t.device.modelo || '')} · ${STATUS[t.device.status].label}` : 'Dispositivo excluído'}</p></div>${t.device ? `<button class="btn ghost sm" data-dev="${t.id}"><i data-lucide="eye"></i> Ver detalhes</button>` : ''}</div>
      <div class="posse-chain">${segs.map((s, i) => `<div class="posse-step ${i === 0 && !t.deleted ? 'now' : ''}" style="animation-delay:${i * 50}ms">
        <div class="kpi-icon ${s.user ? 'c-primary' : s.sala ? 'c-amber' : 'c-gray'}"><i data-lucide="${holderIcon(s)}"></i></div>
        <div><b>${esc(holderLabel(s))}</b>${i === 0 && !t.deleted ? ' <span class="tag c-green">Atual</span>' : ''}<small>${periodText(s)}${s.user && s.sala ? ' · ' + esc(salaName(s.sala)) : ''}</small>${s.por && s.start ? `<small class="muted">Alterado por ${esc(s.por.split('@')[0])}</small>` : ''}</div>
      </div>`).join('')}</div>
      ${t.segs.length === 1 ? '<p class="muted" style="margin-top:10px">Ainda não houve troca de responsável registrada para este dispositivo.</p>' : ''}`;
  }

  v.innerHTML = `<div class="page-head"><div><h1>Colaboradores</h1><p>Quem está com cada dispositivo e por onde ele já passou</p></div></div>
    <div class="kpis colab-kpis">
      <div class="card kpi" style="--kc:#5b5bf0"><div class="kpi-top"><div class="kpi-ico"><i data-lucide="users"></i></div></div><b>${P.length}</b><span>Colaboradores</span></div>
      <div class="card kpi" style="--kc:#12b76a"><div class="kpi-top"><div class="kpi-ico"><i data-lucide="laptop"></i></div></div><b>${P.filter(p => p.atual.length).length}</b><span>Com dispositivo agora</span></div>
      <div class="card kpi" style="--kc:#f79009"><div class="kpi-top"><div class="kpi-ico"><i data-lucide="repeat"></i></div></div><b>${moves}</b><span>Trocas registradas</span></div>
    </div>
    <div class="alert info"><i data-lucide="info"></i><div>As trocas de utilizador e de setor/sala ficam registradas automaticamente${firstLog ? ` desde <b>${dOnly(firstLog)}</b>` : ''}. O que aconteceu antes disso não aparece aqui.</div></div>
    <div class="tabs"><button data-ctab="pessoas" class="${tab === 'pessoas' ? 'active' : ''}"><i data-lucide="users"></i> Por colaborador <em>${P.length}</em></button><button data-ctab="dispositivos" class="${tab === 'dispositivos' ? 'active' : ''}"><i data-lucide="laptop"></i> Por dispositivo <em>${tls.length}</em></button></div>
    <div class="colab-layout">
      <div class="card colab-list">
        <div class="search-local"><i data-lucide="search"></i><input class="input" id="cq" placeholder="${tab === 'pessoas' ? 'Buscar colaborador ou NBK…' : 'Buscar NBK, modelo ou pessoa…'}" value="${esc(C.q)}"></div>
        <div class="colab-items">${(tab === 'pessoas' ? listP.map(personItem) : listD.map(devItem)).join('') || '<p class="muted" style="padding:14px">Nada encontrado.</p>'}</div>
      </div>
      <div class="card card-pad colab-detail">${detail || `<div class="empty"><div class="kpi-icon c-gray"><i data-lucide="users"></i></div><b>Nenhum colaborador ainda</b><span>Cadastre o utilizador nos dispositivos para começar.</span></div>`}</div>
    </div>`;
  $$('[data-ctab]', v).forEach(b => b.onclick = () => { C.tab = b.dataset.ctab; C.sel = null; C.q = ''; drawColab(v); });
  const pick = id => { C.sel = id; drawColab(v); if (innerWidth <= 900) { const d = $('.colab-detail', v), top = $('#mTop')?.offsetHeight || 0; if (d) { let y = 0; for (let e = d; e; e = e.offsetParent) y += e.offsetTop; scrollTo({ top: y - top - 12, behavior: 'smooth' }); } } };
  $$('[data-p]', v).forEach(b => b.onclick = () => pick(b.dataset.p));
  $$('[data-d]', v).forEach(b => b.onclick = () => pick(b.dataset.d));
  $$('.colab-detail [data-dev]', v).forEach(b => b.dataset.dev && (b.onclick = () => showDevice(b.dataset.dev)));
  $('.colab-detail', v)?.classList.add('ready');
  const cq = $('#cq', v);
  cq.oninput = () => { C.q = cq.value; clearTimeout(cq._t); cq._t = setTimeout(() => { drawColab(v); const n = $('#cq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 200); };
  icons();
}

/* ================= Histórico ================= */
const FIELD_LABEL = Object.fromEntries([...FIELDS.map(f => [f.k, f.label]), ['status', 'Status'], ['tipo', 'Tipo'], ['defeitos', 'Defeitos'], ['observacoes', 'Observações'], ['sala_id', 'Setor / Sala'], ['setor', 'Setor'], ['btu', 'BTU'], ['codigo', 'Código'], ['ultima_manutencao', 'Última manutenção'], ['periodicidade_meses', 'Periodicidade (meses)']]);
function arProblemsHTML(list) {
  if (!list.length) return `<div class="card empty"><div class="kpi-icon c-green"><i data-lucide="party-popper"></i></div><b>Todos os ar-condicionados em dia!</b></div>`;
  return `<div class="prob-list">${list.map((a, i) => { const d = arDue(a); return `<div class="card prob ${d.state === 'vencida' || a.status === 'defeito' ? '' : 'inc'}" data-arp="${a.id}" style="animation-delay:${Math.min(i, 20) * 30}ms"><div class="kpi-icon c-blue"><i data-lucide="air-vent"></i></div><div class="prob-main"><b>${esc(a.codigo)} · ${esc(salaName(a.sala_id) || 'Sem sala')}</b> <span class="badge c-${AR_STATUS[a.status].color}">${AR_STATUS[a.status].label}</span><p>${fmtBtu(a.btu)} · ${esc(a.marca || '')} · ${dueText(d)}</p><div class="prob-issues">${arIssues(a).filter(x => x !== 'Sem sala').map(x => `<span class="tag c-${/vencida|defeito/i.test(x) ? 'red' : 'amber'}">${esc(x)}</span>`).join('')}</div></div><div class="row-actions" style="opacity:1"><button class="btn ghost sm" data-manut><i data-lucide="wrench"></i> Registrar manutenção</button></div></div>`; }).join('')}</div>`;
}
function timelineItem(h) {
  const cfg = { criado: ['c-green', 'plus', 'cadastrou'], editado: ['c-blue', 'pencil', 'editou'], excluido: ['c-red', 'trash-2', 'excluiu'] }[h.acao] || ['c-gray', 'circle', h.acao];
  const fmt = (k, v) => v == null || v === '' ? '∅' : k === 'status' ? (STATUS[v]?.label || v) : k === 'sala_id' ? (salaName(v) || 'sala removida') : String(v);
  const diff = h.acao === 'editado' && h.alteracoes ? `<div class="diff">${Object.entries(h.alteracoes).map(([k, c]) => `<div><span>${esc(FIELD_LABEL[k] || k)}</span><s>${esc(fmt(k, c.de))}</s>→<ins>${esc(fmt(k, c.para))}</ins></div>`).join('')}</div>` : '';
  return `<div class="tl-item"><div class="kpi-icon ${cfg[0]}"><i data-lucide="${cfg[1]}"></i></div><div class="tl-body"><b>${esc(h.autor ? h.autor.split('@')[0] : 'Sistema')}</b> ${cfg[2]} <b>${esc(h.patrimonio || '')}</b><small>${fmtDate(h.created_at)} · ${ago(h.created_at)}</small>${diff}</div></div>`;
}
let histF = { q: '', acao: '', per: '', shown: 40 };
async function renderHistory(v) {
  v.innerHTML = `<div class="page-head"><div><h1>Histórico</h1><p>Todas as alterações feitas no inventário (últimas 200)</p></div></div>
    <div class="hist-stats" id="hStats">${'<div class="skel" style="height:78px"></div>'.repeat(4)}</div>
    <div class="card toolbar">
      <div class="search-local"><i data-lucide="search"></i><input class="input" id="hq" placeholder="Buscar patrimônio, pessoa ou campo alterado…" value="${esc(histF.q)}"></div>
      <div class="chips" id="hAcao">${[['', 'Tudo'], ['criado', 'Cadastros'], ['editado', 'Edições'], ['excluido', 'Exclusões']].map(([k, l]) => `<button class="chip ${histF.acao === k ? 'active' : ''}" data-a="${k}">${l}</button>`).join('')}</div>
      <div class="seg hist-per" id="hPer">${[['', 'Sempre'], ['1', 'Hoje'], ['7', '7 dias'], ['30', '30 dias']].map(([k, l]) => `<button class="${histF.per === k ? 'active' : ''}" data-p="${k}">${l}</button>`).join('')}</div>
    </div>
    <div id="hList"><div class="card card-pad">${'<div class="skel" style="height:64px;margin-bottom:12px"></div>'.repeat(5)}</div></div>`;
  icons();
  const all = await loadHistory();
  if (!$('#hList')) return;
  const dayKey = d => new Date(d).toDateString();
  const today = new Date(); const yest = new Date(Date.now() - 864e5);
  const stat = (icon, cls, n, l) => `<div class="card hist-stat ${cls}"><div class="kpi-ico"><i data-lucide="${icon}"></i></div><div><b>${n}</b><span>${l}</span></div></div>`;
  $('#hStats').innerHTML = stat('history', 'st-primary', all.length, 'Registros')
    + stat('plus', 'st-green', all.filter(h => h.acao === 'criado').length, 'Cadastros')
    + stat('pencil', 'st-blue', all.filter(h => h.acao === 'editado').length, 'Edições')
    + stat('trash-2', 'st-red', all.filter(h => h.acao === 'excluido').length, 'Exclusões');
  const draw = () => {
    const q = norm(histF.q).trim();
    const since = histF.per ? new Date(new Date().setHours(0, 0, 0, 0) - (histF.per - 1) * 864e5) : null;
    const list = all.filter(h => (!histF.acao || h.acao === histF.acao) && (!since || new Date(h.created_at) >= since)
      && (!q || norm([h.patrimonio, h.autor, authorName(h.autor), ...Object.keys(h.alteracoes || {}).map(k => FIELD_LABEL[k] || k), ...Object.values(h.alteracoes || {}).flatMap(c => [c?.de, c?.para])].join(' ')).includes(q)));
    const L = $('#hList');
    if (!list.length) { L.innerHTML = `<div class="card empty"><div class="kpi-icon c-gray"><i data-lucide="${all.length ? 'search-x' : 'history'}"></i></div><b>${all.length ? 'Nada encontrado' : 'Sem registros ainda'}</b><span>${all.length ? 'Ajuste a busca ou os filtros.' : 'As próximas alterações aparecerão aqui.'}</span></div>`; icons(); return; }
    const page = list.slice(0, histF.shown);
    let html = '', last = '';
    page.forEach((h, i) => {
      const k = dayKey(h.created_at);
      if (k !== last) {
        if (last) html += '</div>';
        const dt = new Date(h.created_at);
        const label = k === today.toDateString() ? 'Hoje' : k === yest.toDateString() ? 'Ontem' : (s => s[0].toUpperCase() + s.slice(1))(dt.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
        const n = list.filter(x => dayKey(x.created_at) === k).length;
        html += `<div class="hist-day"><span><i data-lucide="calendar-days"></i>${label}</span><em>${n} registro(s)</em></div><div class="hist-group">`;
        last = k;
      }
      html += histCard(h, i);
    });
    html += '</div>';
    if (list.length > page.length) html += `<button class="btn ghost block hist-more" id="hMore"><i data-lucide="chevrons-down"></i> Mostrar mais (${list.length - page.length} restante(s))</button>`;
    L.innerHTML = html; icons();
    $('#hMore', L) && ($('#hMore', L).onclick = () => { histF.shown += 40; draw(); });
    $$('[data-more]', L).forEach(btn => btn.onclick = e => { e.stopPropagation(); btn.closest('.hist-card').classList.add('open'); btn.remove(); });
    $$('[data-hdev]', L).forEach(el => el.onclick = () => state.devices.some(d => d.id === el.dataset.hdev) ? showDevice(el.dataset.hdev) : toast('info', 'Dispositivo não existe mais', 'Ele foi excluído do inventário.'));
  };
  $('#hq').oninput = debounce(e => { histF.q = e.target.value; histF.shown = 40; draw(); }, 150);
  $$('[data-a]', v).forEach(b => b.onclick = () => { histF.acao = b.dataset.a; histF.shown = 40; $$('[data-a]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $$('[data-p]', v).forEach(b => b.onclick = () => { histF.per = b.dataset.p; histF.shown = 40; $$('[data-p]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  draw();
}
function authorName(email) {
  if (!email) return 'Sistema';
  const a = state.admins.find(x => x.email === String(email).toLowerCase());
  return a?.nome || String(email).split('@')[0];
}
function histCard(h, i) {
  const cfg = { criado: ['green', 'plus', 'cadastrou'], editado: ['blue', 'pencil', 'editou'], excluido: ['red', 'trash-2', 'excluiu'] }[h.acao] || ['gray', 'circle', h.acao];
  const fmt = (k, val) => val == null || val === '' ? 'vazio' : k === 'status' ? (STATUS[val]?.label || val) : k === 'sala_id' ? (salaName(val) || 'sala removida') : String(val);
  const ch = h.acao === 'editado' && h.alteracoes ? Object.entries(h.alteracoes) : [];
  const nome = authorName(h.autor);
  const time = new Date(h.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dev = state.devices.find(d => d.id === h.device_id);
  return `<div class="hist-card hc-${cfg[0]}" style="animation-delay:${Math.min(i, 20) * 25}ms">
    <div class="hist-dot"><i data-lucide="${cfg[1]}"></i></div>
    <div class="hist-main">
      <div class="hist-line">
        <div class="avatar xs">${initials(nome)}</div><b>${esc(nome)}</b><span>${cfg[2]}</span>
        <button class="hist-pat" data-hdev="${h.device_id || ''}" title="${dev ? 'Abrir dispositivo' : ''}"><i data-lucide="${dev ? TIPO[dev.tipo].icon : 'box'}"></i>${esc(h.patrimonio || '—')}</button>
        ${ch.length ? `<em class="hist-n">${ch.length} campo(s)</em>` : ''}
        <time title="${fmtDate(h.created_at)}">${time} · ${ago(h.created_at)}</time>
      </div>
      ${ch.length ? `<div class="hist-diff">${ch.map(([k, c], j) => `<div class="hd-row${j >= 3 ? ' extra' : ''}"><span class="hd-label">${esc(FIELD_LABEL[k] || k)}</span><span class="hd-old">${esc(fmt(k, c?.de))}</span><i data-lucide="arrow-right"></i><span class="hd-new">${esc(fmt(k, c?.para))}</span></div>`).join('')}${ch.length > 3 ? `<button class="hd-more" data-more>+ ${ch.length - 3} alteração(ões)</button>` : ''}</div>` : ''}
    </div>
  </div>`;
}

/* ================= Admins ================= */
function renderAdmins(v) {
  const owner = state.me?.role === 'owner';
  v.innerHTML = `
    <div class="page-head"><div><h1>Administradores</h1><p>Pessoas com acesso ao sistema</p></div>
      ${owner ? `<div class="actions"><button class="btn primary" id="addAdm"><i data-lucide="user-plus"></i> Adicionar administrador</button></div>` : ''}</div>
    <div class="info-box"><i data-lucide="info"></i><div>Para dar acesso a alguém: <b>1)</b> adicione o e-mail da pessoa aqui; <b>2)</b> envie o convite (o e-mail já leva o link e o <b>código de convite</b>); <b>3)</b> a pessoa abre o site, clica em <b>Primeiro acesso</b> e cria a senha com o e-mail e o código. O código vale uma única vez. ${owner ? '' : '<br><b>Somente o administrador principal pode adicionar ou remover administradores.</b>'}</div></div>
    <div class="admin-grid">${state.admins.map((a, i) => {
      const isMe = a.email === state.user.email.toLowerCase(), isOwner = a.role === 'owner';
      return `<div class="card admin-card ${isOwner ? 'owner' : ''}" style="animation-delay:${i * 60}ms">
        <div class="admin-top">
          <div class="avatar lg" style="${isOwner ? '' : 'background:linear-gradient(135deg,#5b5bf0,#9e5cf7)'}">${initials(a.nome || a.email)}</div>
          <span class="badge ${isOwner ? 'c-amber' : 'c-primary'} plain"><i data-lucide="${isOwner ? 'crown' : 'shield'}"></i>${isOwner ? 'Principal' : 'Administrador'}</span>
        </div>
        <div class="admin-info">
          <b>${esc(a.nome || a.email.split('@')[0])}${isMe ? ' <span class="tag c-primary">você</span>' : ''}</b>
          <small><i data-lucide="mail"></i>${esc(a.email)}</small>
          <small><i data-lucide="calendar"></i>Desde ${new Date(a.created_at).toLocaleDateString('pt-BR')}</small>
          ${hasSistemas() ? `<small><i data-lucide="layout-grid"></i>${isOwner ? 'Todos os aplicativos' : ((a.sistemas || []).filter(s => SISTEMAS[s]).map(s => SISTEMAS[s]).join(' e ') || 'Só aplicativos com link') + ((a.sistemas || []).some(s => !SISTEMAS[s]) && (a.sistemas || []).some(s => SISTEMAS[s]) ? ' e outros' : '')}</small>` : ''}
        </div>
        ${hasInviteCol() ? (a.invite_code ? `<div class="invite-code"><div><small>Aguardando primeiro acesso</small>${owner ? `<b>${esc(a.invite_code)}</b>` : '<b class="muted">código com o principal</b>'}</div>${owner ? `<button class="icon-btn" data-copycode="${esc(a.invite_code)}" title="Copiar código"><i data-lucide="copy"></i></button><button class="icon-btn" data-newcode="${esc(a.email)}" title="Gerar novo código (o anterior deixa de valer)"><i data-lucide="refresh-cw"></i></button>` : ''}</div>` : `<div class="invite-code ok"><i data-lucide="badge-check"></i><span>Acesso ativado</span></div>`) : ''}
        ${owner && !isMe ? `<div class="admin-actions">
          <button class="btn ghost sm" data-invite="${esc(a.email)}" title="Enviar convite por e-mail"><i data-lucide="send"></i>Convite</button>
          <button class="btn ghost sm" data-role="${esc(a.email)}" title="${isOwner ? 'Tornar administrador comum' : 'Tornar administrador principal'}"><i data-lucide="${isOwner ? 'arrow-down-circle' : 'crown'}"></i>${isOwner ? 'Comum' : 'Principal'}</button>
          <button class="btn ghost sm danger-ghost" data-rm="${esc(a.email)}"><i data-lucide="user-x"></i>Remover</button>
        </div>` : ''}
      </div>`;
    }).join('')}</div>`;
  if (!owner) return;
  $('#addAdm').onclick = () => {
    const m = openModal(`
      <div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="user-plus"></i></div><div><h2>Novo administrador</h2><p>A pessoa poderá ver e editar o inventário</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
      <form class="modal-body" id="admF" style="display:grid;gap:14px">
        <label class="field"><span>Nome</span><input class="input" name="nome" placeholder="Nome completo"></label>
        <label class="field"><span>E-mail <b>*</b></span><input class="input" type="email" name="email" required placeholder="pessoa@serhum.com.br"></label>
        <label class="field"><span>Permissão</span><select class="input" name="role"><option value="admin">Administrador (ver, cadastrar, editar, excluir)</option><option value="owner">Principal (também gerencia administradores)</option></select></label>
        ${hasSistemas() ? `<div class="field"><span>Aplicativos liberados</span>${Object.entries(SISTEMAS).map(([k, n]) => `<label style="display:flex;align-items:center;gap:8px;font-weight:400;margin-top:6px"><input type="checkbox" name="sis" value="${k}" ${k === 'inventario' ? 'checked' : ''} style="width:18px;height:18px"> ${n}</label>`).join('')}<small class="muted" style="display:block;margin-top:6px">Para mudar depois, use a tela <a href="${CENTRAL_URL}"><b>Todos os aplicativos</b></a>.</small></div>` : ''}
      </form>
      <div class="modal-foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="admF"><i data-lucide="check"></i> Adicionar</button></div>`, 'sm');
    $('#admF', m).onsubmit = async e => {
      e.preventDefault();
      const row = { email: e.target.email.value.trim().toLowerCase(), nome: e.target.nome.value.trim() || null, role: e.target.role.value, added_by: state.user.email };
      if (hasInviteCol()) row.invite_code = newInviteCode();
      if (hasSistemas()) {
        row.sistemas = row.role === 'owner' ? Object.keys(SISTEMAS) : [...e.target.querySelectorAll('[name=sis]:checked')].map(c => c.value);
        if (!row.sistemas.length) return toast('warn', 'Escolha um aplicativo', 'Marque pelo menos um aplicativo para esta pessoa.');
      }
      const { data, error } = await sb.from('inv_admins').insert(row).select().single();
      if (error) return toast('error', 'Erro', /duplicate/.test(error.message) ? 'Este e-mail já é administrador.' : error.message);
      state.admins.push(data); route();
      toast('success', 'Administrador adicionado', row.email);
      setTimeout(() => inviteModal(data), 300);
    };
  };
  $$('[data-invite]', v).forEach(b => b.onclick = () => inviteModal(state.admins.find(a => a.email === b.dataset.invite)));
  $$('[data-copycode]', v).forEach(b => b.onclick = async () => { await navigator.clipboard.writeText(b.dataset.copycode); toast('info', 'Código copiado', b.dataset.copycode); });
  $$('[data-newcode]', v).forEach(b => b.onclick = async () => {
    const a = state.admins.find(x => x.email === b.dataset.newcode);
    if (!await confirmBox({ title: 'Gerar novo código?', text: `O código atual de <b>${esc(a.email)}</b> deixa de valer. Envie o novo convite em seguida.`, ok: 'Gerar novo código', danger: false, icon: 'refresh-cw' })) return;
    const code = newInviteCode();
    const { error } = await sb.from('inv_admins').update({ invite_code: code }).eq('email', a.email);
    if (error) return toast('error', 'Erro', error.message);
    a.invite_code = code; route(); toast('success', 'Novo código gerado', code);
    setTimeout(() => inviteModal(a), 300);
  });
  $$('[data-rm]', v).forEach(b => b.onclick = async () => {
    const email = b.dataset.rm;
    if (!await confirmBox({ title: 'Remover acesso?', text: `<b>${esc(email)}</b> não poderá mais acessar o inventário.`, ok: 'Remover', icon: 'user-x' })) return;
    const { error } = await sb.from('inv_admins').delete().eq('email', email);
    if (error) return toast('error', 'Erro', error.message);
    state.admins = state.admins.filter(a => a.email !== email); route(); toast('success', 'Acesso removido', email);
  });
  $$('[data-role]', v).forEach(b => b.onclick = async () => {
    const a = state.admins.find(x => x.email === b.dataset.role); const role = a.role === 'owner' ? 'admin' : 'owner';
    const { error } = await sb.from('inv_admins').update({ role }).eq('email', a.email);
    if (error) return toast('error', 'Erro', error.message);
    a.role = role; route(); toast('success', 'Permissão alterada', a.email);
  });
}

/* ================= Convite ================= */
const newInviteCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(6))].map(b => A[b % A.length]).join(''); };
const hasInviteCol = () => state.admins.some(a => 'invite_code' in a);
// Acessos por aplicativo (existe depois de rodar o unificar-acessos.sql do Estoque)
const CENTRAL_URL = 'https://jovitodev.github.io/serhum-apps/';
const SISTEMAS = { inventario: 'Inventário', estoque: 'Estoque' };
const hasSistemas = () => state.admins.some(a => 'sistemas' in a);
const SITE_URL = 'https://jovitodev.github.io/inventario-serhum/';
function inviteModal(a) {
  if (!a) return;
  const nome = a.nome || '';
  const from = state.me?.nome || state.user.email;
  const subject = 'Liberação de acesso – Sistema de Inventário de T.I | Serhum';
  const body = `Prezado(a)${nome ? ' ' + nome : ''},

Informamos que foi concedido a você o perfil de ${a.role === 'owner' ? 'Administrador(a) Principal' : 'Administrador(a)'} no Sistema de Inventário de T.I da Serhum, destinado ao controle dos notebooks e celulares corporativos da empresa.

Para realizar o primeiro acesso, siga as orientações abaixo:

1. Acesse o sistema pelo endereço: ${SITE_URL}
2. Selecione a opção "Primeiro acesso".
3. Informe o e-mail corporativo ${a.email}${a.invite_code ? `, o código de convite ${a.invite_code}` : ''} e cadastre uma senha pessoal.${a.invite_code ? ' O código é pessoal e vale para um único uso.' : ''}
4. Pronto: o acesso é liberado imediatamente. Nas próximas vezes, utilize a opção "Entrar" com o e-mail e a senha cadastrados.

Ressaltamos que as informações disponíveis no sistema são de uso interno e confidencial, não devendo ser compartilhadas com terceiros.

Em caso de dúvidas, permanecemos à disposição.

Atenciosamente,
${from}
Setor de Tecnologia da Informação – Serhum`;
  const enc = encodeURIComponent;
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(a.email)}&su=${enc(subject)}&body=${enc(body)}`;
  const outlook = `https://outlook.office.com/mail/deeplink/compose?to=${enc(a.email)}&subject=${enc(subject)}&body=${enc(body)}`;
  const mailto = `mailto:${a.email}?subject=${enc(subject)}&body=${enc(body)}`;
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-green"><i data-lucide="send"></i></div><div><h2>Enviar convite</h2><p>Para <b>${esc(a.email)}</b></p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <div class="modal-body" style="display:grid;gap:14px">
      <div class="invite-preview"><small>Assunto</small><b>${esc(subject)}</b><small style="margin-top:8px">Mensagem</small><pre>${esc(body)}</pre></div>
      <div class="invite-btns">
        <a class="btn primary" href="${esc(gmail)}" target="_blank" rel="noopener"><i data-lucide="mail"></i> Abrir no Gmail</a>
        <a class="btn ghost" href="${esc(outlook)}" target="_blank" rel="noopener"><i data-lucide="mail"></i> Outlook</a>
        <button class="btn ghost" data-eml><i data-lucide="monitor"></i> Outlook do computador</button>
        <a class="btn ghost" href="${esc(mailto)}"><i data-lucide="app-window"></i> App de e-mail</a>
        <button class="btn ghost" data-copy-inv><i data-lucide="copy"></i> Copiar mensagem</button>
      </div>
      <p class="muted" style="font-size:12.5px">O e-mail abre pronto, com o link do site. É só clicar em enviar.</p>
    </div>`);
  $('[data-eml]', m).onclick = () => {
    // Arquivo .eml marcado como rascunho (X-Unsent): o Outlook do computador abre como mensagem nova, pronta para enviar.
    const b64 = s => { const by = new TextEncoder().encode(s); let bin = ''; by.forEach(c => bin += String.fromCharCode(c)); return btoa(bin); };
    const lines = b64(body.replace(/\r?\n/g, '\r\n')).match(/.{1,76}/g).join('\r\n');
    const eml = ['To: ' + a.email, 'Subject: =?UTF-8?B?' + b64(subject) + '?=', 'X-Unsent: 1', 'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', lines, ''].join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([eml], { type: 'message/rfc822' }));
    link.download = 'Convite - ' + (nome || a.email).replace(/[\\/:*?"<>|]/g, '') + '.eml';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    toast('info', 'Convite baixado', 'Abra o arquivo baixado: ele abre no Outlook pronto para enviar.');
    setTimeout(closeModal, 300);
  };
  $('[data-copy-inv]', m).onclick = async () => { await navigator.clipboard.writeText(body); toast('info', 'Mensagem copiada', 'Cole no e-mail ou no WhatsApp.'); };
  $$('.invite-btns a', m).forEach(l => l.addEventListener('click', () => setTimeout(closeModal, 300)));
}

/* ================= CSV ================= */
const CSV_COLS = [['patrimonio', 'Patrimônio'], ['tipo', 'Tipo'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['so', 'SO'], ['serial', 'S/N'], ['utilizador', 'Utilizador atual'], ['setor', 'Setor'], ['status', 'Status'], ['senha', 'Senha'], ['ram', 'Memória RAM'], ['velocidade', 'Velocidade'], ['slots', 'Slots usados'], ['armazenamento', 'Armazenamento'], ['imei', 'IMEI'], ['imei2', 'IMEI 2'], ['linha', 'Linha'], ['operadora', 'Operadora'], ['chip', 'Chip'], ['valor', 'Valor'], ['defeitos', 'Defeitos'], ['observacoes', 'Observações']];
function exportCSV(list) {
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [CSV_COLS.map(c => cell(c[1])).join(';'), ...list.map(d => CSV_COLS.map(([k]) => cell(k === 'status' ? STATUS[d[k]]?.label : k === 'valor' && d.valor != null ? String(d.valor).replace('.', ',') : d[k])).join(';'))];
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `inventario-serhum-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  toast('success', 'Exportado', `${list.length} dispositivo(s) em CSV (abre no Excel).`);
}
function importCSV() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,text/csv';
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
    const rows = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()).map(l => l.split(';').map(c => c.replace(/^"|"$/g, '').replace(/""/g, '"').replace(/\s+/g, ' ').trim()));
    const head = rows.shift().map(norm);
    const find = (...names) => head.findIndex(h => names.some(n => h.includes(n)));
    const idx = { patrimonio: find('patrimonio'), tipo: find('tipo'), marca: find('marca'), modelo: find('modelo'), so: find('so', 'sistema'), serial: find('s/n', 'serial', 'serie'), utilizador: find('utilizador', 'usuario'), setor: find('setor'), senha: find('senha'), ram: find('memoria', 'ram'), velocidade: find('velocidade'), slots: find('slots'), armazenamento: find('armazenamento'), imei: find('imei'), linha: find('linha'), operadora: find('operadora'), valor: find('valor'), defeitos: find('defeito'), status: find('status') };
    if (idx.patrimonio < 0) return toast('error', 'CSV inválido', 'Coluna "Patrimônio" não encontrada.');
    const statusByLabel = Object.fromEntries(Object.entries(STATUS).map(([k, s]) => [norm(s.label), k]));
    const items = rows.map(r => {
      const o = {}; for (const [k, i] of Object.entries(idx)) if (i >= 0) o[k] = r[i] || null;
      if (!o.patrimonio) return null;
      const m = o.patrimonio.toUpperCase().match(/^([A-Z]+)\s*(\d+)$/); o.patrimonio = m ? `${m[1]} ${m[2].padStart(2, '0')}` : o.patrimonio.toUpperCase();
      o.tipo = /cel|smart|phone/i.test(o.tipo || '') || o.patrimonio.startsWith('CEL') ? 'celular' : 'notebook';
      o.valor = o.valor ? Number(o.valor.replace(/R\$|\s|\./g, '').replace(',', '.')) || null : null;
      if (o.defeitos && /^nenhum$/i.test(o.defeitos)) o.defeitos = null;
      o.status = statusByLabel[norm(o.status)] || (o.defeitos ? 'manutencao' : o.utilizador && !/sala de t\.?i/i.test(o.utilizador) ? 'em_uso' : 'disponivel');
      if (o.utilizador && /sala de t\.?i/i.test(o.utilizador)) { o.utilizador = null; o.setor = 'Sala de T.I'; }
      return o;
    }).filter(Boolean);
    const existing = new Set(state.devices.map(d => d.patrimonio.toUpperCase()));
    const novos = items.filter(i => !existing.has(i.patrimonio));
    const ok = await confirmBox({ title: 'Importar planilha?', text: `${items.length} linha(s) encontradas.<br><b>${novos.length} novo(s)</b> serão cadastrados; ${items.length - novos.length} já existem e serão ignorados.`, ok: 'Importar', danger: false, icon: 'upload' });
    if (!ok || !novos.length) return;
    const { data, error } = await sb.from('inv_devices').insert(novos).select();
    if (error) return toast('error', 'Erro na importação', error.message);
    state.devices.push(...data); updateBadges(); route();
    toast('success', 'Importação concluída', `${data.length} dispositivo(s) adicionados.`);
  };
  inp.click();
}

/* ================= Topbar ================= */
$('#newBtn').onclick = () => deviceForm();
$('#refreshBtn').onclick = async () => {
  const b = $('#refreshBtn svg'); b?.classList.add('spin');
  await loadAll(); route(); toast('info', 'Dados atualizados');
};
$('#menuBtn').onclick = () => openSide();
$('#sideOverlay').onclick = () => closeSide();
$('#mNew').onclick = () => $('#newBtn').click();
addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sidebar').classList.contains('open')) closeSide(); });
$('#globalSearch').addEventListener('input', debounce(e => {
  state.filters.q = e.target.value;
  if (!location.hash.startsWith('#/dispositivos')) { location.hash = '#/dispositivos'; }
  else { const fq = $('#fq'); if (fq) { fq.value = e.target.value; fq.dispatchEvent(new Event('input')); } }
}, 250));
const applyTheme = t => {
  document.documentElement.dataset.theme = t; localStorage.setItem('inv-theme', t);
  syncBarColor();
  $('#themeBtn').innerHTML = `<i data-lucide="${t === 'dark' ? 'sun' : 'moon'}"></i>`; $('#themeBtn').title = t === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'; icons();
};
$('#themeBtn').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  const r = $('#themeBtn').getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return applyTheme(next);
  const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const nextBg = next === 'dark' ? '#0f1220' : '#f4f6fb';
  // gota caindo
  const drop = document.createElement('div');
  drop.className = 'theme-drop'; drop.style.cssText = `left:${x}px;top:${y}px;--c:${nextBg}`;
  document.body.appendChild(drop);
  setTimeout(() => {
    drop.remove();
    const ring = document.createElement('div');
    ring.className = 'theme-ripple'; ring.style.cssText = `left:${x}px;top:${y}px;--c:${next === 'dark' ? '#7c5cff' : '#6d4bff'}`;
    document.body.appendChild(ring); setTimeout(() => ring.remove(), 1100);
    const vt = document.startViewTransition(() => applyTheme(next));
    vt.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${R * 0.18}px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`], offset: [0, 0.25, 1] },
      { duration: 850, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' }
    ));
  }, 380);
};
applyTheme(localStorage.getItem('inv-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
icons();

// fallback: se não houver evento de sessão em 4s, mostra login
setTimeout(() => { if (!$('#splash').classList.contains('out')) showScreen('auth'); }, 4000);

/* ================= Listas com pesquisa e campos numéricos ================= */
// Toda <select class="input"> vira uma lista moderna: abre um painel animado e, com mais de 7 opções, tem pesquisa.
// A <select> original continua no formulário (escondida), então valores, filtros e eventos "change" funcionam igual.
const SEL_VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
let comboOpen = null;
function enhanceSelect(sel) {
  if (sel.dataset.combo || sel.multiple) return;
  sel.dataset.combo = '1';
  const box = document.createElement('div');
  box.className = 'combo';
  sel.parentNode.insertBefore(box, sel);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'input combo-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.innerHTML = '<span class="combo-label"></span><i data-lucide="chevron-down" class="combo-chev"></i>';
  box.append(btn, sel);
  sel.classList.add('combo-native');
  sel.tabIndex = -1;
  const sync = () => {
    const o = sel.options[sel.selectedIndex];
    const lab = btn.querySelector('.combo-label');
    lab.textContent = o ? o.textContent : '';
    lab.classList.toggle('ph', !sel.value);
    btn.disabled = sel.disabled;
  };
  Object.defineProperty(sel, 'value', { configurable: true, get() { return SEL_VALUE.get.call(this); }, set(v) { SEL_VALUE.set.call(this, v); sync(); } });
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true });
  sel.addEventListener('change', sync);
  sync();
  btn.onclick = () => openCombo(sel, btn);
  btn.onkeydown = e => { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openCombo(sel, btn); } };
  icons();
}
function closeCombo() {
  if (!comboOpen) return;
  const { panel, btn } = comboOpen;
  comboOpen = null;
  btn.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
  panel.classList.add('out');
  setTimeout(() => panel.remove(), 160);
}
document.addEventListener('mousedown', e => { if (comboOpen && !comboOpen.panel.contains(e.target) && !comboOpen.btn.contains(e.target)) closeCombo(); }, true);
document.addEventListener('scroll', e => { if (comboOpen && !comboOpen.panel.contains(e.target)) closeCombo(); }, true);
window.addEventListener('resize', closeCombo);
function openCombo(sel, btn) {
  if (comboOpen?.sel === sel) return closeCombo();
  closeCombo();
  const opts = [...sel.options].map(o => ({ i: o.index, label: o.textContent, dis: o.disabled, n: norm(o.textContent) }));
  const searchable = opts.length > 7;
  const panel = document.createElement('div');
  panel.className = 'combo-panel';
  panel.innerHTML = `${searchable ? '<div class="combo-search"><i data-lucide="search"></i><input placeholder="Pesquisar…" autocomplete="off" spellcheck="false"></div>' : ''}<div class="combo-list" role="listbox"></div>`;
  document.body.appendChild(panel);
  const list = $('.combo-list', panel), inp = $('input', panel);
  let shown = opts, active = Math.max(0, opts.findIndex(o => o.i === sel.selectedIndex));
  const q = () => norm(inp?.value || '').trim();
  const hl = label => {
    const s = q(); const i = s ? norm(label).indexOf(s) : -1;
    return i < 0 ? esc(label) : esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + s.length)) + '</mark>' + esc(label.slice(i + s.length));
  };
  const render = () => {
    list.innerHTML = shown.length
      ? shown.map((o, k) => `<div class="combo-opt${o.i === sel.selectedIndex ? ' sel' : ''}${k === active ? ' active' : ''}${o.dis ? ' dis' : ''}" data-k="${k}" role="option"><span>${hl(o.label)}</span>${o.i === sel.selectedIndex ? '<i data-lucide="check"></i>' : ''}</div>`).join('')
      : '<div class="combo-empty"><i data-lucide="search-x"></i> Nada encontrado</div>';
    icons();
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  };
  const pick = o => {
    if (!o || o.dis) return;
    if (sel.selectedIndex !== o.i) { sel.selectedIndex = o.i; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    closeCombo(); btn.focus();
  };
  list.onmousedown = e => e.preventDefault();
  list.onclick = e => { const el = e.target.closest('[data-k]'); if (el) pick(shown[+el.dataset.k]); };
  list.onmousemove = e => { const el = e.target.closest('[data-k]'); if (el && +el.dataset.k !== active) { list.querySelector('.active')?.classList.remove('active'); el.classList.add('active'); active = +el.dataset.k; } };
  const key = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(shown.length - 1, active + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[active]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCombo(); btn.focus(); }
    else if (e.key === 'Tab') closeCombo();
  };
  if (inp) { inp.oninput = () => { const s = q(); shown = s ? opts.filter(o => o.n.includes(s)) : opts; active = 0; render(); }; inp.onkeydown = key; }
  else { panel.tabIndex = -1; panel.onkeydown = key; }
  render();
  const r = btn.getBoundingClientRect();
  const w = Math.max(r.width, 220);
  const h = Math.min(panel.offsetHeight, 340), below = innerHeight - r.bottom, up = below < h + 12 && r.top > below;
  panel.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  panel.style.width = w + 'px';
  if (up) panel.style.bottom = (innerHeight - r.top + 6) + 'px'; else panel.style.top = (r.bottom + 6) + 'px';
  panel.classList.toggle('up', up);
  comboOpen = { sel, btn, panel };
  btn.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
  (inp || panel).focus({ preventScroll: true });
}
// Campos numéricos: troca as setinhas do navegador por botões no visual do sistema
function enhanceNumber(inp) {
  if (inp.dataset.num) return;
  inp.dataset.num = '1';
  let host = inp.parentElement;
  if (!host.classList.contains('input-suffix')) {
    host = document.createElement('div');
    host.className = 'num-wrap';
    inp.parentNode.insertBefore(host, inp);
    host.appendChild(inp);
  }
  host.classList.add('has-step');
  const st = document.createElement('div');
  st.className = 'num-step';
  st.innerHTML = '<button type="button" tabindex="-1" data-d="1" aria-label="Aumentar"><i data-lucide="chevron-up"></i></button><button type="button" tabindex="-1" data-d="-1" aria-label="Diminuir"><i data-lucide="chevron-down"></i></button>';
  host.appendChild(st);
  st.onmousedown = e => e.preventDefault();
  st.onclick = e => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    try { if (+b.dataset.d > 0) inp.stepUp(); else inp.stepDown(); } catch { inp.value = (Number(inp.value) || 0) + Number(b.dataset.d); }
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    b.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1)' }], { duration: 160 });
  };
  icons();
}
const enhanceAll = root => {
  if (!(root instanceof Element)) return;
  (root.matches('select.input') ? [root] : $$('select.input', root)).forEach(enhanceSelect);
  (root.matches('input.input[type=number]') ? [root] : $$('input.input[type=number]', root)).forEach(enhanceNumber);
};
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(enhanceAll))).observe(document.body, { childList: true, subtree: true });
enhanceAll(document.body);

/* ================= Aplicativo (PWA) ================= */
(() => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const btn = $('#installBtn');
  let deferred = null;
  if (standalone) { document.documentElement.classList.add('is-app'); return; }
  if (ios) {
    btn.classList.remove('hidden');
    let seen = false; try { seen = localStorage.getItem('inv-ios-tip') === '1'; } catch {}
    if (!seen) setTimeout(() => topBanner({ id: 'iosTip', icon: 'maximize', tone: 'info', title: 'Use em tela cheia', text: 'Instale o Inventário na Tela de Início para esconder as barras do Safari.', action: 'Como instalar',
      onAction: () => btn.click(), onClose: () => { try { localStorage.setItem('inv-ios-tip', '1'); } catch {} } }), 2500);
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn.classList.remove('hidden'); });
  addEventListener('appinstalled', () => { btn.classList.add('hidden'); deferred = null; toast('success', 'Aplicativo instalado!', 'Abra o Inventário pelo ícone na área de trabalho ou na tela inicial.'); });
  btn.onclick = async () => {
    if (deferred) { deferred.prompt(); const { outcome } = await deferred.userChoice; if (outcome === 'accepted') btn.classList.add('hidden'); deferred = null; return; }
    openModal(`<div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="smartphone"></i></div><div><h2>Instalar o aplicativo</h2><p>Tenha o Inventário na tela inicial</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
      <div class="modal-body install-steps">
        ${ios ? `<div><b>1</b><span>Toque no botão <b>Compartilhar</b> <i data-lucide="share"></i> do Safari, na barra de baixo.</span></div>
        <div><b>2</b><span>Role a lista e toque em <b>Adicionar à Tela de Início</b> <i data-lucide="square-plus"></i>.</span></div>
        <div><b>3</b><span>Toque em <b>Adicionar</b>. O ícone do Inventário aparece na tela inicial.</span></div>`
        : `<div><b>1</b><span>No Chrome ou Edge, clique no ícone de instalar <i data-lucide="monitor-down"></i> na barra de endereço, ou abra o menu <b>⋮</b>.</span></div>
        <div><b>2</b><span>Escolha <b>Instalar Inventário</b> (no Edge: <b>Aplicativos → Instalar este site como um aplicativo</b>).</span></div>
        <div><b>3</b><span>O Inventário abre em janela própria e ganha atalho na área de trabalho e no menu Iniciar.</span></div>`}
      </div>`, 'sm');
  };
})();

/* ================= Menu lateral no celular: abrir, fechar e deslizar ================= */
function syncBarColor() { const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue(document.documentElement.classList.contains('side-lock') ? '--side' : '--bg').trim() || '#0d0f1c'; }
function openSide() { $('#sidebar').classList.add('open'); $('#sideOverlay').classList.add('show'); document.documentElement.classList.add('side-lock'); syncBarColor(); }
function closeSide() { $('#sidebar').classList.remove('open'); $('#sideOverlay').classList.remove('show'); document.documentElement.classList.remove('side-lock'); syncBarColor(); }
(() => {
  const side = $('#sidebar'), ov = $('#sideOverlay');
  const mobile = () => matchMedia('(max-width: 860px)').matches;
  let x0 = 0, y0 = 0, dx = 0, mode = null, wasOpen = false, W = 0, t0 = 0;
  const blocked = el => el.closest('input, textarea, select, .modal, .drawer, .kanban, .tabs, .table-wrap, .combo-panel, .ac-panel, [data-noswipe]');
  addEventListener('touchstart', e => {
    if (!mobile() || e.touches.length > 1) return;
    wasOpen = side.classList.contains('open');
    if (!wasOpen && (blocked(e.target) || document.querySelector('.modal-wrap:not(.hidden), .drawer-wrap:not(.hidden)'))) { mode = 'off'; return; }
    const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; dx = 0; mode = null; W = side.offsetWidth; t0 = Date.now();
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!mobile() || mode === 'off' || e.touches.length > 1) return;
    const p = e.touches[0]; dx = p.clientX - x0; const dy = p.clientY - y0;
    if (mode === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      mode = Math.abs(dx) > Math.abs(dy) * 1.3 && (wasOpen ? dx < 0 : dx > 0) ? 'drag' : 'off';
      if (mode === 'drag') { side.classList.add('dragging'); ov.classList.add('show', 'dragging'); }
    }
    if (mode !== 'drag') return;
    const pos = wasOpen ? Math.min(0, dx) : Math.min(0, -W + dx);
    side.style.transform = `translateX(${pos}px)`;
    ov.style.opacity = String(1 + pos / W);
  }, { passive: true });
  addEventListener('touchend', () => {
    if (mode !== 'drag') { mode = null; return; }
    const fast = Math.abs(dx) / Math.max(1, Date.now() - t0) > 0.45;
    const open = wasOpen ? !(dx < -W * 0.35 || (fast && dx < -30)) : (dx > W * 0.35 || (fast && dx > 30));
    side.classList.remove('dragging'); ov.classList.remove('dragging');
    side.style.transform = ''; ov.style.opacity = '';
    open ? openSide() : closeSide();
    mode = null;
  });
  addEventListener('touchcancel', () => { side.classList.remove('dragging'); ov.classList.remove('dragging'); side.style.transform = ''; ov.style.opacity = ''; if (!side.classList.contains('open')) ov.classList.remove('show'); mode = null; });
})();

/* ================= Avisos no topo (nova versão / dicas) ================= */
function topBanner({ id, icon, tone = 'primary', title, text, action, onAction, onClose, closable = true }) {
  if (document.getElementById(id)) return;
  const el = document.createElement('div');
  el.className = 'top-banner tb-' + tone; el.id = id; el.setAttribute('role', 'status');
  el.innerHTML = `<div class="tb-ico"><i data-lucide="${icon}"></i></div><div class="tb-txt"><b>${esc(title)}</b><span>${esc(text)}</span></div>
    ${action ? `<button class="btn primary sm tb-act"><i data-lucide="${tone === 'primary' ? 'refresh-cw' : 'arrow-right'}"></i>${esc(action)}</button>` : ''}
    ${closable ? '<button class="icon-btn tb-x" title="Fechar" aria-label="Fechar"><i data-lucide="x"></i></button>' : ''}`;
  const wrap = document.getElementById('topBanners') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'topBanners', className: 'top-banners' }));
  wrap.appendChild(el); icons();
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.querySelector('.tb-act')?.addEventListener('click', () => { onAction?.(el); });
  el.querySelector('.tb-x')?.addEventListener('click', () => { close(); onClose?.(); });
  return el;
}

(() => {
  const verOf = s => (String(s).match(/app\.js\?v=([\w.-]+)/) || [])[1];
  const current = verOf(document.querySelector('script[src*="app.js"]')?.getAttribute('src'));
  if (!current) return;
  let shown = false, last = 0;
  const check = async () => {
    if (shown || !navigator.onLine || Date.now() - last < 60000) return;
    last = Date.now();
    try {
      const html = await (await fetch('./index.html?check=' + Date.now(), { cache: 'no-store' })).text();
      const latest = verOf(html);
      if (latest && latest !== current) showUpdate();
    } catch {}
  };
  window.showUpdate = () => {
    if (shown) return; shown = true;
    topBanner({ id: 'updBanner', icon: 'sparkles', tone: 'primary', title: 'Nova atualização disponível', text: 'Atualize para usar a versão mais recente do Inventário.', action: 'Atualizar',
      onAction: async el => {
        const b = el.querySelector('.tb-act'); b.disabled = true; b.innerHTML = '<i data-lucide="loader-2" class="spin"></i>Atualizando…'; icons();
        try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
        try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch {}
        location.reload();
      },
      onClose: () => { shown = false; last = Date.now() + 30 * 60000; } });
  };
  setTimeout(check, 8000);
  setInterval(check, 5 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  addEventListener('online', check);
})();
