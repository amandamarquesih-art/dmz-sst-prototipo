/* DMZ SST — protótipo funcional (100% client-side, dados em localStorage) */

/* ---------------------------------------------------------------------- */
/* Utilidades                                                               */
/* ---------------------------------------------------------------------- */

const DB_KEYS = ['empresas', 'funcionarios', 'contratos', 'transmissoes', 'agenda', 'counters', 'session'];

function dbGet(key, fallback) {
  try {
    const raw = localStorage.getItem('dmz_' + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function dbSet(key, value) {
  localStorage.setItem('dmz_' + key, JSON.stringify(value));
}

function pad(n, len) { return String(n).padStart(len, '0'); }
function nextId(kind) {
  const counters = dbGet('counters', {});
  counters[kind] = (counters[kind] || 0) + 1;
  dbSet('counters', counters);
  const n = counters[kind];
  if (kind === 'empresa') return 'EMP-' + pad(n, 4);
  if (kind === 'funcao') return 'FUN-' + pad(n, 2);
  if (kind === 'func') return 'FUNC-' + pad(n, 4);
  if (kind === 'contrato') return 'CTR-' + pad(n, 4);
  if (kind === 'transmissao') return 'TR-' + pad(n, 4);
  if (kind === 'agenda') return 'AG-' + pad(n, 4);
  return String(n);
}

function onlyDigits(s) { return (s || '').replace(/\D/g, ''); }

function maskCPF(v) {
  v = onlyDigits(v).slice(0, 11);
  if (v.length > 9) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4');
  if (v.length > 6) return v.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
  if (v.length > 3) return v.replace(/(\d{3})(\d{1,3})/, '$1.$2');
  return v;
}
function maskCNPJ(v) {
  v = onlyDigits(v).slice(0, 14);
  if (v.length > 12) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})/, '$1.$2.$3/$4-$5');
  if (v.length > 8) return v.replace(/(\d{2})(\d{3})(\d{3})(\d{1,4})/, '$1.$2.$3/$4');
  if (v.length > 5) return v.replace(/(\d{2})(\d{3})(\d{1,3})/, '$1.$2.$3');
  if (v.length > 2) return v.replace(/(\d{2})(\d{1,3})/, '$1.$2');
  return v;
}

function isValidCPF(cpfRaw) {
  const cpf = onlyDigits(cpfRaw);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digits = cpf.split('').map(Number);
  function calc(len, factorStart) {
    let sum = 0, f = factorStart;
    for (let i = 0; i < len; i++) sum += digits[i] * f--;
    let r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  }
  return calc(9, 10) === digits[9] && calc(10, 11) === digits[10];
}
function isValidCNPJ(cnpjRaw) {
  const cnpj = onlyDigits(cnpjRaw);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digits = cnpj.split('').map(Number);
  const w1 = [5,4,3,2,9,8,7,6,5,4,3,2];
  const w2 = [6,5,4,3,2,9,8,7,6,5,4,3,2];
  function calc(len, weights) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += digits[i] * weights[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  }
  return calc(12, w1) === digits[12] && calc(13, w2) === digits[13];
}

function todayISO() { return new Date().toISOString().slice(0, 10); }
function addDaysISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function daysBetween(isoDate) {
  const a = new Date(isoDate + 'T00:00:00');
  const b = new Date(todayISO() + 'T00:00:00');
  return Math.round((b - a) / 86400000); // positivo = venceu há N dias
}
function fmtDateBR(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

/* ---------------------------------------------------------------------- */
/* Seed de dados (só roda uma vez, no primeiro acesso)                     */
/* ---------------------------------------------------------------------- */

function seedIfEmpty() {
  if (dbGet('empresas', null)) return;

  const empresas = [
    { id: 'EMP-0001', razaoSocial: 'Metalúrgica Horizonte Ltda.', cnpj: '12.345.678/0001-95', telefone: '(51) 3222-4455', endereco: 'Av. Industrial, 2300 — Porto Alegre/RS', funcoes: [
      { id: 'FUN-01', nome: 'Soldador' },
      { id: 'FUN-02', nome: 'Operador de empilhadeira' },
      { id: 'FUN-03', nome: 'Auxiliar de produção' }
    ]},
    { id: 'EMP-0014', razaoSocial: 'Comércio Vale Verde ME', cnpj: '45.678.901/0001-75', telefone: '(51) 3344-1120', endereco: 'Rua das Flores, 88 — Canoas/RS', funcoes: [
      { id: 'FUN-04', nome: 'Atendente' }
    ]},
    { id: 'EMP-0022', razaoSocial: 'Transportes Rio Grande S/A', cnpj: '78.901.234/0001-05', telefone: '(51) 3555-7788', endereco: 'Av. dos Caminhoneiros, 500 — Gravataí/RS', funcoes: [
      { id: 'FUN-05', nome: 'Motorista' }
    ]}
  ];

  const funcionarios = [
    { id: 'FUNC-0482', nome: 'Carlos Eduardo Silva', cpf: '123.456.789-09', empresaId: 'EMP-0001', funcaoId: 'FUN-01', departamento: 'Produção', admissao: '2024-03-12', status: 'Ativo' },
    { id: 'FUNC-0511', nome: 'Mariana Costa Lima', cpf: '234.567.891-73', empresaId: 'EMP-0001', funcaoId: 'FUN-02', departamento: 'Logística', admissao: '2024-06-04', status: 'Ativo' },
    { id: 'FUNC-0623', nome: 'Rafael Souza Pinto', cpf: '345.678.912-28', empresaId: 'EMP-0001', funcaoId: 'FUN-03', departamento: 'Produção', admissao: '2025-11-19', status: 'Pendente de exames' }
  ];

  const contratos = [
    { id: 'CTR-0001', empresaId: 'EMP-0001', valorMensal: 1800, vencimento: addDaysISO(4) },
    { id: 'CTR-0014', empresaId: 'EMP-0014', valorMensal: 950, vencimento: addDaysISO(-3) },
    { id: 'CTR-0022', empresaId: 'EMP-0022', valorMensal: 2400, vencimento: addDaysISO(9) }
  ];

  const transmissoes = [
    { id: 'TR-0001', evento: 'S-2220', empresaId: 'EMP-0001', data: addDaysISO(-3) + 'T14:02', status: 'Confirmado', nota: 'Lote 12' },
    { id: 'TR-0002', evento: 'S-2210', empresaId: 'EMP-0022', data: addDaysISO(-4) + 'T09:15', status: 'Aguardando retorno', nota: 'CAT' },
    { id: 'TR-0003', evento: 'S-2240', empresaId: 'EMP-0014', data: addDaysISO(-6) + 'T16:40', status: 'Erro', nota: 'Falha na transmissão' }
  ];

  const agenda = [
    { id: 'AG-0001', data: addDaysISO(0), hora: '09:30', descricao: 'Exame periódico — Empresa EMP-0045' },
    { id: 'AG-0002', data: addDaysISO(0), hora: '14:00', descricao: 'Transmissão S-2220, lote 12' }
  ];

  dbSet('empresas', empresas);
  dbSet('funcionarios', funcionarios);
  dbSet('contratos', contratos);
  dbSet('transmissoes', transmissoes);
  dbSet('agenda', agenda);
  dbSet('counters', { empresa: 22, funcao: 5, func: 623, contrato: 22, transmissao: 3, agenda: 2 });
}

/* ---------------------------------------------------------------------- */
/* Autenticação                                                             */
/* ---------------------------------------------------------------------- */

const DEMO_CREDENTIAL = { email: 'admin@dmzassessoria.com.br', senha: 'dmz2026' };

function isLoggedIn() { return !!dbGet('session', null); }
function login(email, senha) {
  if (email.trim().toLowerCase() === DEMO_CREDENTIAL.email && senha === DEMO_CREDENTIAL.senha) {
    dbSet('session', { email, loginEm: new Date().toISOString() });
    return true;
  }
  return false;
}
function logout() { localStorage.removeItem('dmz_session'); }

/* ---------------------------------------------------------------------- */
/* Router                                                                   */
/* ---------------------------------------------------------------------- */

const app = document.getElementById('app');

const PUBLIC_ROUTES = ['#/login', '#/recuperar-senha'];

function currentRoute() { return location.hash || '#/login'; }

function navigate(hash) { location.hash = hash; }

window.addEventListener('hashchange', render);
window.addEventListener('DOMContentLoaded', () => { seedIfEmpty(); render(); });

function render() {
  const route = currentRoute();
  const authed = isLoggedIn();

  if (!authed && !PUBLIC_ROUTES.includes(route.split('?')[0])) {
    navigate('#/login');
    return;
  }
  if (authed && PUBLIC_ROUTES.includes(route.split('?')[0])) {
    navigate('#/home');
    return;
  }

  const [path, query] = route.replace('#', '').split('?');
  const parts = path.split('/').filter(Boolean);

  if (parts[0] === 'login') return renderLogin();
  if (parts[0] === 'recuperar-senha') return renderRecuperarSenha();
  if (parts[0] === 'home') return renderShell('home', renderHome());
  if (parts[0] === 'empresas' && parts[1]) return renderShell('empresas', renderEmpresaDetalhe(parts[1]));
  if (parts[0] === 'empresas') return renderShell('empresas', renderEmpresas());
  if (parts[0] === 'funcionarios') return renderShell('funcionarios', renderFuncionarios());
  if (parts[0] === 'financeiro') return renderShell('financeiro', renderFinanceiro());
  if (parts[0] === 'relatorios') return renderShell('relatorios', renderRelatorios());

  navigate('#/home');
}

/* ---------------------------------------------------------------------- */
/* Shell (topbar + sidebar) para páginas autenticadas                      */
/* ---------------------------------------------------------------------- */

function renderShell(active, contentHtml) {
  const items = [
    ['home', 'Home'],
    ['empresas', 'Empresas'],
    ['funcionarios', 'Funcionários'],
    ['financeiro', 'Financeiro'],
    ['relatorios', 'Relatórios']
  ];
  app.innerHTML = `
    <div class="full">
      <div class="topbar">
        <span class="brand">DMZ SST</span>
        <button class="logout" id="btn-logout">Sair</button>
      </div>
      <div class="shell">
        <div class="sidebar">
          <p class="logo">Navegação</p>
          ${items.map(([key, label]) => `<div class="navitem ${key === active ? 'active' : ''}" data-nav="${key}">${label}</div>`).join('')}
        </div>
        <div class="content">${contentHtml}</div>
      </div>
    </div>
  `;
  document.getElementById('btn-logout').onclick = () => { logout(); navigate('#/login'); };
  app.querySelectorAll('[data-nav]').forEach(el => {
    el.onclick = () => navigate('#/' + el.dataset.nav);
  });
}

/* ---------------------------------------------------------------------- */
/* Login / Recuperar senha                                                  */
/* ---------------------------------------------------------------------- */

function renderLogin() {
  app.innerHTML = `
    <div class="auth-wrap">
      <p class="eyebrow">DMZ SST</p>
      <h1 class="title">Acessar a plataforma</h1>
      <div class="auth-card" style="margin-top:28px;">
        <div class="auth-left">
          <div>
            <p style="font-size:22px; font-weight:700; margin:0;">DMZ SST</p>
            <p style="font-size:14px; color:#AFC8F7; margin:6px 0 0 0;">Gestão de Segurança e Saúde do Trabalho</p>
          </div>
          <div style="display:flex; flex-direction:column; gap:14px;">
            <p style="font-size:14px; color:#E4ECFB; margin:0;">· Cadastro de empresas e funcionários</p>
            <p style="font-size:14px; color:#E4ECFB; margin:0;">· Transmissão de eventos ao e-Social</p>
            <p style="font-size:14px; color:#E4ECFB; margin:0;">· Financeiro e relatórios</p>
          </div>
        </div>
        <div class="auth-right">
          <div>
            <h2 style="font-size:22px; margin:0;">Entrar</h2>
            <p class="muted" style="margin:6px 0 0 0;">Use suas credenciais de acesso.</p>
          </div>
          <div class="auth-hint">Demo: <strong>${DEMO_CREDENTIAL.email}</strong> / senha <strong>${DEMO_CREDENTIAL.senha}</strong></div>
          <div class="field"><label>E-mail</label><input id="in-email" type="email" placeholder="voce@dmzassessoria.com.br"></div>
          <div class="field"><label>Senha</label><input id="in-senha" type="password" placeholder="••••••••"></div>
          <p id="login-error" class="muted" style="color:#B9841F; display:none;">E-mail ou senha incorretos.</p>
          <div class="gap8" style="justify-content:space-between;">
            <a id="link-recuperar">Esqueci minha senha</a>
          </div>
          <button class="btn" id="btn-entrar" style="margin-top:4px;">Entrar</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('link-recuperar').onclick = () => navigate('#/recuperar-senha');
  const doLogin = () => {
    const email = document.getElementById('in-email').value;
    const senha = document.getElementById('in-senha').value;
    if (login(email, senha)) { navigate('#/home'); }
    else { document.getElementById('login-error').style.display = 'block'; }
  };
  document.getElementById('btn-entrar').onclick = doLogin;
  app.querySelector('#in-senha').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
}

function renderRecuperarSenha() {
  app.innerHTML = `
    <div class="auth-wrap">
      <p class="eyebrow">DMZ SST</p>
      <h1 class="title">Recuperar senha</h1>
      <div class="auth-card" style="margin-top:28px;">
        <div class="auth-left">
          <div>
            <p style="font-size:22px; font-weight:700; margin:0;">DMZ SST</p>
            <p style="font-size:14px; color:#AFC8F7; margin:6px 0 0 0;">Gestão de Segurança e Saúde do Trabalho</p>
          </div>
          <p style="font-size:14px; color:#CBDAF5; line-height:1.6; max-width:320px;">Enviaremos um link seguro de redefinição para o e-mail cadastrado na sua conta da DMZ.</p>
        </div>
        <div class="auth-right">
          <h2 style="font-size:22px; margin:0;">Esqueceu sua senha?</h2>
          <p class="muted" style="margin:0;">Informe seu e-mail para receber o link de redefinição.</p>
          <div class="field"><label>E-mail cadastrado</label><input id="in-rec-email" type="email" placeholder="voce@dmzassessoria.com.br"></div>
          <p id="rec-msg" class="muted" style="display:none;">Se o e-mail existir em nossa base, você receberá um link de redefinição em instantes. O link expira em 30 minutos.</p>
          <button class="btn" id="btn-enviar">Enviar link de recuperação</button>
          <div style="text-align:center; margin-top:6px;"><a id="link-voltar">← Voltar para o login</a></div>
        </div>
      </div>
    </div>
  `;
  document.getElementById('link-voltar').onclick = () => navigate('#/login');
  document.getElementById('btn-enviar').onclick = () => { document.getElementById('rec-msg').style.display = 'block'; };
}

/* ---------------------------------------------------------------------- */
/* Home                                                                     */
/* ---------------------------------------------------------------------- */

function renderHome() {
  const empresas = dbGet('empresas', []);
  const funcionarios = dbGet('funcionarios', []);
  const contratos = dbGet('contratos', []);
  const transmissoes = dbGet('transmissoes', []);
  const agenda = dbGet('agenda', []);

  const empresasAtivas = empresas.length;
  const examesPendentes = funcionarios.filter(f => f.status === 'Pendente de exames').length;
  const confirmadas = transmissoes.filter(t => t.status === 'Confirmado').length;
  const pctNoPrazo = transmissoes.length ? Math.round((confirmadas / transmissoes.length) * 100) : 100;

  const pctFuncoes = empresas.length ? Math.round((empresas.filter(e => e.funcoes.length > 0).length / empresas.length) * 100) : 0;
  const cpfValidados = funcionarios.filter(f => isValidCPF(f.cpf)).length;
  const pctCpf = funcionarios.length ? Math.round((cpfValidados / funcionarios.length) * 100) : 0;

  const pendenciasHtml = [
    ...funcionarios.filter(f => f.status === 'Pendente de exames').map(f => `Exame admissional pendente — ${escapeHtml(f.nome)} (${f.id})`),
    ...contratos.filter(c => daysBetween(c.vencimento) > 0).map(c => `Contrato ${c.id} vencido há ${daysBetween(c.vencimento)} dia(s)`)
  ];

  return `
    <p class="eyebrow">VISÃO GERAL</p>
    <h1 class="title">Home</h1>

    <div class="kpi-row">
      <div class="kpi"><p class="label">Empresas ativas</p><p class="value">${empresasAtivas}</p></div>
      <div class="kpi"><p class="label">Exames pendentes</p><p class="value" style="color:#B9841F;">${examesPendentes}</p></div>
      <div class="kpi"><p class="label">Transmissões no prazo</p><p class="value" style="color:#2F8F5B;">${pctNoPrazo}%</p></div>
    </div>

    <div class="card">
      <p class="card-title">Funil de cadastro</p>
      <div style="display:flex; flex-direction:column; gap:12px;">
        <div>
          <div class="flex-between" style="font-size:12px; color:#4C5A74; margin-bottom:4px;"><span>Dados cadastrais</span><span>100%</span></div>
          <div style="height:8px; border-radius:4px; background:#DCE5F2;"><div style="width:100%; height:100%; border-radius:4px; background:#2F8F5B;"></div></div>
        </div>
        <div>
          <div class="flex-between" style="font-size:12px; color:#4C5A74; margin-bottom:4px;"><span>Empresas com funções cadastradas</span><span>${pctFuncoes}%</span></div>
          <div style="height:8px; border-radius:4px; background:#DCE5F2;"><div style="width:${pctFuncoes}%; height:100%; border-radius:4px; background:#1657D1;"></div></div>
        </div>
        <div>
          <div class="flex-between" style="font-size:12px; color:#4C5A74; margin-bottom:4px;"><span>Funcionários com CPF válido</span><span>${pctCpf}%</span></div>
          <div style="height:8px; border-radius:4px; background:#DCE5F2;"><div style="width:${pctCpf}%; height:100%; border-radius:4px; background:#B9841F;"></div></div>
        </div>
      </div>
    </div>

    <div class="row">
      <div class="card" style="flex:1; min-width:280px;">
        <p class="card-title">Pendências</p>
        ${pendenciasHtml.length ? pendenciasHtml.map(p => `<p class="muted" style="margin:0;">• ${p}</p>`).join('') : '<p class="muted" style="margin:0;">Nenhuma pendência no momento.</p>'}
      </div>
      <div class="card" style="flex:1; min-width:280px;">
        <div class="card-head"><p class="card-title">Agenda do dia</p><button class="btn secondary" id="btn-add-agenda">+ Item</button></div>
        <div id="agenda-list">
          ${agenda.length ? agenda.map(a => `
            <div class="flex-between" style="padding:6px 0;">
              <p class="muted" style="margin:0;">${a.hora} — ${escapeHtml(a.descricao)}</p>
              <a data-del-agenda="${a.id}" style="font-size:12px;">remover</a>
            </div>`).join('') : '<p class="muted" style="margin:0;">Nada na agenda.</p>'}
        </div>
      </div>
    </div>
  `;
}

function wireHome() {
  document.getElementById('btn-add-agenda')?.addEventListener('click', () => {
    openModal({
      eyebrow: 'Agenda', title: 'Novo item',
      fields: [
        { id: 'hora', label: 'Hora', type: 'text', placeholder: '09:30' },
        { id: 'descricao', label: 'Descrição', type: 'text', placeholder: 'Ex.: Exame periódico — EMP-0001' }
      ],
      onSave: (vals) => {
        const agenda = dbGet('agenda', []);
        agenda.push({ id: nextId('agenda'), data: todayISO(), hora: vals.hora || '--:--', descricao: vals.descricao || '(sem descrição)' });
        dbSet('agenda', agenda);
        toast('Item adicionado à agenda.');
        render();
      }
    });
  });
  document.querySelectorAll('[data-del-agenda]').forEach(el => {
    el.onclick = () => {
      let agenda = dbGet('agenda', []);
      agenda = agenda.filter(a => a.id !== el.dataset.delAgenda);
      dbSet('agenda', agenda);
      render();
    };
  });
}

/* ---------------------------------------------------------------------- */
/* Empresas — lista e detalhe                                               */
/* ---------------------------------------------------------------------- */

function contratoDe(empresaId) { return dbGet('contratos', []).find(c => c.empresaId === empresaId); }
function statusContrato(c) {
  if (!c) return { label: 'Sem contrato', cls: 'neutral' };
  const d = daysBetween(c.vencimento);
  if (d <= 0) return { label: 'Em dia', cls: 'ok' };
  return { label: `Atrasado ${d}d`, cls: 'warn' };
}
function empresaBloqueada(empresaId) {
  const c = contratoDe(empresaId);
  return c && daysBetween(c.vencimento) > 10;
}

function renderEmpresas() {
  const empresas = dbGet('empresas', []);
  return `
    <p class="eyebrow">CADASTRO</p>
    <div class="page-head">
      <h1 class="title">Empresas</h1>
      <button class="btn" id="btn-nova-empresa">+ Nova empresa</button>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>ID</th><th>Razão social</th><th>CNPJ</th><th>Funções</th><th>Status do contrato</th><th></th></tr></thead>
        <tbody>
          ${empresas.map(e => {
            const st = statusContrato(contratoDe(e.id));
            const bloqueada = empresaBloqueada(e.id);
            return `<tr class="clickable" data-empresa="${e.id}">
              <td>${e.id}</td>
              <td>${escapeHtml(e.razaoSocial)}</td>
              <td>${e.cnpj}</td>
              <td>${e.funcoes.length}</td>
              <td><span class="pill ${st.cls}">${st.label}</span> ${bloqueada ? '<span class="pill warn">Bloqueada</span>' : ''}</td>
              <td style="text-align:right;"><a data-del-empresa="${e.id}">excluir</a></td>
            </tr>`;
          }).join('') || '<tr><td colspan="6" class="muted">Nenhuma empresa cadastrada.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

function wireEmpresas() {
  document.getElementById('btn-nova-empresa')?.addEventListener('click', () => {
    openModal({
      eyebrow: 'Nova empresa', title: 'Cadastrar empresa',
      fields: [
        { id: 'razaoSocial', label: 'Razão social', type: 'text' },
        { id: 'cnpj', label: 'CNPJ', type: 'text', mask: maskCNPJ, placeholder: '00.000.000/0000-00' },
        { id: 'telefone', label: 'Telefone', type: 'text' },
        { id: 'endereco', label: 'Endereço', type: 'text' }
      ],
      onSave: (vals) => {
        if (!vals.razaoSocial) { toast('Informe a razão social.'); return false; }
        if (vals.cnpj && !isValidCNPJ(vals.cnpj)) { toast('CNPJ inválido — verifique o dígito verificador.'); return false; }
        const empresas = dbGet('empresas', []);
        const id = nextId('empresa');
        empresas.push({ id, razaoSocial: vals.razaoSocial, cnpj: vals.cnpj || '', telefone: vals.telefone || '', endereco: vals.endereco || '', funcoes: [] });
        dbSet('empresas', empresas);
        const contratos = dbGet('contratos', []);
        contratos.push({ id: nextId('contrato'), empresaId: id, valorMensal: 0, vencimento: addDaysISO(30) });
        dbSet('contratos', contratos);
        toast(`Empresa ${id} criada.`);
        render();
      }
    });
  });
  document.querySelectorAll('[data-empresa]').forEach(el => {
    el.onclick = (ev) => { if (ev.target.closest('[data-del-empresa]')) return; navigate('#/empresas/' + el.dataset.empresa); };
  });
  document.querySelectorAll('[data-del-empresa]').forEach(el => {
    el.onclick = (ev) => {
      ev.stopPropagation();
      const id = el.dataset.delEmpresa;
      const temFuncionarios = dbGet('funcionarios', []).some(f => f.empresaId === id);
      if (temFuncionarios) { toast('Não é possível excluir: empresa tem funcionários vinculados.'); return; }
      let empresas = dbGet('empresas', []).filter(e => e.id !== id);
      dbSet('empresas', empresas);
      let contratos = dbGet('contratos', []).filter(c => c.empresaId !== id);
      dbSet('contratos', contratos);
      toast('Empresa excluída.');
      render();
    };
  });
}

function renderEmpresaDetalhe(id) {
  const empresas = dbGet('empresas', []);
  const empresa = empresas.find(e => e.id === id);
  if (!empresa) return `<p class="muted">Empresa não encontrada. <a id="voltar-empresas">Voltar</a></p>`;
  const contrato = contratoDe(id);
  const st = statusContrato(contrato);

  return `
    <p class="eyebrow">CADASTRO</p>
    <div class="page-head">
      <h1 class="title">${escapeHtml(empresa.razaoSocial)}</h1>
      <a id="voltar-empresas">← Voltar para Empresas</a>
    </div>
    <div class="row">
      <div class="card" style="flex:2; min-width:420px;">
        <p class="card-title">Dados cadastrais</p>
        <div class="row">
          <div class="field"><label>Razão social</label><input id="f-razao" value="${escapeHtml(empresa.razaoSocial)}"></div>
          <div class="field"><label>ID da empresa</label><input value="${empresa.id}" disabled></div>
        </div>
        <div class="row">
          <div class="field"><label>CNPJ</label><input id="f-cnpj" value="${empresa.cnpj}"></div>
          <div class="field"><label>Telefone</label><input id="f-telefone" value="${escapeHtml(empresa.telefone)}"></div>
        </div>
        <div class="field"><label>Endereço</label><input id="f-endereco" value="${escapeHtml(empresa.endereco)}"></div>
        <div>
          <button class="btn secondary" id="btn-salvar-empresa">Salvar alterações</button>
        </div>
        <hr style="border:none; border-top:1px solid #DCE5F2;">
        <div>
          <label style="font-size:12px; font-weight:600; display:block; margin-bottom:8px;">Funções cadastradas</label>
          <div class="gap8">
            ${empresa.funcoes.map(f => `<span class="chip">${f.id} · ${escapeHtml(f.nome)}</span>`).join('')}
            <button class="chip add" id="btn-nova-funcao">+ Nova função</button>
          </div>
        </div>
      </div>
      <div style="width:280px; display:flex; flex-direction:column; gap:16px; flex-shrink:0;">
        <div class="card">
          <p class="muted" style="margin:0;">Status do contrato</p>
          <p style="font-weight:700; margin:0;">${contrato ? contrato.id : '—'}</p>
          <span class="pill ${st.cls}">${st.label}</span>
        </div>
        <div class="card">
          <p class="card-title">Clínicas parceiras</p>
          <p class="muted" style="margin:0;">CLI-01 · Clínica Vida Saudável</p>
          <p class="muted" style="margin:0;">CLI-02 · Centro Ocupacional RS</p>
        </div>
      </div>
    </div>
  `;
}

function wireEmpresaDetalhe(id) {
  document.getElementById('voltar-empresas')?.addEventListener('click', () => navigate('#/empresas'));
  document.getElementById('btn-salvar-empresa')?.addEventListener('click', () => {
    const empresas = dbGet('empresas', []);
    const empresa = empresas.find(e => e.id === id);
    if (!empresa) return;
    const cnpj = document.getElementById('f-cnpj').value;
    if (cnpj && !isValidCNPJ(cnpj)) { toast('CNPJ inválido — verifique o dígito verificador.'); return; }
    empresa.razaoSocial = document.getElementById('f-razao').value;
    empresa.cnpj = cnpj;
    empresa.telefone = document.getElementById('f-telefone').value;
    empresa.endereco = document.getElementById('f-endereco').value;
    dbSet('empresas', empresas);
    toast('Dados salvos.');
    render();
  });
  document.getElementById('btn-nova-funcao')?.addEventListener('click', () => {
    openModal({
      eyebrow: 'Nova função', title: 'Cadastrar função',
      fields: [{ id: 'nome', label: 'Nome da função', type: 'text', placeholder: 'Ex.: Técnico de manutenção' }],
      onSave: (vals) => {
        if (!vals.nome) { toast('Informe o nome da função.'); return false; }
        const empresas = dbGet('empresas', []);
        const empresa = empresas.find(e => e.id === id);
        const funcaoId = nextId('funcao');
        empresa.funcoes.push({ id: funcaoId, nome: vals.nome });
        dbSet('empresas', empresas);
        toast(`Função ${funcaoId} criada.`);
        render();
      }
    });
  });
}

/* ---------------------------------------------------------------------- */
/* Funcionários                                                             */
/* ---------------------------------------------------------------------- */

function renderFuncionarios() {
  const funcionarios = dbGet('funcionarios', []);
  const empresas = dbGet('empresas', []);
  const empresaNome = (id) => empresas.find(e => e.id === id)?.razaoSocial || id;
  const funcaoNome = (empresaId, funcaoId) => empresas.find(e => e.id === empresaId)?.funcoes.find(f => f.id === funcaoId)?.nome || funcaoId;

  return `
    <p class="eyebrow">CADASTRO</p>
    <div class="page-head">
      <h1 class="title">Funcionários</h1>
      <button class="btn" id="btn-novo-funcionario" ${empresas.length === 0 ? 'disabled title="Cadastre uma empresa primeiro"' : ''}>+ Novo funcionário</button>
    </div>
    <div class="card">
      <table>
        <thead><tr><th>ID</th><th>Nome</th><th>CPF</th><th>Função</th><th>Empresa</th><th>Departamento</th><th>Admissão</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${funcionarios.map(f => `
            <tr class="clickable" data-func="${f.id}">
              <td>${f.id}</td>
              <td>${escapeHtml(f.nome)}</td>
              <td>${f.cpf} ${isValidCPF(f.cpf) ? '<span class="pill ok">válido</span>' : '<span class="pill warn">inválido</span>'}</td>
              <td>${escapeHtml(funcaoNome(f.empresaId, f.funcaoId))}</td>
              <td>${escapeHtml(empresaNome(f.empresaId))}</td>
              <td>${escapeHtml(f.departamento)}</td>
              <td>${fmtDateBR(f.admissao)}</td>
              <td><span class="pill ${f.status === 'Ativo' ? 'ok' : 'warn'}">${f.status}</span></td>
              <td style="text-align:right;"><a data-del-func="${f.id}">excluir</a></td>
            </tr>`).join('') || '<tr><td colspan="9" class="muted">Nenhum funcionário cadastrado.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;
}

function funcionarioModalFields(empresas, current) {
  return [
    { id: 'empresaId', label: 'Empresa', type: 'select', options: empresas.map(e => ({ value: e.id, label: `${e.id} · ${e.razaoSocial}` })), value: current?.empresaId },
    { id: 'nome', label: 'Nome completo', type: 'text', value: current?.nome },
    { id: 'cpf', label: 'CPF', type: 'text', mask: maskCPF, placeholder: '000.000.000-00', value: current?.cpf },
    { id: 'funcaoId', label: 'Função', type: 'select', options: [], value: current?.funcaoId, dependsOn: 'empresaId' },
    { id: 'departamento', label: 'Departamento', type: 'text', value: current?.departamento },
    { id: 'admissao', label: 'Admissão', type: 'date', value: current?.admissao || todayISO() },
    { id: 'status', label: 'Status', type: 'select', options: [{ value: 'Ativo', label: 'Ativo' }, { value: 'Pendente de exames', label: 'Pendente de exames' }], value: current?.status || 'Pendente de exames' }
  ];
}

function wireFuncionarios() {
  const empresas = dbGet('empresas', []);
  document.getElementById('btn-novo-funcionario')?.addEventListener('click', () => {
    openModal({
      eyebrow: 'Novo funcionário', title: 'Cadastrar funcionário',
      fields: funcionarioModalFields(empresas, null),
      extraActions: (vals, formEl) => {
        formEl.querySelector('[data-validar-cpf]')?.addEventListener('click', () => {
          const cpf = formEl.querySelector('#modal-cpf').value;
          toast(isValidCPF(cpf) ? 'CPF válido (dígito verificador correto).' : 'CPF inválido — verifique os números digitados.');
        });
      },
      onSave: (vals) => {
        if (!vals.empresaId || !vals.nome) { toast('Preencha empresa e nome.'); return false; }
        if (vals.cpf && !isValidCPF(vals.cpf)) { toast('CPF inválido — verifique o dígito verificador.'); return false; }
        const funcionarios = dbGet('funcionarios', []);
        const id = nextId('func');
        funcionarios.push({ id, nome: vals.nome, cpf: vals.cpf || '', empresaId: vals.empresaId, funcaoId: vals.funcaoId || '', departamento: vals.departamento || '', admissao: vals.admissao || todayISO(), status: vals.status || 'Pendente de exames' });
        dbSet('funcionarios', funcionarios);
        toast(`Funcionário ${id} cadastrado.`);
        render();
      }
    });
  });

  document.querySelectorAll('[data-func]').forEach(el => {
    el.onclick = (ev) => {
      if (ev.target.closest('[data-del-func]')) return;
      const id = el.dataset.func;
      const funcionarios = dbGet('funcionarios', []);
      const current = funcionarios.find(f => f.id === id);
      openModal({
        eyebrow: 'Editar funcionário', title: current.nome,
        fields: funcionarioModalFields(empresas, current),
        extraActions: (vals, formEl) => {
          formEl.querySelector('[data-validar-cpf]')?.addEventListener('click', () => {
            const cpf = formEl.querySelector('#modal-cpf').value;
            toast(isValidCPF(cpf) ? 'CPF válido (dígito verificador correto).' : 'CPF inválido — verifique os números digitados.');
          });
        },
        onSave: (vals) => {
          if (vals.cpf && !isValidCPF(vals.cpf)) { toast('CPF inválido — verifique o dígito verificador.'); return false; }
          Object.assign(current, vals);
          dbSet('funcionarios', funcionarios);
          toast('Funcionário atualizado.');
          render();
        }
      });
    };
  });
  document.querySelectorAll('[data-del-func]').forEach(el => {
    el.onclick = (ev) => {
      ev.stopPropagation();
      let funcionarios = dbGet('funcionarios', []).filter(f => f.id !== el.dataset.delFunc);
      dbSet('funcionarios', funcionarios);
      toast('Funcionário excluído.');
      render();
    };
  });
}

/* ---------------------------------------------------------------------- */
/* Financeiro                                                               */
/* ---------------------------------------------------------------------- */

function renderFinanceiro() {
  const contratos = dbGet('contratos', []);
  const empresas = dbGet('empresas', []);
  const empresaNome = (id) => empresas.find(e => e.id === id)?.razaoSocial || id;

  const faturamento = contratos.reduce((s, c) => s + Number(c.valorMensal || 0), 0);
  const inadimplentes = contratos.filter(c => daysBetween(c.vencimento) > 0).length;
  const proximos7d = contratos.filter(c => { const d = daysBetween(c.vencimento); return d <= 0 && d >= -7; }).length;
  const bloqueadas = empresas.filter(e => empresaBloqueada(e.id));

  return `
    <p class="eyebrow">FINANCEIRO</p>
    <h1 class="title">Financeiro</h1>

    <div class="kpi-row">
      <div class="kpi"><p class="label">Faturamento mensal (soma dos contratos)</p><p class="value">R$ ${faturamento.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p></div>
      <div class="kpi"><p class="label">Contratos inadimplentes</p><p class="value" style="color:#B9841F;">${inadimplentes}</p></div>
      <div class="kpi"><p class="label">Próximos vencimentos (7 dias)</p><p class="value" style="color:#2F8F5B;">${proximos7d}</p></div>
    </div>

    <div class="card">
      <div class="card-head">
        <p class="card-title">Contratos</p>
        <button class="btn" id="btn-novo-contrato" ${empresas.length === 0 ? 'disabled' : ''}>+ Novo contrato</button>
      </div>
      <table>
        <thead><tr><th>Contrato</th><th>Empresa</th><th>Valor mensal</th><th>Vencimento</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${contratos.map(c => {
            const st = statusContrato(c);
            return `<tr>
              <td>${c.id}</td><td>${escapeHtml(empresaNome(c.empresaId))}</td>
              <td>R$ ${Number(c.valorMensal).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
              <td>${fmtDateBR(c.vencimento)}</td>
              <td><span class="pill ${st.cls}">${st.label}</span></td>
              <td style="text-align:right;"><a data-editar-contrato="${c.id}">editar</a> · <a data-del-contrato="${c.id}">excluir</a></td>
            </tr>`;
          }).join('') || '<tr><td colspan="6" class="muted">Nenhum contrato cadastrado.</td></tr>'}
        </tbody>
      </table>
    </div>

    ${bloqueadas.length ? `
    <div class="banner warn">
      <div class="dot"></div>
      <div>Bloqueio por inadimplência: contratos com mais de 10 dias de atraso bloqueiam novos agendamentos de exame. Empresas bloqueadas agora: ${bloqueadas.map(e => escapeHtml(e.razaoSocial)).join(', ')}.</div>
    </div>` : `
    <div class="banner ok">
      <div class="dot"></div>
      <div>Nenhuma empresa bloqueada por inadimplência no momento.</div>
    </div>`}
  `;
}

function contratoModalFields(empresas, current) {
  return [
    { id: 'empresaId', label: 'Empresa', type: 'select', options: empresas.map(e => ({ value: e.id, label: `${e.id} · ${e.razaoSocial}` })), value: current?.empresaId },
    { id: 'valorMensal', label: 'Valor mensal (R$)', type: 'number', value: current?.valorMensal },
    { id: 'vencimento', label: 'Próximo vencimento', type: 'date', value: current?.vencimento || addDaysISO(30) }
  ];
}

function wireFinanceiro() {
  const empresas = dbGet('empresas', []);
  document.getElementById('btn-novo-contrato')?.addEventListener('click', () => {
    openModal({
      eyebrow: 'Novo contrato', title: 'Cadastrar contrato',
      fields: contratoModalFields(empresas, null),
      onSave: (vals) => {
        if (!vals.empresaId) { toast('Selecione a empresa.'); return false; }
        const contratos = dbGet('contratos', []);
        contratos.push({ id: nextId('contrato'), empresaId: vals.empresaId, valorMensal: Number(vals.valorMensal) || 0, vencimento: vals.vencimento || addDaysISO(30) });
        dbSet('contratos', contratos);
        toast('Contrato criado.');
        render();
      }
    });
  });
  document.querySelectorAll('[data-editar-contrato]').forEach(el => {
    el.onclick = () => {
      const contratos = dbGet('contratos', []);
      const c = contratos.find(x => x.id === el.dataset.editarContrato);
      openModal({
        eyebrow: 'Editar contrato', title: c.id,
        fields: contratoModalFields(empresas, c),
        onSave: (vals) => {
          Object.assign(c, { empresaId: vals.empresaId, valorMensal: Number(vals.valorMensal) || 0, vencimento: vals.vencimento });
          dbSet('contratos', contratos);
          toast('Contrato atualizado.');
          render();
        }
      });
    };
  });
  document.querySelectorAll('[data-del-contrato]').forEach(el => {
    el.onclick = () => {
      let contratos = dbGet('contratos', []).filter(c => c.id !== el.dataset.delContrato);
      dbSet('contratos', contratos);
      toast('Contrato excluído.');
      render();
    };
  });
}

/* ---------------------------------------------------------------------- */
/* Relatórios / e-Social                                                    */
/* ---------------------------------------------------------------------- */

let relatorioFiltro = 'Todos';

function statusCls(status) {
  if (status === 'Confirmado') return 'ok';
  if (status === 'Erro') return 'warn';
  return 'neutral';
}

function renderRelatorios() {
  const transmissoes = dbGet('transmissoes', []);
  const empresas = dbGet('empresas', []);
  const empresaNome = (id) => empresas.find(e => e.id === id)?.razaoSocial || id;
  const eventos = ['Todos', 'S-2210', 'S-2220', 'S-2240'];
  const filtradas = relatorioFiltro === 'Todos' ? transmissoes : transmissoes.filter(t => t.evento === relatorioFiltro);

  return `
    <p class="eyebrow">RELATÓRIOS</p>
    <div class="page-head">
      <h1 class="title">Relatórios — e-Social</h1>
      <button class="btn" id="btn-nova-transmissao" ${empresas.length === 0 ? 'disabled' : ''}>+ Nova transmissão</button>
    </div>

    <div class="gap8">
      ${eventos.map(ev => `<span class="filter-pill ${ev === relatorioFiltro ? 'active' : ''}" data-filtro="${ev}">${ev}</span>`).join('')}
    </div>

    <div class="card">
      <p class="card-title">Histórico de transmissões</p>
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${filtradas.length ? filtradas.map(t => `
          <div class="flex-between" style="padding:14px 16px; border:1px solid #DCE5F2; border-radius:10px;">
            <div>
              <p style="font-size:13px; font-weight:600; margin:0;">${t.evento} · ${escapeHtml(t.nota || '')} · ${escapeHtml(empresaNome(t.empresaId))}</p>
              <p style="font-size:12px; color:#4C5A74; margin:4px 0 0 0;">${t.data.replace('T', ' ')}</p>
            </div>
            <div class="gap8">
              <span class="pill ${statusCls(t.status)}">${t.status}</span>
              ${t.status === 'Erro' ? `<button class="btn secondary" data-reenviar="${t.id}">Reenviar</button>` : ''}
            </div>
          </div>
        `).join('') : '<p class="muted" style="margin:0;">Nenhuma transmissão para este filtro.</p>'}
      </div>
    </div>

    <div class="banner ok">
      <div class="dot"></div>
      <div>Toda transmissão respeita a procuração eletrônica já concedida pela empresa, dentro dos prazos legais de cada evento.</div>
    </div>
  `;
}

function wireRelatorios() {
  document.querySelectorAll('[data-filtro]').forEach(el => {
    el.onclick = () => { relatorioFiltro = el.dataset.filtro; render(); };
  });
  document.getElementById('btn-nova-transmissao')?.addEventListener('click', () => {
    const empresas = dbGet('empresas', []);
    openModal({
      eyebrow: 'Nova transmissão', title: 'Registrar transmissão',
      fields: [
        { id: 'empresaId', label: 'Empresa', type: 'select', options: empresas.map(e => ({ value: e.id, label: `${e.id} · ${e.razaoSocial}` })) },
        { id: 'evento', label: 'Evento', type: 'select', options: [{ value: 'S-2210', label: 'S-2210 · CAT' }, { value: 'S-2220', label: 'S-2220 · Monitoramento da saúde' }, { value: 'S-2240', label: 'S-2240 · Condições ambientais' }] },
        { id: 'nota', label: 'Observação', type: 'text', placeholder: 'Ex.: Lote 13' }
      ],
      onSave: (vals) => {
        if (!vals.empresaId) { toast('Selecione a empresa.'); return false; }
        const transmissoes = dbGet('transmissoes', []);
        transmissoes.push({ id: nextId('transmissao'), evento: vals.evento, empresaId: vals.empresaId, data: new Date().toISOString().slice(0, 16), status: 'Aguardando retorno', nota: vals.nota || '' });
        dbSet('transmissoes', transmissoes);
        toast('Transmissão enviada — aguardando retorno do e-Social.');
        render();
      }
    });
  });
  document.querySelectorAll('[data-reenviar]').forEach(el => {
    el.onclick = () => {
      const transmissoes = dbGet('transmissoes', []);
      const t = transmissoes.find(x => x.id === el.dataset.reenviar);
      t.status = 'Aguardando retorno';
      dbSet('transmissoes', transmissoes);
      toast('Reenviado — aguardando novo retorno do e-Social.');
      render();
      setTimeout(() => {
        const list = dbGet('transmissoes', []);
        const t2 = list.find(x => x.id === t.id);
        if (t2 && t2.status === 'Aguardando retorno') { t2.status = 'Confirmado'; dbSet('transmissoes', list); if (location.hash === '#/relatorios') render(); }
      }, 1800);
    };
  });
}

/* ---------------------------------------------------------------------- */
/* Modal genérico                                                           */
/* ---------------------------------------------------------------------- */

function openModal({ eyebrow, title, fields, onSave, extraActions }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal">
      <p class="modal-eyebrow">${escapeHtml(eyebrow)}</p>
      <p class="modal-title">${escapeHtml(title)}</p>
      <form id="modal-form">
        ${fields.map(f => renderModalField(f)).join('')}
      </form>
      <div class="modal-actions">
        <button class="btn secondary" id="modal-cancel" type="button">Cancelar</button>
        <button class="btn" id="modal-save" type="button">Salvar</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);
  const formEl = backdrop.querySelector('#modal-form');

  function syncDependentSelects() {
    fields.forEach(f => {
      if (f.type === 'select' && f.dependsOn) {
        const depVal = formEl.querySelector(`[name="${f.dependsOn}"]`)?.value;
        const empresas = dbGet('empresas', []);
        const empresa = empresas.find(e => e.id === depVal);
        const opts = empresa ? empresa.funcoes.map(fn => ({ value: fn.id, label: `${fn.id} · ${fn.nome}` })) : [];
        const sel = formEl.querySelector(`[name="${f.id}"]`);
        if (sel) {
          sel.innerHTML = opts.map(o => `<option value="${o.value}" ${o.value === f.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('') || '<option value="">(sem funções)</option>';
        }
      }
    });
  }
  fields.forEach(f => {
    if (f.dependsOn) formEl.querySelector(`[name="${f.dependsOn}"]`)?.addEventListener('change', syncDependentSelects);
  });
  syncDependentSelects();

  if (extraActions) extraActions({}, formEl);

  backdrop.querySelector('#modal-cancel').onclick = () => backdrop.remove();
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

  backdrop.querySelector('#modal-save').onclick = () => {
    const vals = {};
    fields.forEach(f => { vals[f.id] = formEl.querySelector(`[name="${f.id}"]`)?.value ?? ''; });
    const result = onSave(vals);
    if (result !== false) backdrop.remove();
  };
}

function renderModalField(f) {
  const idAttr = f.id === 'cpf' ? 'id="modal-cpf"' : '';
  if (f.type === 'select') {
    const opts = f.options || [];
    return `<div class="field"><label>${escapeHtml(f.label)}</label>
      <select name="${f.id}" ${idAttr}>${opts.map(o => `<option value="${o.value}" ${o.value === f.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>
    </div>`;
  }
  const extraBtn = f.id === 'cpf' ? `<button type="button" class="btn secondary" data-validar-cpf style="margin-top:6px;">Validar CPF (dígito verificador)</button>` : '';
  return `<div class="field"><label>${escapeHtml(f.label)}</label>
    <input ${idAttr} name="${f.id}" type="${f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}" value="${escapeHtml(f.value || '')}" placeholder="${escapeHtml(f.placeholder || '')}" ${f.mask ? `oninput="this.value = (${f.mask.toString()})(this.value)"` : ''}>
    ${extraBtn}
  </div>`;
}

/* ---------------------------------------------------------------------- */
/* Pós-renderização: liga eventos específicos de cada página               */
/* ---------------------------------------------------------------------- */

const originalRenderShell = renderShell;
renderShell = function (active, contentHtml) {
  originalRenderShell(active, contentHtml);
  if (active === 'home') wireHome();
  if (active === 'empresas') {
    const parts = location.hash.replace('#', '').split('/').filter(Boolean);
    if (parts[1]) wireEmpresaDetalhe(parts[1]); else wireEmpresas();
  }
  if (active === 'funcionarios') wireFuncionarios();
  if (active === 'financeiro') wireFinanceiro();
  if (active === 'relatorios') wireRelatorios();
};
