import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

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
  { k: 'so', label: 'Sistema operacional', list: 'sos' },
  { k: 'utilizador', label: 'Utilizador atual', list: 'users', span: 2 },
  { k: 'setor', label: 'Setor / Local', list: 'setores' },
  { k: 'senha', label: 'Senha / PIN', secret: true },
  // notebook
  { k: 'ram', label: 'Memória RAM', only: 'notebook', list: 'rams' },
  { k: 'velocidade', label: 'Velocidade RAM', only: 'notebook' },
  { k: 'slots', label: 'Slots usados', only: 'notebook', ph: '1 de 2' },
  // celular
  { k: 'imei', label: 'IMEI 1', only: 'celular' },
  { k: 'imei2', label: 'IMEI 2', only: 'celular' },
  { k: 'linha', label: 'Nº da linha', only: 'celular', ph: '(98) 9 0000-0000' },
  { k: 'operadora', label: 'Operadora', only: 'celular', list: 'operadoras' },
  { k: 'chip', label: 'ICCID do chip', only: 'celular' },
  // comum
  { k: 'armazenamento', label: 'Armazenamento', list: 'storages' },
  { k: 'valor', label: 'Valor (R$)', type: 'number' },
];

/* ================= Estado ================= */
const state = {
  user: null, me: null,
  devices: [], admins: [], history: [], salas: [],
  view: 'table',
  filters: { q: '', tipo: '', status: '', marca: '', so: '', ram: '', flag: '', sala: '' },
  sort: { k: 'patrimonio', dir: 1 },
  kanbanTipo: '', kanbanQ: '',
  probTab: 'defeitos',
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
    : 'Use o e-mail que foi liberado como administrador e crie sua senha. Você receberá um e-mail de confirmação.';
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
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) { toast('success', 'Conta criada!', 'Confirme pelo link enviado ao seu e-mail e depois entre.'); setAuthMode('login'); }
    }
  } catch (err) {
    const msg = /Invalid login/i.test(err.message) ? 'E-mail ou senha incorretos.'
      : /Email not confirmed/i.test(err.message) ? 'Confirme seu e-mail pelo link recebido antes de entrar.'
      : /already registered/i.test(err.message) ? 'Este e-mail já tem conta. Use "Entrar".'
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
  const [d, a, s] = await Promise.all([
    sb.from('inv_devices').select('*'),
    sb.from('inv_admins').select('*').order('created_at'),
    sb.from('inv_salas').select('*').order('nome'),
  ]);
  if (d.error) toast('error', 'Erro ao carregar dispositivos', d.error.message);
  state.salas = s.data || [];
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
}
const salaName = id => state.salas.find(s => s.id === id)?.nome || '';
const sortSalas = () => state.salas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
const uniq = k => [...new Set(state.devices.map(d => (d[k] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));

/* ================= Router ================= */
const routes = { dashboard: renderDashboard, dispositivos: renderDevices, kanban: renderKanban, salas: renderSalas, problemas: renderProblems, historico: renderHistory, admins: renderAdmins };
function route() {
  if (!booted) return;
  const r = (location.hash.replace('#/', '') || 'dashboard').split('?')[0];
  const fn = routes[r] || renderDashboard;
  $$('.sidebar nav a').forEach(a => a.classList.toggle('active', a.dataset.route === r));
  $('#sidebar').classList.remove('open'); $('#sideOverlay').classList.remove('show');
  const v = $('#view'); v.style.animation = 'none'; v.offsetHeight; v.style.animation = '';
  fn(v); icons();
}
window.addEventListener('hashchange', route);
const go = (r, filters) => { if (filters) Object.assign(state.filters, { q: '', tipo: '', status: '', marca: '', so: '', ram: '', flag: '', sala: '' }, filters); location.hash = '#/' + r; if (location.hash === '#/' + r) route(); };

/* ================= Dashboard ================= */
function renderDashboard(v) {
  const D = state.devices;
  const count = f => D.filter(f).length;
  const defects = D.filter(hasDefect);
  const incons = D.filter(d => issuesOf(d).length);
  const valor = D.reduce((s, d) => s + (+d.valor || 0), 0);
  const kpis = [
    { l: 'Total de dispositivos', v: D.length, i: 'boxes', c: 'c-primary', go: () => go('dispositivos', {}) },
    { l: 'Notebooks', v: count(d => d.tipo === 'notebook'), i: 'laptop', c: 'c-blue', go: () => go('dispositivos', { tipo: 'notebook' }) },
    { l: 'Celulares', v: count(d => d.tipo === 'celular'), i: 'smartphone', c: 'c-purple', go: () => go('dispositivos', { tipo: 'celular' }) },
    { l: 'Disponíveis', v: count(d => d.status === 'disponivel'), i: 'package-check', c: 'c-green', go: () => go('dispositivos', { status: 'disponivel' }) },
    { l: 'Com defeito', v: defects.length, i: 'triangle-alert', c: 'c-red', go: () => go('problemas') },
    { l: 'Dados inconsistentes', v: incons.length, i: 'file-warning', c: 'c-amber', go: () => { state.probTab = 'inconsistentes'; go('problemas'); } },
  ];
  const st = Object.entries(STATUS).map(([k, s]) => ({ k, ...s, n: count(d => d.status === k) }));
  let acc = 0; const total = D.length || 1;
  const grad = st.filter(s => s.n).map(s => { const a = acc; acc += s.n / total * 360; return `${s.hex} ${a}deg ${acc}deg`; }).join(',') || 'var(--border) 0 360deg';
  const brands = uniq('marca').map(m => ({ m, n: count(d => (d.marca || '').trim() === m) })).sort((a, b) => b.n - a.n).slice(0, 7);
  const maxB = Math.max(1, ...brands.map(b => b.n));
  const rams = uniq('ram').map(m => ({ m, n: count(d => (d.ram || '').trim() === m) })).sort((a, b) => b.n - a.n).slice(0, 6);
  const maxR = Math.max(1, ...rams.map(b => b.n));
  const sos = uniq('so').map(m => ({ m, n: count(d => (d.so || '').trim() === m) })).sort((a, b) => b.n - a.n);
  const maxS = Math.max(1, ...sos.map(b => b.n));
  const recent = [...D].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 8);

  v.innerHTML = `
    <div class="page-head"><div><h1>Dashboard</h1><p>Visão geral do patrimônio de T.I da Serhum</p></div>
      <div class="actions"><button class="btn ghost" id="expBtn"><i data-lucide="download"></i> Exportar CSV</button></div></div>
    <div class="kpis">${kpis.map((k, i) => `<div class="card kpi" data-k="${i}" style="animation-delay:${i * 60}ms"><div class="kpi-icon ${k.c}"><i data-lucide="${k.i}"></i></div><div><b data-count="${k.v}">0</b><span>${k.l}</span></div></div>`).join('')}</div>
    <div class="grid-2">
      <div class="card card-pad"><h3><i data-lucide="pie-chart"></i> Status dos dispositivos <small>clique para filtrar</small></h3>
        <div class="donut-wrap"><div class="donut" style="background:conic-gradient(${grad})"><div class="donut-center"><b>${D.length}</b><span>dispositivos</span></div></div>
        <div class="legend">${st.map(s => `<div data-st="${s.k}"><i style="background:${s.hex}"></i>${s.label}<b>${s.n}</b></div>`).join('')}</div></div>
        <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);display:flex;justify-content:space-between;color:var(--muted);font-size:13px"><span>Valor estimado registrado</span><b style="color:var(--text)">${money(valor)}</b></div>
      </div>
      <div class="card card-pad"><h3><i data-lucide="bell-ring"></i> Alertas <small>${defects.length} defeito(s)</small></h3>
        <div class="mini-list">${defects.length ? defects.map(d => `<div class="mini-item" data-id="${d.id}"><div class="kpi-icon c-red"><i data-lucide="wrench"></i></div><div><b>${esc(d.patrimonio)} · ${esc(d.marca || '')} ${esc(d.modelo || '')}</b><small>${esc(d.defeitos)}</small></div>${statusBadge(d.status)}</div>`).join('') : `<div class="empty"><div class="kpi-icon c-green"><i data-lucide="party-popper"></i></div><b>Nenhum defeito!</b></div>`}</div>
      </div>
    </div>
    <div class="grid-3">
      <div class="card card-pad"><h3><i data-lucide="tag"></i> Por marca</h3><div class="bars">${brands.map(b => `<div class="bar-row" data-marca="${esc(b.m)}"><span>${esc(b.m)}</span><div class="bar-track"><div class="bar-fill" data-w="${b.n / maxB * 100}"></div></div><b>${b.n}</b></div>`).join('')}</div></div>
      <div class="card card-pad"><h3><i data-lucide="memory-stick"></i> Memória RAM</h3><div class="bars">${rams.map(b => `<div class="bar-row" data-ram="${esc(b.m)}"><span>${esc(b.m)}</span><div class="bar-track"><div class="bar-fill" data-w="${b.n / maxR * 100}" style="background:linear-gradient(90deg,#12b76a,#2e90fa)"></div></div><b>${b.n}</b></div>`).join('')}</div>
        <h3 style="margin-top:22px"><i data-lucide="monitor"></i> Sistema operacional</h3><div class="bars">${sos.map(b => `<div class="bar-row" data-so="${esc(b.m)}"><span>${esc(b.m)}</span><div class="bar-track"><div class="bar-fill" data-w="${b.n / maxS * 100}" style="background:linear-gradient(90deg,#f79009,#f04438)"></div></div><b>${b.n}</b></div>`).join('')}</div></div>
      <div class="card card-pad"><h3><i data-lucide="activity"></i> Atualizados recentemente</h3><div class="mini-list">${recent.map(d => `<div class="mini-item" data-id="${d.id}">${tipoIcon(d.tipo)}<div><b>${esc(d.patrimonio)}</b><small>${esc(d.utilizador || STATUS[d.status]?.label)}</small></div><time>${ago(d.updated_at)}</time></div>`).join('')}</div></div>
    </div>`;
  $$('.kpi', v).forEach(el => el.onclick = () => kpis[el.dataset.k].go());
  $$('[data-st]', v).forEach(el => el.onclick = () => go('dispositivos', { status: el.dataset.st }));
  $$('[data-marca]', v).forEach(el => el.onclick = () => go('dispositivos', { marca: el.dataset.marca }));
  $$('[data-ram]', v).forEach(el => el.onclick = () => go('dispositivos', { ram: el.dataset.ram }));
  $$('[data-so]', v).forEach(el => el.onclick = () => go('dispositivos', { so: el.dataset.so }));
  $$('[data-id]', v).forEach(el => el.onclick = () => showDevice(el.dataset.id));
  $('#expBtn', v).onclick = () => exportCSV(state.devices);
  requestAnimationFrame(() => setTimeout(() => $$('.bar-fill', v).forEach(b => b.style.width = b.dataset.w + '%'), 50));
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
    L.innerHTML = state.view === 'table' ? tableHTML(list) : cardsHTML(list);
    bindList(L); icons();
  };
  $('#fq').oninput = debounce(e => { state.filters.q = e.target.value; draw(); }, 150);
  $$('[data-tipo]', v).forEach(b => b.onclick = () => { state.filters.tipo = b.dataset.tipo; $$('[data-tipo]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $$('[data-f]', v).forEach(s => s.onchange = () => { state.filters[s.dataset.f] = s.value; draw(); });
  $$('[data-view]', v).forEach(b => b.onclick = () => { state.view = b.dataset.view; $$('[data-view]', v).forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $('#clearF').onclick = () => { go('dispositivos', {}); };
  $('#expBtn').onclick = () => exportCSV(filtered());
  $('#impBtn').onclick = importCSV;
  draw();
}

function tableHTML(list) {
  const cols = [['patrimonio', 'Patrimônio'], ['marca', 'Marca / Modelo'], ['utilizador', 'Utilizador'], ['status', 'Status'], ['ram', 'Config.'], ['senha', 'Senha'], ['defeitos', 'Condição']];
  const s = state.sort;
  return `<div class="card table-wrap"><table><thead><tr>${cols.map(([k, l]) => `<th data-sort="${k}" class="${s.k === k ? 'sorted' : ''}">${l} <span class="sort">${s.k === k ? (s.dir > 0 ? '▲' : '▼') : '↕'}</span></th>`).join('')}<th></th></tr></thead><tbody>
  ${list.map((d, i) => {
    const iss = issuesOf(d);
    return `<tr data-id="${d.id}" style="animation-delay:${Math.min(i, 25) * 15}ms">
      <td><div class="pat">${tipoIcon(d.tipo)}${esc(d.patrimonio)}</div></td>
      <td><b>${esc(d.marca || '—')}</b><div class="cell-sub">${esc(d.modelo || '')}</div></td>
      <td class="wrap">${d.utilizador ? esc(d.utilizador) : `<span class="muted">${esc(d.setor || '—')}</span>`}${d.sala_id ? `<div class="cell-sub"><i data-lucide="door-open" style="width:12px;height:12px;vertical-align:-2px"></i> ${esc(salaName(d.sala_id))}</div>` : ''}</td>
      <td>${statusBadge(d.status)}</td>
      <td class="wrap">${d.tipo === 'celular' ? `${esc(d.armazenamento || '—')}<div class="cell-sub">${esc(d.operadora || '')} ${esc(d.linha || '')}</div>` : `${esc(d.ram || '—')} · ${esc(d.armazenamento || '—')}<div class="cell-sub">${esc(d.velocidade || '')} ${d.slots ? '· ' + esc(d.slots) : ''}</div>`}</td>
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
      <div class="drawer-section"><h4>Responsável</h4><div class="kv">${kv('Utilizador', esc(d.utilizador))}${kv('Setor / Local', esc(d.setor))}${kv('Sala', esc(salaName(d.sala_id)))}${kv('Líder da sala', esc(state.salas.find(s => s.id === d.sala_id)?.lider))}</div></div>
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
  const h = await loadHistory(id);
  const tl = $('#devTl'); if (tl) { tl.innerHTML = h.length ? h.map(timelineItem).join('') : '<span class="muted">Sem alterações registradas ainda.</span>'; icons(); }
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
  const lists = { brands: uniq('marca').concat(KNOWN_BRANDS), models: uniq('modelo'), sos: uniq('so').concat(['W11 Pro', 'Android', 'iOS']), users: uniq('utilizador'), setores: uniq('setor'), rams: uniq('ram'), storages: uniq('armazenamento'), operadoras: ['Vivo', 'Claro', 'TIM', 'Oi', ...uniq('operadora')] };
  const dl = Object.entries(lists).map(([k, arr]) => `<datalist id="dl-${k}">${[...new Set(arr)].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`).join('');
  const fieldHTML = f => `<label class="field ${f.span === 2 ? 'span-2' : ''}" data-only="${f.only || ''}"><span>${f.label}${f.req ? ' <b>*</b>' : ''}</span>
    ${f.secret ? `<div class="input-icon"><i data-lucide="key-round"></i><input class="input" type="password" name="${f.k}" value="${esc(d[f.k])}" autocomplete="off"><button type="button" class="eye" data-eye2><i data-lucide="eye"></i></button></div>`
      : `<input class="input" name="${f.k}" ${f.type ? `type="${f.type}" step="0.01" min="0"` : ''} ${f.list ? `list="dl-${f.list}"` : ''} ${f.req ? 'required' : ''} placeholder="${esc(f.ph || '')}" value="${esc(d[f.k])}" autocomplete="off">`}</label>`;
  const m = openModal(`
    <div class="modal-head"><div class="kpi-icon c-primary"><i data-lucide="${isNew ? 'plus' : 'pencil'}"></i></div><div><h2>${isNew ? 'Novo dispositivo' : 'Editar ' + esc(d.patrimonio)}</h2><p>${isNew ? 'Cadastre um notebook ou celular' : 'Altere as informações e salve'}</p></div><button class="icon-btn" data-close><i data-lucide="x"></i></button></div>
    <form class="modal-body" id="devForm" novalidate>${dl}
      <div class="form-grid">
        <div class="type-switch">
          <label><input type="radio" name="tipo" value="notebook" ${d.tipo === 'notebook' ? 'checked' : ''}><div class="kpi-icon c-blue"><i data-lucide="laptop"></i></div><div><b>Notebook</b><small>Computador portátil</small></div></label>
          <label><input type="radio" name="tipo" value="celular" ${d.tipo === 'celular' ? 'checked' : ''}><div class="kpi-icon c-purple"><i data-lucide="smartphone"></i></div><div><b>Celular</b><small>Smartphone corporativo</small></div></label>
        </div>
        <div class="form-section">Status</div>
        <div class="status-pick">${Object.entries(STATUS).map(([k, s]) => `<label style="color:${s.hex}"><input type="radio" name="status" value="${k}" ${d.status === k ? 'checked' : ''}><i style="background:${s.hex}"></i><span style="color:var(--text)">${s.label}</span></label>`).join('')}</div>
        <div class="form-section">Dados do dispositivo</div>
        ${FIELDS.map(fieldHTML).join('')}
        <div class="form-section">Localização</div>
        <label class="field span-3"><span>Sala</span><select class="input" name="sala_id"><option value="">— Sem sala —</option>${state.salas.map(s => `<option value="${s.id}" ${d.sala_id === s.id ? 'selected' : ''}>${esc(s.nome)}${s.lider ? ' · ' + esc(s.lider) : ''}</option>`).join('')}</select></label>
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
  };
  form.patrimonio.oninput = () => form.patrimonio.dataset.touched = 1;
  $$('[name=tipo]', form).forEach(r => r.onchange = applyTipo); applyTipo();
  $$('[data-eye2]', form).forEach(b => b.onclick = () => { const i = b.previousElementSibling; i.type = i.type === 'password' ? 'text' : 'password'; });
  form.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(form); const row = {};
    const tipo = fd.get('tipo');
    for (const [k, val] of fd.entries()) row[k] = String(val).trim() || null;
    FIELDS.filter(f => f.only && f.only !== tipo).forEach(f => row[f.k] = null);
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
      return `<div class="kcol" data-col="${k}" style="animation-delay:${ci * 70}ms"><div class="kcol-head"><span class="dot" style="background:${s.hex}"></span>${s.label}<em>${items.length}</em></div>
        <div class="kcol-body">${items.map(d => `<div class="kcard" draggable="true" data-id="${d.id}">
          <div class="kcard-top"><i data-lucide="${TIPO[d.tipo].icon}" style="width:15px;color:var(--muted)"></i><b>${esc(d.patrimonio)}</b><span class="tag c-gray">${esc(d.marca || '?')}</span></div>
          <small>${esc(d.modelo || 'Modelo não informado')}${d.ram ? ' · ' + esc(d.ram) : ''}</small>
          ${d.utilizador ? `<small style="display:flex;gap:6px;align-items:center;color:var(--text)"><i data-lucide="user" style="width:13px"></i>${esc(d.utilizador)}</small>` : ''}
          ${hasDefect(d) ? `<div class="warn-line"><i data-lucide="wrench"></i>${esc(d.defeitos)}</div>` : ''}
        </div>`).join('') || '<small class="muted" style="text-align:center;padding:20px 0">Solte cartões aqui</small>'}</div></div>`;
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
    : `<div class="sala-grid">${salas.map((s, i) => {
      const devs = state.devices.filter(d => d.sala_id === s.id);
      const prob = devs.filter(d => hasDefect(d)).length;
      return `<div class="card sala-card" data-sala="${s.id}" style="animation-delay:${Math.min(i, 20) * 50}ms">
        <div class="sala-head">
          <div class="kpi-icon c-primary"><i data-lucide="door-open"></i></div>
          <div class="sala-title"><b>${esc(s.nome)}</b><small><i data-lucide="user-round"></i>${s.lider ? esc(s.lider) : '<span class="muted">Sem líder definido</span>'}</small></div>
          <div class="sala-menu"><button class="icon-btn" data-edit-sala title="Editar sala"><i data-lucide="pencil"></i></button><button class="icon-btn danger" data-del-sala title="Excluir sala"><i data-lucide="trash-2"></i></button></div>
        </div>
        <div class="sala-stats">
          <span><i data-lucide="laptop"></i>${devs.filter(d => d.tipo === 'notebook').length} notebook(s)</span>
          ${devs.some(d => d.tipo === 'celular') ? `<span><i data-lucide="smartphone"></i>${devs.filter(d => d.tipo === 'celular').length} celular(es)</span>` : ''}
          ${prob ? `<span class="c-red"><i data-lucide="wrench"></i>${prob} com defeito</span>` : ''}
        </div>
        <div class="sala-devs">${devs.length ? devs.map(d => `<div class="sala-dev ${hasDefect(d) ? 'bad' : ''}" data-dev="${d.id}" title="${esc(d.marca || '')} ${esc(d.modelo || '')}">
            <i data-lucide="${TIPO[d.tipo].icon}"></i><b>${esc(d.patrimonio)}</b><small>${esc(d.utilizador || STATUS[d.status].label)}</small>
            <button data-unlink title="Desvincular da sala"><i data-lucide="x"></i></button></div>`).join('')
          : '<p class="muted sala-empty">Nenhum dispositivo vinculado ainda.</p>'}</div>
        <button class="btn ghost sm block" data-link><i data-lucide="link"></i> Vincular dispositivos</button>
      </div>`;
    }).join('')}</div>`}`;
  $('#addSala', v).onclick = () => salaForm();
  $('#addSala2', v) && ($('#addSala2', v).onclick = () => salaForm());
  $('#semSala', v) && ($('#semSala', v).onclick = () => go('dispositivos', { sala: '__none' }));
  $('#sq', v) && ($('#sq', v).oninput = debounce(e => { salaQ = e.target.value; renderSalas(v); icons(); const i = $('#sq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 200));
  $$('.sala-card', v).forEach(c => {
    const id = c.dataset.sala;
    $('[data-edit-sala]', c).onclick = () => salaForm(state.salas.find(s => s.id === id));
    $('[data-del-sala]', c).onclick = () => deleteSala(id);
    $('[data-link]', c).onclick = () => linkDevices(id);
    $$('[data-dev]', c).forEach(el => el.onclick = async e => {
      const did = el.dataset.dev;
      if (e.target.closest('[data-unlink]')) {
        el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], { duration: 200, fill: 'forwards' });
        if (await quickUpdate(did, { sala_id: null }, 'Desvinculado da sala')) setTimeout(route, 200);
        return;
      }
      showDevice(did);
    });
  });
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
  const n = state.devices.filter(d => d.sala_id === id).length;
  const ok = await confirmBox({ title: `Excluir ${s.nome}?`, text: n ? `Os <b>${n}</b> dispositivo(s) desta sala continuam cadastrados, apenas ficarão <b>sem sala</b>.` : 'A sala está vazia.', ok: 'Excluir sala' });
  if (!ok) return;
  const { error } = await sb.from('inv_salas').delete().eq('id', id);
  if (error) return toast('error', 'Erro ao excluir', error.message);
  state.salas = state.salas.filter(x => x.id !== id);
  state.devices.forEach(d => { if (d.sala_id === id) d.sala_id = null; });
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

/* ================= Problemas ================= */
function renderProblems(v) {
  const defects = state.devices.filter(hasDefect);
  const incons = state.devices.filter(d => issuesOf(d).length);
  const tab = state.probTab;
  const list = tab === 'defeitos' ? defects : incons;
  v.innerHTML = `
    <div class="page-head"><div><h1>Problemas</h1><p>Defeitos registrados e dados que precisam ser revisados</p></div></div>
    <div class="tabs"><button data-tab="defeitos" class="${tab === 'defeitos' ? 'active' : ''}"><i data-lucide="wrench"></i> Defeitos <em>${defects.length}</em></button><button data-tab="inconsistentes" class="${tab === 'inconsistentes' ? 'active' : ''}"><i data-lucide="file-warning"></i> Dados inconsistentes <em>${incons.length}</em></button></div>
    <div class="prob-list">${list.length ? list.map((d, i) => {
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
    }).join('') : `<div class="card empty"><div class="kpi-icon c-green"><i data-lucide="party-popper"></i></div><b>Nenhum problema por aqui!</b><span>Tudo certo nesta categoria.</span></div>`}</div>`;
  $$('[data-tab]', v).forEach(b => b.onclick = () => { state.probTab = b.dataset.tab; route(); });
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

/* ================= Histórico ================= */
const FIELD_LABEL = Object.fromEntries([...FIELDS.map(f => [f.k, f.label]), ['status', 'Status'], ['tipo', 'Tipo'], ['defeitos', 'Defeitos'], ['observacoes', 'Observações'], ['sala_id', 'Sala']]);
function timelineItem(h) {
  const cfg = { criado: ['c-green', 'plus', 'cadastrou'], editado: ['c-blue', 'pencil', 'editou'], excluido: ['c-red', 'trash-2', 'excluiu'] }[h.acao] || ['c-gray', 'circle', h.acao];
  const fmt = (k, v) => v == null || v === '' ? '∅' : k === 'status' ? (STATUS[v]?.label || v) : k === 'sala_id' ? (salaName(v) || 'sala removida') : String(v);
  const diff = h.acao === 'editado' && h.alteracoes ? `<div class="diff">${Object.entries(h.alteracoes).map(([k, c]) => `<div><span>${esc(FIELD_LABEL[k] || k)}</span><s>${esc(fmt(k, c.de))}</s>→<ins>${esc(fmt(k, c.para))}</ins></div>`).join('')}</div>` : '';
  return `<div class="tl-item"><div class="kpi-icon ${cfg[0]}"><i data-lucide="${cfg[1]}"></i></div><div class="tl-body"><b>${esc(h.autor ? h.autor.split('@')[0] : 'Sistema')}</b> ${cfg[2]} <b>${esc(h.patrimonio || '')}</b><small>${fmtDate(h.created_at)} · ${ago(h.created_at)}</small>${diff}</div></div>`;
}
async function renderHistory(v) {
  v.innerHTML = `<div class="page-head"><div><h1>Histórico</h1><p>Todas as alterações feitas no inventário (últimas 200)</p></div></div>
    <div class="card card-pad"><div class="timeline" id="tl">${'<div class="skel" style="height:56px;margin-bottom:12px"></div>'.repeat(5)}</div></div>`;
  const h = await loadHistory();
  const tl = $('#tl'); if (!tl) return;
  tl.innerHTML = h.length ? h.map(timelineItem).join('') : `<div class="empty"><div class="kpi-icon c-gray"><i data-lucide="history"></i></div><b>Sem registros ainda</b><span>As próximas alterações aparecerão aqui.</span></div>`;
  icons();
}

/* ================= Admins ================= */
function renderAdmins(v) {
  const owner = state.me?.role === 'owner';
  v.innerHTML = `
    <div class="page-head"><div><h1>Administradores</h1><p>Pessoas com acesso ao sistema</p></div>
      ${owner ? `<div class="actions"><button class="btn primary" id="addAdm"><i data-lucide="user-plus"></i> Adicionar administrador</button></div>` : ''}</div>
    <div class="info-box"><i data-lucide="info"></i><div>Para dar acesso a alguém: <b>1)</b> adicione o e-mail da pessoa aqui; <b>2)</b> ela abre o site, clica em <b>Primeiro acesso</b> e cria a própria senha com esse mesmo e-mail. ${owner ? '' : '<br><b>Somente o administrador principal pode adicionar ou remover administradores.</b>'}</div></div>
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
        </div>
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
      </form>
      <div class="modal-foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" form="admF"><i data-lucide="check"></i> Adicionar</button></div>`, 'sm');
    $('#admF', m).onsubmit = async e => {
      e.preventDefault();
      const row = { email: e.target.email.value.trim().toLowerCase(), nome: e.target.nome.value.trim() || null, role: e.target.role.value, added_by: state.user.email };
      const { data, error } = await sb.from('inv_admins').insert(row).select().single();
      if (error) return toast('error', 'Erro', /duplicate/.test(error.message) ? 'Este e-mail já é administrador.' : error.message);
      state.admins.push(data); route();
      toast('success', 'Administrador adicionado', row.email);
      setTimeout(() => inviteModal(data), 300);
    };
  };
  $$('[data-invite]', v).forEach(b => b.onclick = () => inviteModal(state.admins.find(a => a.email === b.dataset.invite)));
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
3. Informe o e-mail corporativo ${a.email} e cadastre uma senha pessoal.
4. Confirme o cadastro por meio do link que será enviado para este e-mail.
5. Após a confirmação, utilize a opção "Entrar" com o e-mail e a senha cadastrados.

Caso já possua acesso ao Portal Serhum com este mesmo e-mail, utilize diretamente a opção "Entrar" com a senha já existente.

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
        <a class="btn ghost" href="${esc(mailto)}"><i data-lucide="app-window"></i> App de e-mail</a>
        <button class="btn ghost" data-copy-inv><i data-lucide="copy"></i> Copiar mensagem</button>
      </div>
      <p class="muted" style="font-size:12.5px">O e-mail abre pronto, com o link do site. É só clicar em enviar.</p>
    </div>`);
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
$('#menuBtn').onclick = () => { $('#sidebar').classList.add('open'); $('#sideOverlay').classList.add('show'); };
$('#sideOverlay').onclick = () => { $('#sidebar').classList.remove('open'); $('#sideOverlay').classList.remove('show'); };
$('#globalSearch').addEventListener('input', debounce(e => {
  state.filters.q = e.target.value;
  if (!location.hash.startsWith('#/dispositivos')) { location.hash = '#/dispositivos'; }
  else { const fq = $('#fq'); if (fq) { fq.value = e.target.value; fq.dispatchEvent(new Event('input')); } }
}, 250));
const applyTheme = t => {
  document.documentElement.dataset.theme = t; localStorage.setItem('inv-theme', t);
  $('#themeBtn').innerHTML = `<i data-lucide="${t === 'dark' ? 'sun' : 'moon'}"></i>`; $('#themeBtn').title = t === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'; icons();
};
$('#themeBtn').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
applyTheme(localStorage.getItem('inv-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
icons();

// fallback: se não houver evento de sessão em 4s, mostra login
setTimeout(() => { if (!$('#splash').classList.contains('out')) showScreen('auth'); }, 4000);
