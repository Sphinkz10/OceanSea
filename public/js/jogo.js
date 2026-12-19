// Aplicação do telemóvel do Sol das Caraíbas.
import { PORTOS, MERCADORIAS, CONTRATOS, CARTAS, DESCOBERTAS, MISSOES, MANOBRAS, COMPANHIAS, CUSTOS, LIMITES, ACOES, ROTAS } from '/shared/dados.js';
import { criarSolo, temSoloGuardado, apagarSolo } from '/js/solo.js';
import { A, $, el, esc, ligar, criarMapa, companhia, retratoDe, NOMES_FASE, sincronizar, segundosAte, fmtTempo, toast, descobertasDoPorto } from '/js/comum.js';

const raiz = $('#raiz');
const params = new URLSearchParams(location.search);
const VIZ = (() => { const v = {}; for (const p in PORTOS) v[p] = []; for (const [a, b] of ROTAS) { v[a].push(b); v[b].push(a); } return v; })();
const somaCarga = (c) => Object.values(c || {}).reduce((a, b) => a + b, 0);
const nomeP = (p) => PORTOS[p]?.nome ?? p;
const nomeM = (m) => MERCADORIAS[m]?.nome ?? m;
const moedas = (n) => `<span class="moeda">${n}</span>`;

const st = {
  cred: JSON.parse(localStorage.getItem('sol_cred') || 'null'),
  vista: null, sala: null, aba: 'jogar', rascunho: null, chaveRascunho: null, acordo: null, ultimaFase: null, vistos: {},
};
if (params.get('sala') && st.cred && st.cred.codigo !== params.get('sala').toUpperCase()) st.cred = null;
st.modo = null; // só entra numa sala quando o jogador escolhe (ou ao recarregar uma sala/partida em curso)

function guardarCred(c) { st.cred = { ...(st.cred || {}), ...c }; localStorage.setItem('sol_cred', JSON.stringify(st.cred)); }

function aoMensagem(m) {
  if (m.t === 'credenciais') {
    guardarCred({ codigo: m.codigo, token: m.token ?? st.cred?.token, jogadorId: m.jogadorId ?? st.cred?.jogadorId, adminToken: m.adminToken ?? st.cred?.adminToken });
    history.replaceState(null, '', '/?sala=' + m.codigo);
  }
  if (m.t === 'estado') {
    sincronizar(m.sala.agora); st.sala = m.sala; const anterior = st.vista; st.vista = m.vista;
    if (m.vista && m.vista.eu) prepararRascunho(m.rascunho);
    if (m.vista && (!anterior || anterior.fase !== m.vista.fase || anterior.ronda !== m.vista.ronda)) { st.aba = 'jogar'; vibrar(); }
    desenhar();
  }
  if (m.t === 'erro') {
    toast(m.msg, true);
    if (/encontrei/.test(m.msg)) { localStorage.removeItem('sol_cred'); st.cred = null; st.sala = null; st.modo = null; history.replaceState(null, '', '/'); desenhar(); }
  }
  if (m.t === 'aviso') toast(m.msg);
}

// transporte: servidor (multijogador) ou partida local a solo
let rede = null, solo = null;
function ligarServidor() {
  if (rede) return rede;
  rede = ligar((m) => { if (st.modo === 'rede') aoMensagem(m); }, () => {
    if (st.modo !== 'rede') return;
    if (st.cred?.codigo && st.cred?.token) rede.enviar({ t: 'entrar', codigo: st.cred.codigo, token: st.cred.token, adminToken: st.cred.adminToken });
    else if (st.cred?.codigo && st.cred?.adminToken) rede.enviar({ t: 'ecra', codigo: st.cred.codigo, adminToken: st.cred.adminToken });
  });
  return rede;
}
function enviar(m) { if (st.modo === 'solo') solo?.enviar(m); else ligarServidor().enviar(m); }
function entrarRede() { solo?.parar(); solo = null; st.modo = 'rede'; ligarServidor(); }
function iniciarSolo(config) {
  solo?.parar(); st.modo = 'solo'; st.vista = null; st.sala = null; st.chaveRascunho = null;
  history.replaceState(null, '', '/?solo=1');
  solo = criarSolo(aoMensagem, config);
}

function vibrar() { try { navigator.vibrate?.(60); } catch { /* sem vibração */ } }

// ---------- rascunho de ordens ----------
function prepararRascunho(doServidor) {
  const v = st.vista; const chave = v.ronda + ':' + v.eu.id;
  if (st.chaveRascunho !== chave) {
    st.chaveRascunho = chave;
    const base = doServidor || v.eu.ordens || {};
    st.rascunho = { movimentos: { ...(base.movimentos || {}) }, acoes: [base.acoes?.[0] || null, base.acoes?.[1] || null], armazem: base.armazem || [] };
  }
  for (const n of v.meusNavios) if (!st.rascunho.movimentos[n.id]) st.rascunho.movimentos[n.id] = n.porto;
}
function enviarRascunho() { enviar({ t: 'rascunho', ordens: ordensLimpo() }); }
function ordensLimpo() { return { movimentos: st.rascunho.movimentos, acoes: st.rascunho.acoes.filter(Boolean), armazem: st.rascunho.armazem }; }
const destinoDe = (n) => (st.vista.fase === 'planeamento' ? st.rascunho?.movimentos?.[n.id] : null) || n.porto;

// ---------- desenho ----------
function desenhar() {
  if (!st.modo) return desenharMenu();
  if (st.modo === 'solo') return st.vista ? desenharJogo() : (raiz.innerHTML = '<main><div class="papel cartao"><p>A preparar a partida…</p></div></main>');
  if (!st.sala || (!st.cred?.jogadorId && !st.vista)) return desenharEntrada();
  if (!st.vista) return desenharLobby();
  if (!st.vista.eu) return desenharEntrada();
  desenharJogo();
}

function desenharEntrada(criar = false) {
  const cod = params.get('sala') || st.cred?.codigo || '';
  raiz.innerHTML = `<div class="entrada">
    <div class="logo">Sol das Caraíbas</div>
    <div class="sub">Comércio, pirataria e intriga para 2 a 12 capitães</div>
    <div class="papel cartao">
      <label for="codigoEntrada">Código da sala</label>
      <input id="codigoEntrada" maxlength="4" autocomplete="off" value="${esc(cod)}" placeholder="ABCD">
      <label for="nomeEntrada">O teu nome de capitão</label>
      <input id="nomeEntrada" maxlength="18" autocomplete="nickname" value="${esc(localStorage.getItem('sol_nome') || '')}" placeholder="Ex.: Inês">
      <div style="margin-top:12px"><button class="botao largo" id="entrar">Entrar na sala</button></div>
    </div>
    <div class="ou">ou</div>
    <div class="grelha2">
      <button class="botao secundario" id="criar">Criar sala aqui</button>
      <a class="botao secundario" href="/tv" style="text-decoration:none">Abrir ecrã da TV</a>
    </div>
    <button class="botao secundario pequeno" id="voltarMenu">‹ Menu</button>
    <p class="nota" style="text-align:center">Para jogar à mesa, abre o <b>ecrã da TV</b> num tablet, portátil ou televisão e entra com o código que aparece lá.</p>
  </div>`;
  const nome = () => { const n = $('#nomeEntrada').value.trim(); if (!n) { toast('Escreve o teu nome.', true); return null; } localStorage.setItem('sol_nome', n); return n; };
  $('#entrar').onclick = () => { const n = nome(); const c = $('#codigoEntrada').value.trim().toUpperCase(); if (!n) return; if (c.length !== 4) return toast('O código tem 4 letras.', true); localStorage.removeItem('sol_cred'); st.cred = null; enviar({ t: 'entrar', codigo: c, nome: n }); };
  $('#criar').onclick = () => { const n = nome(); if (!n) return; localStorage.removeItem('sol_cred'); st.cred = null; enviar({ t: 'criar', nome: n }); };
  $('#voltarMenu').onclick = () => { st.modo = null; history.replaceState(null, '', '/'); desenhar(); };
  if (criar) $('#criar').scrollIntoView();
}

function desenharLobby() {
  const s = st.sala; const eu = s.lobby.find((j) => j.id === st.cred?.jogadorId);
  const usadas = new Set(s.lobby.filter((j) => j.id !== eu?.id).map((j) => j.companhia));
  raiz.innerHTML = `<main style="padding-bottom:20px">
    <div class="papel cartao">
      <h2>Sala ${esc(s.codigo)}</h2>
      <p class="nota">Partilha o código com os outros capitães. Ecrã partilhado: <b>${esc(location.host)}/tv?sala=${esc(s.codigo)}</b></p>
      <h3>Capitães (${s.lobby.length}/12)</h3>
      <div class="lista-reg">${s.lobby.map((j) => `<div class="linha-flex" style="border-left-color:${companhia(j.companhia).cor}"><img class="retrato" style="width:34px;height:34px" src="${retratoDe(j.companhia)}" alt=""> <b>${esc(j.nome)}</b> ${j.bot ? '🤖' : ''} <span class="nota">${esc(companhia(j.companhia).nome)}</span> ${s.admin && j.id !== eu?.id ? `<button class="botao pequeno perigo" data-remover="${j.id}" style="margin-left:auto">×</button>` : ''}</div>`).join('')}</div>
    </div>
    ${eu ? `<div class="papel cartao"><h3>Escolhe a tua companhia</h3><div class="empresa">${COMPANHIAS.map((c) => `<button style="--c:${c.cor}" data-comp="${c.id}" class="${eu.companhia === c.id ? 'sel' : ''}" ${usadas.has(c.id) ? 'disabled' : ''}><img src="${A.navio(c.id, 'se')}" alt="">${esc(c.nome)}</button>`).join('')}</div></div>` : ''}
    ${s.admin ? `<div class="papel cartao"><h3>Anfitrião</h3>
      <div class="linha-flex"><button class="botao secundario pequeno" id="maisBot">+ Bot</button></div>
      <label for="perfil">Tempos</label><select id="perfil"><option value="normal">Normais (negociação 3 min, planeamento 90 s)</option><option value="rapido">Rápidos (1 min / 45 s)</option><option value="livre">Sem relógio</option></select>
      <div style="margin-top:10px"><button class="botao largo" id="iniciar" ${s.lobby.length < 2 ? 'disabled' : ''}>Içar velas!</button></div>
      <p class="nota">${s.lobby.length < 2 ? 'São precisos pelo menos 2 capitães (podes juntar bots).' : s.lobby.length <= 2 ? 'Modo Duelo: 6 rondas.' : s.lobby.length <= 6 ? 'Modo Companhias Rivais: 8 rondas.' : 'Modo Grande Conselho: 7 rondas.'}</p></div>`
      : '<p class="nota" style="text-align:center">À espera que o anfitrião comece a partida…</p>'}
    <button class="botao secundario pequeno" id="sair">Sair da sala</button>
  </main>`;
  raiz.querySelectorAll('[data-comp]').forEach((b) => (b.onclick = () => enviar({ t: 'companhia', companhia: b.dataset.comp })));
  raiz.querySelectorAll('[data-remover]').forEach((b) => (b.onclick = () => enviar({ t: 'remover', id: b.dataset.remover })));
  $('#maisBot') && ($('#maisBot').onclick = () => enviar({ t: 'adicionarBot' }));
  $('#iniciar') && ($('#iniciar').onclick = () => enviar({ t: 'iniciar', perfil: $('#perfil').value }));
  $('#sair').onclick = sair;
}

function sair() {
  if (st.modo === 'solo') { solo?.parar(); solo = null; } else localStorage.removeItem('sol_cred');
  history.replaceState(null, '', '/'); location.reload();
}

function desenharMenu() {
  const guardado = temSoloGuardado();
  const salaAnterior = st.cred?.codigo && st.cred?.token ? st.cred.codigo : null;
  raiz.innerHTML = `<div class="entrada">
    <div class="logo">Sol das Caraíbas</div>
    <div class="sub">Comércio, pirataria e intriga para 1 a 12 capitães</div>
    <div class="papel cartao">
      <h2>Jogar sozinho</h2>
      <p class="nota">Uma partida contra bots, toda no telemóvel. Funciona sem internet depois da primeira visita.</p>
      ${guardado ? `<button class="botao largo" id="continuarSolo">Continuar partida (ronda ${guardado.estado.ronda}/${guardado.estado.rondasTotal})</button>` : ''}
      <button class="botao ${guardado ? 'secundario' : ''} largo" id="novoSolo" style="margin-top:8px">Nova partida contra bots</button>
    </div>
    <div class="papel cartao">
      <h2>Jogar com amigos</h2>
      ${salaAnterior ? `<button class="botao largo" id="voltarSala">Voltar à sala ${esc(salaAnterior)}</button>` : ''}
      <div class="grelha2" style="margin-top:8px"><button class="botao secundario" id="irEntrar">Entrar numa sala</button><button class="botao secundario" id="irCriar">Criar sala</button></div>
      <p class="nota">Para jogar à mesa, abre o <a href="/tv">ecrã da TV</a> num tablet, portátil ou televisão e entra com o código que aparece lá.</p>
    </div>
  </div>`;
  $('#continuarSolo') && ($('#continuarSolo').onclick = () => iniciarSolo(null));
  $('#novoSolo').onclick = () => folhaSolo(!!guardado);
  $('#voltarSala') && ($('#voltarSala').onclick = () => { history.replaceState(null, '', '/?sala=' + salaAnterior); entrarRede(); desenhar(); });
  $('#irEntrar').onclick = () => { localStorage.removeItem('sol_cred'); st.cred = null; entrarRede(); st.sala = null; desenharEntrada(); };
  $('#irCriar').onclick = () => { localStorage.removeItem('sol_cred'); st.cred = null; entrarRede(); st.sala = null; desenharEntrada(true); };
}

function folhaSolo(substituir) {
  let bots = 3, comp = localStorage.getItem('sol_comp') || 'escuna';
  const html = () => `<h3>Nova partida a solo</h3>
    <label for="soloNome">O teu nome de capitão</label><input id="soloNome" maxlength="18" value="${esc(localStorage.getItem('sol_nome') || '')}" placeholder="Ex.: Inês">
    <label>Bots adversários</label><div class="passo" style="justify-content:center"><button data-b="-1">−</button><span id="nb">${bots}</span><button data-b="1">+</button></div>
    <p class="nota" style="text-align:center" id="modoSolo"></p>
    <label>A tua companhia</label><div class="empresa">${COMPANHIAS.map((c) => `<button style="--c:${c.cor}" data-c="${c.id}" class="${comp === c.id ? 'sel' : ''}"><img src="${A.navio(c.id, 'se')}" alt="">${esc(c.nome)}</button>`).join('')}</div>
    ${substituir ? '<p class="nota">A partida a solo guardada será substituída.</p>' : ''}
    <div class="grelha2" style="margin-top:12px"><button class="botao secundario" data-fechar>Cancelar</button><button class="botao" id="soloIr">Içar velas!</button></div>`;
  const f = abrirFolha(html());
  const modo = () => { $('#nb', f).textContent = bots; const n = bots + 1; $('#modoSolo', f).textContent = n <= 2 ? 'Duelo: 6 rondas' : n <= 6 ? 'Companhias Rivais: 8 rondas' : 'Grande Conselho: 7 rondas'; };
  modo();
  f.querySelectorAll('[data-b]').forEach((b) => (b.onclick = () => { bots = Math.max(1, Math.min(11, bots + +b.dataset.b)); modo(); }));
  f.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { comp = b.dataset.c; f.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('sel', x === b)); }));
  $('#soloIr', f).onclick = () => {
    const nome = $('#soloNome', f).value.trim() || 'Capitão';
    localStorage.setItem('sol_nome', nome); localStorage.setItem('sol_comp', comp);
    fecharFolha(); apagarSolo(); iniciarSolo({ nome, companhia: comp, bots });
  };
}

const ABAS = [
  { id: 'jogar', nome: 'Ronda', icone: 'icone_leme' },
  { id: 'mapa', nome: 'Mapa', icone: 'icone_mapa' },
  { id: 'frota', nome: 'Frota', icone: 'icone_ancora' },
  { id: 'cartas', nome: 'Cartas', icone: 'icone_carta' },
  { id: 'missao', nome: 'Missão', icone: 'icone_pergaminho' },
  { id: 'diario', nome: 'Diário', icone: 'icone_livro' },
];

let mapaTel = null;
function desenharJogo() {
  const v = st.vista; const eu = v.eu;
  const seg = segundosAte(st.sala.prazo);
  const scroll = window.scrollY;
  raiz.innerHTML = `<header class="cab">
      <img class="retrato" src="${retratoDe(eu.companhia)}" alt="">
      <div><div class="nome">${esc(eu.nome)}</div><div class="linha">${moedas(eu.dinheiro)}${eu.divida ? `<span style="color:#ff9a80">−${eu.divida}</span>` : ''}<span>★ ${eu.prestigio}</span><span>${eu.pontos.total} PL</span></div></div>
      <div class="fase"><span>Ronda ${v.ronda}/${v.rondasTotal}</span><b>${NOMES_FASE[v.fase]}</b><span class="rel ${seg !== null && seg <= 10 ? 'urgente' : ''}" id="rel">${fmtTempo(seg)}</span></div>
    </header>
    <main id="conteudo"></main>
    <nav class="abas">${ABAS.map((a) => `<button data-aba="${a.id}" class="${st.aba === a.id ? 'ativa' : ''}"><img src="${A.icone(a.icone)}" alt="">${a.nome}${a.id === 'jogar' && precisaDeMim() ? '<span class="ponto"></span>' : ''}</button>`).join('')}</nav>`;
  raiz.querySelectorAll('[data-aba]').forEach((b) => (b.onclick = () => { st.aba = b.dataset.aba; desenhar(); window.scrollTo(0, 0); }));
  const c = $('#conteudo');
  ({ jogar: abaJogar, mapa: abaMapa, frota: abaFrota, cartas: abaCartas, missao: abaMissao, diario: abaDiario })[st.aba](c, v);
  window.scrollTo(0, scroll);
}

function precisaDeMim() {
  const v = st.vista; if (!v) return false;
  if (v.fase === 'combate') return v.meusCombates.some((c) => !c.escolha);
  if (['acontecimento', 'negociacao', 'resolucao'].includes(v.fase)) return !v.eu.pronto;
  if (v.fase === 'planeamento') return !v.eu.pronto;
  return false;
}

// ---------- aba: ronda ----------
function abaJogar(c, v) {
  const f = v.fase;
  if (f === 'acontecimento') return faseAcontecimento(c, v);
  if (f === 'negociacao') return faseNegociacao(c, v);
  if (f === 'planeamento') return fasePlaneamento(c, v);
  if (f === 'movimento') return faseMovimento(c, v);
  if (f === 'combate') return faseCombate(c, v);
  if (f === 'resolucao') return faseResolucao(c, v);
  if (f === 'terminado') return faseFim(c, v);
  c.innerHTML = '<div class="papel cartao"><p>A preparar a ronda…</p></div>';
}

function cartaoAcontecimento(v) {
  const a = v.acontecimento; if (!a) return '';
  return `<div class="papel cartao"><div class="titulo-fase"><img src="${A.icone(a.arte)}" alt=""><div><h2>${esc(a.nome)}</h2><p>${esc(a.desc)}</p></div></div></div>`;
}

function botaoPronto(v, texto = 'Estou pronto') {
  return v.eu.pronto ? `<button class="botao secundario largo" data-pronto="0">✔ Pronto · à espera dos outros (${v.jogadores.filter((j) => j.pronto).length}/${v.jogadores.length})</button>` : `<button class="botao largo" data-pronto="1">${texto}</button>`;
}
function ligarPronto(c) { c.querySelectorAll('[data-pronto]').forEach((b) => (b.onclick = () => enviar({ t: 'pronto', valor: b.dataset.pronto === '1' }))); }

function faseAcontecimento(c, v) {
  c.innerHTML = `${cartaoAcontecimento(v)}
    <div class="papel cartao"><h3>Os teus navios</h3>${v.meusNavios.map((n) => `<p>${esc(n.nome)} em <b>${esc(nomeP(n.porto))}</b> · casco ${n.casco}/${n.cascoMax} · carga ${somaCarga(n.carga)}/${n.capacidade}</p>`).join('')}
    <p class="nota">Segue-se a negociação: fala com os outros capitães à mesa. Os acordos registados ficam garantidos pelo jogo; as promessas verbais não.</p></div>
    ${botaoPronto(v, 'Avançar para a negociação')}`;
  ligarPronto(c);
}

// ---------- negociação ----------
function faseNegociacao(c, v) {
  const eu = v.eu; const outros = v.jogadores.filter((j) => j.id !== eu.id);
  const pend = v.acordos.filter((a) => a.para === eu.id && a.estado === 'pendente');
  const meus = v.acordos.filter((a) => a.de === eu.id);
  const feitos = v.acordos.filter((a) => a.estado === 'aceite');
  const nome = (id) => v.jogadores.find((j) => j.id === id)?.nome ?? '?';
  c.innerHTML = `${cartaoAcontecimento(v)}
  <div class="papel cartao">
    <h2>Negociação</h2>
    <p class="nota">Acordos registados nesta ronda: <b>${eu.acordosRonda}/${eu.limiteAcordos}</b>. As trocas de carga exigem navios no mesmo porto. O pacto impede ataques entre os dois nesta ronda.</p>
    ${pend.length ? `<h3>Propostas recebidas</h3>${pend.map((a) => `<div class="lista-reg"><div>${descreverAcordo(a, nome)}<div class="linha-flex" style="margin-top:6px"><button class="botao pequeno" data-aceitar="${a.id}">Aceitar</button><button class="botao pequeno perigo" data-recusar="${a.id}">Recusar</button></div></div></div>`).join('')}` : ''}
    ${meus.length ? `<h3>As tuas propostas</h3><div class="lista-reg">${meus.map((a) => `<div>${descreverAcordo(a, nome)} · <b>${a.estado}</b> ${a.estado === 'pendente' ? `<button class="botao pequeno perigo" data-recusar="${a.id}">Cancelar</button>` : ''}</div>`).join('')}</div>` : ''}
    ${feitos.length ? `<h3>Acordos concluídos</h3><div class="lista-reg">${feitos.map((a) => `<div>${descreverAcordo(a, nome)}</div>`).join('')}</div>` : ''}
    <div style="margin-top:10px"><button class="botao secundario largo" id="novoAcordo" ${eu.acordosRonda >= eu.limiteAcordos ? 'disabled' : ''}>Propor acordo registado</button></div>
  </div>
  ${botaoPronto(v, 'Pronto para planear')}`;
  ligarPronto(c);
  c.querySelectorAll('[data-aceitar]').forEach((b) => (b.onclick = () => enviar({ t: 'responderAcordo', id: b.dataset.aceitar, aceitar: true })));
  c.querySelectorAll('[data-recusar]').forEach((b) => (b.onclick = () => enviar({ t: 'responderAcordo', id: b.dataset.recusar, aceitar: false })));
  $('#novoAcordo').onclick = () => folhaAcordo(v, outros);
}

function descreverAcordo(a, nome) {
  const lado = (x) => [x.moedas ? `${x.moedas} moedas` : '', ...Object.entries(x.carga || {}).map(([m, q]) => `${q} ${nomeM(m)}`), x.licenca ? `licença em ${nomeP(x.licenca)}` : ''].filter(Boolean).join(', ') || 'nada';
  return `<b>${esc(nome(a.de))}</b> dá ${esc(lado(a.dar))} · recebe ${esc(lado(a.receber))}${a.pacto ? ' · <b>pacto de não agressão</b>' : ''}${a.texto ? `<br><i>“${esc(a.texto)}”</i>` : ''}`;
}

function folhaAcordo(v, outros) {
  const eu = v.eu;
  const ac = st.acordo = st.acordo || { para: outros[0]?.id, dar: { moedas: 0, carga: {}, licenca: '' }, receber: { moedas: 0, carga: {} }, pacto: false, texto: '' };
  const minhaCarga = {}; for (const n of v.meusNavios) for (const [m, q] of Object.entries(n.carga)) minhaCarga[m] = (minhaCarga[m] || 0) + q;
  const licencas = Object.entries(eu.influencia).filter(([, x]) => x >= 2).map(([p]) => p);
  const stepper = (id, val) => `<div class="passo"><button data-menos="${id}">−</button><span>${val}</span><button data-mais="${id}">+</button></div>`;
  const f = abrirFolha(`<h3>Acordo registado</h3>
    <label>Com quem</label><select id="acPara">${outros.map((j) => `<option value="${j.id}" ${ac.para === j.id ? 'selected' : ''}>${esc(j.nome)}</option>`).join('')}</select>
    <h3 style="margin-top:12px">Tu dás</h3>
    <div class="linha-flex" style="justify-content:space-between"><span>Moedas (tens ${eu.dinheiro})</span>${stepper('dar.moedas', ac.dar.moedas)}</div>
    ${Object.entries(minhaCarga).map(([m, q]) => `<div class="linha-flex" style="justify-content:space-between"><span><img class="ico" src="${A.merc(m)}" alt=""> ${nomeM(m)} (tens ${q})</span>${stepper('dar.carga.' + m, ac.dar.carga[m] || 0)}</div>`).join('')}
    ${licencas.length ? `<label>Conceder licença comercial</label><select id="acLic"><option value="">Nenhuma</option>${licencas.map((p) => `<option value="${p}" ${ac.dar.licenca === p ? 'selected' : ''}>${nomeP(p)}</option>`).join('')}</select>` : ''}
    <h3 style="margin-top:12px">Tu recebes</h3>
    <div class="linha-flex" style="justify-content:space-between"><span>Moedas</span>${stepper('receber.moedas', ac.receber.moedas)}</div>
    ${Object.keys(MERCADORIAS).map((m) => `<div class="linha-flex" style="justify-content:space-between"><span><img class="ico" src="${A.merc(m)}" alt=""> ${nomeM(m)}</span>${stepper('receber.carga.' + m, ac.receber.carga[m] || 0)}</div>`).join('')}
    <label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="acPacto" style="width:24px;height:24px" ${ac.pacto ? 'checked' : ''}> Pacto de não agressão nesta ronda</label>
    <label>Mensagem (opcional)</label><input id="acTexto" maxlength="140" value="${esc(ac.texto)}">
    <div class="grelha2" style="margin-top:14px"><button class="botao secundario" data-fechar>Cancelar</button><button class="botao" id="acEnviar">Enviar proposta</button></div>`);
  const ler = () => { ac.para = $('#acPara', f).value; ac.pacto = $('#acPacto', f).checked; ac.texto = $('#acTexto', f).value; if ($('#acLic', f)) ac.dar.licenca = $('#acLic', f).value; };
  const mexer = (caminho, d) => {
    ler(); const p = caminho.split('.'); let o = ac; while (p.length > 1) o = o[p.shift()];
    const k = p[0]; let max = 99;
    if (caminho === 'dar.moedas') max = eu.dinheiro; else if (caminho.startsWith('dar.carga.')) max = minhaCarga[k] || 0;
    o[k] = Math.max(0, Math.min(max, (o[k] || 0) + d)); fecharFolha(); folhaAcordo(v, outros);
  };
  f.querySelectorAll('[data-mais]').forEach((b) => (b.onclick = () => mexer(b.dataset.mais, 1)));
  f.querySelectorAll('[data-menos]').forEach((b) => (b.onclick = () => mexer(b.dataset.menos, -1)));
  $('#acEnviar', f).onclick = () => {
    ler();
    enviar({ t: 'acordo', oferta: { para: ac.para, dar: { moedas: ac.dar.moedas, carga: ac.dar.carga, licenca: ac.dar.licenca || null }, receber: ac.receber, pacto: ac.pacto, texto: ac.texto } });
    st.acordo = null; fecharFolha();
  };
}

// ---------- planeamento ----------
function fasePlaneamento(c, v) {
  const eu = v.eu; const r = st.rascunho; const bloqueado = eu.pronto;
  const navios = v.meusNavios;
  c.innerHTML = `${cartaoAcontecimento(v)}
    ${eu.intel.length ? `<div class="papel cartao"><h3>Informações secretas</h3>${eu.intel.map((i) => `<p>${esc(i.texto)}</p>`).join('')}</div>` : ''}
    <div class="papel cartao"><h2>1. Movimento</h2><p class="nota">Cada navio avança uma ligação por ronda, ou fica no porto. Toca no destino.</p>
    ${navios.map((n) => cartaoNavioMov(v, n, bloqueado)).join('')}</div>
    <div class="papel cartao"><h2>2. Duas ações</h2><p class="nota">São executadas depois do movimento, no porto de destino de cada navio. Se uma condição mudar, a ação falha e não pagas nada.</p>
      <div class="opcoes">${[0, 1].map((i) => slotHtml(v, i, r.acoes[i], bloqueado)).join('')}</div>
      ${armazemHtml(v, bloqueado)}
    </div>
    ${bloqueado ? `<button class="botao secundario largo" id="alterar">✔ Ordens enviadas · alterar (${v.jogadores.filter((j) => j.pronto).length}/${v.jogadores.length} prontos)</button>` : `<button class="botao largo" id="confirmar">Confirmar ordens</button>`}
    <p class="nota" style="text-align:center">Podes jogar uma carta de intriga na aba Cartas.</p>`;
  c.querySelectorAll('[data-dest]').forEach((b) => (b.onclick = () => { const [nid, p] = b.dataset.dest.split('|'); r.movimentos[nid] = p; limparAcoesInvalidas(v); enviarRascunho(); desenhar(); }));
  c.querySelectorAll('[data-slot]').forEach((b) => (b.onclick = (e) => { if (e.target.closest('.x')) return; if (!bloqueado) folhaAcao(v, +b.dataset.slot); }));
  c.querySelectorAll('.x').forEach((b) => (b.onclick = () => { r.acoes[+b.dataset.limpar] = null; enviarRascunho(); desenhar(); }));
  c.querySelectorAll('[data-arm]').forEach((b) => (b.onclick = () => folhaArmazem(v, b.dataset.arm)));
  $('#confirmar') && ($('#confirmar').onclick = () => {
    if (!r.acoes.filter(Boolean).length && !confirm('Não escolheste nenhuma ação. Confirmar mesmo assim?')) return;
    enviar({ t: 'ordens', ordens: ordensLimpo() });
  });
  $('#alterar') && ($('#alterar').onclick = () => enviar({ t: 'ordens', cancelar: true }));
}

function limparAcoesInvalidas(v) {
  const igual = (x, y) => ['tipo', 'merc', 'local', 'contrato', 'alvoNavio', 'melhoria', 'clandestina'].every((k) => (x[k] ?? null) === (y[k] ?? null));
  st.rascunho.acoes = st.rascunho.acoes.map((a) => {
    if (!a || !a.navio) return a;
    const n = v.meusNavios.find((x) => x.id === a.navio); if (!n) return null;
    return opcoesAcao(v, n).some((o) => o.ok && igual(o.a, a)) ? a : null;
  });
}

function casco(n) { return `<div class="barra-casco" title="Casco ${n.casco}/${n.cascoMax}">${Array.from({ length: n.cascoMax }, (_, i) => `<span class="${i < n.casco ? '' : 'vazio'}"></span>`).join('')}</div>`; }
function cargaHtml(n) { const e = Object.entries(n.carga); return e.length ? e.map(([m, q]) => `<span class="chip"><img src="${A.merc(m)}" alt="">${q}</span>`).join(' ') : '<span class="nota">porão vazio</span>'; }

function cartaoNavioMov(v, n, bloqueado) {
  const dest = destinoDe(n);
  if (n.incapacitado) return `<div class="navio-cartao"><img class="n" src="${A.navio(n.tipo, 'se_avaria')}" alt=""><div><b>${esc(n.nome)}</b> em ${esc(nomeP(n.porto))}<br><span class="nota">Incapacitado nesta ronda: não se move nem age.</span></div></div>`;
  const opcoes = [n.porto, ...VIZ[n.porto]];
  return `<div style="margin:8px 0 14px"><div class="navio-cartao"><img class="n" src="${A.navio(n.tipo, 'se')}" alt=""><div><b>${esc(n.nome)}</b> em ${esc(nomeP(n.porto))}${casco(n)}<div style="margin-top:4px">${cargaHtml(n)} <span class="nota">${somaCarga(n.carga)}/${n.capacidade}</span></div></div></div>
    <div class="destinos">${opcoes.map((p) => {
      const pr = PORTOS[p];
      const tempestade = v.acontecimento?.tipo === 'tempestade' && p !== n.porto && v.acontecimento.rota === [n.porto, p].sort().join('-');
      const furacao = v.acontecimento?.tipo === 'furacao' && p !== n.porto && v.acontecimento.porto === p;
      return `<button class="destino ${dest === p ? 'sel' : ''}" data-dest="${n.id}|${p}" ${bloqueado ? 'disabled' : ''}>${p === n.porto ? '⚓ Ficar' : '⛵ ' + esc(pr.nome)}${tempestade || furacao ? ' ⚡' : ''}
        <small>produz <img src="${A.merc(pr.produz)}" alt=""> · compra ${pr.procura.map((m) => `<img src="${A.merc(m)}" alt="">`).join('')}</small></button>`;
    }).join('')}</div></div>`;
}

function slotHtml(v, i, a, bloqueado) {
  if (!a) return `<button class="slot" data-slot="${i}" ${bloqueado ? 'disabled' : ''}><img src="${A.icone('icone_mais')}" alt=""><div>Ação ${i + 1}<small>Toca para escolher</small></div><span></span></button>`;
  const n = a.navio ? v.meusNavios.find((x) => x.id === a.navio) : null;
  return `<div class="slot cheio" data-slot="${i}" role="button"><img src="${A.icone(ACOES[a.tipo].icone)}" alt=""><div>${esc(textoAcao(v, a))}<small>${n ? `${esc(n.nome)} em ${esc(nomeP(destinoDe(n)))}` : ''}</small></div>${bloqueado ? '' : `<button class="x" data-limpar="${i}" aria-label="Retirar">✕</button>`}</div>`;
}

function textoAcao(v, a) {
  const nomeJ = (id) => v.jogadores.find((j) => j.id === id)?.nome ?? '?';
  switch (a.tipo) {
    case 'comprar': return `Comprar ${a.qtd} ${nomeM(a.merc)}`;
    case 'vender': return `Vender ${a.qtd} ${nomeM(a.merc)}${a.clandestina ? ' (clandestina)' : ''}`;
    case 'investir': return 'Construir entreposto';
    case 'explorar': return `Explorar ${DESCOBERTAS[a.local]?.nome}`;
    case 'influenciar': return 'Influenciar autoridade local';
    case 'espiar': return `Espiar ${nomeJ(a.alvo)}`;
    case 'atacar': { const t = v.navios.find((n) => n.id === a.alvoNavio); return `Atacar ${t ? nomeJ(t.dono) : ''}`; }
    case 'reparar': return 'Reparar casco';
    case 'recrutar': return CUSTOS.recrutar[a.melhoria]?.nome;
    case 'contrato': { const k = CONTRATOS.find((x) => x.id === a.contrato); return `Contrato: ${k.qtd} ${nomeM(k.mercadoria)}`; }
  }
  return a.tipo;
}

// lista de ações possíveis para um navio no destino planeado
function opcoesAcao(v, n) {
  const eu = v.eu; const p = destinoDe(n); const pr = PORTOS[p]; const out = [];
  const outra = (tipo) => st.rascunho.acoes.some((a) => a && a.tipo === tipo && a.navio === n.id);
  if (n.incapacitado) return out;
  // contratos
  for (const k of v.contratos) if (k.porto === p) {
    const tem = (n.carga[k.mercadoria] || 0) + ((eu.armazens[p] || {})[k.mercadoria] || 0);
    out.push({ a: { tipo: 'contrato', navio: n.id, contrato: k.id }, t: `Cumprir contrato: ${k.qtd} ${nomeM(k.mercadoria)}`, s: `Recebes ${k.moedas} moedas${k.prestigio ? ` e ${k.prestigio} prestígio` : ''}`, i: A.merc(k.mercadoria), ok: tem >= k.qtd, motivo: `precisas de ${k.qtd} ${nomeM(k.mercadoria)} a bordo` });
  }
  // vender
  for (const [m, q] of Object.entries(n.carga)) {
    const d = v.mercado[p].procura[m];
    if (d) out.push({ a: { tipo: 'vender', navio: n.id, merc: m, qtd: Math.min(3, q, d.restante) }, t: `Vender ${nomeM(m)}`, s: `${d.preco} moedas cada · procura restante ${d.restante}`, i: A.merc(m), ok: d.restante > 0, motivo: 'a procura esgotou', qtdMax: Math.min(3, q, d.restante), preco: d.preco });
    else if (pr.produz !== m) out.push({ a: { tipo: 'vender', navio: n.id, merc: m, qtd: Math.min(3, q), clandestina: true }, t: `Venda clandestina de ${nomeM(m)}`, s: `${MERCADORIAS[m].procura} moedas cada · exige a carta Contrabandista jogada nesta ronda`, i: A.merc(m), ok: !!eu.efeitos.contrabandista, motivo: 'joga primeiro a carta Contrabandista', qtdMax: Math.min(3, q), preco: MERCADORIAS[m].procura });
  }
  // comprar
  const preco = MERCADORIAS[pr.produz].origem; const livre = n.capacidade - somaCarga(n.carga);
  const stock = v.mercado[p].stock;
  out.push({ a: { tipo: 'comprar', navio: n.id, merc: pr.produz, qtd: Math.max(1, Math.min(3, livre, stock)) }, t: `Comprar ${nomeM(pr.produz)}`, s: `${preco} moedas cada · stock ${stock} · espaço ${livre}${eu.entrepostos.includes(p) ? ' · desconto do entreposto' : ''}`, i: A.merc(pr.produz), ok: livre > 0 && stock > 0, motivo: livre <= 0 ? 'porão cheio (vende primeiro noutra ronda)' : 'sem stock', qtdMax: Math.max(1, Math.min(3, livre, stock)), preco });
  // explorar
  for (const [id, d] of descobertasDoPorto(p)) {
    const feita = v.descobertas[id].exploradaPor;
    const visto = !d.misterio || eu.segredosVistos.includes(id);
    const req = [d.requisito.moedas ? `${d.requisito.moedas} moedas` : '', d.requisito.mercadoria ? `1 ${nomeM(d.requisito.mercadoria)} a bordo` : '', d.requisito.pista ? '1 pista' : ''].filter(Boolean).join(', ');
    let ok = !feita, motivo = 'já foi explorado';
    if (ok && d.requisito.pista && eu.pistas < d.requisito.pista) { ok = false; motivo = 'precisas de uma pista'; }
    if (ok && d.requisito.mercadoria && !(n.carga[d.requisito.mercadoria] > 0)) { ok = false; motivo = `precisas de levar 1 ${nomeM(d.requisito.mercadoria)}`; }
    out.push({ a: { tipo: 'explorar', navio: n.id, local: id }, t: `Explorar ${d.nome}`, s: `${visto ? 'Recompensa: ' + d.desc : 'Mistério: recompensa desconhecida'}${req ? ' · requisito: ' + req : ''}`, i: A.ilha(d.arte), ok, motivo });
  }
  // influenciar e investir
  const custoInf = Math.max(0, CUSTOS.influenciar - (eu.efeitos.contacto ? 1 : 0));
  out.push({ a: { tipo: 'influenciar', navio: n.id }, t: `Influenciar em ${pr.nome}`, s: `${custoInf} moedas · influência ${eu.influencia[p]} → ${eu.influencia[p] + 1}`, i: A.icone('icone_selo'), ok: eu.influencia[p] < LIMITES.influencia, motivo: 'influência máxima' });
  const temReq = eu.influencia[p] >= 1 || eu.licencas.includes(p) || outra('influenciar');
  const podeInv = !eu.entrepostos.includes(p) && eu.entrepostos.length < LIMITES.entrepostos;
  out.push({ a: { tipo: 'investir', navio: n.id }, t: `Construir entreposto em ${pr.nome}`, s: `${CUSTOS.entreposto} moedas · 2 PL no fim, armazém de 3 cargas e desconto na primeira compra`, i: A.icone('icone_armazem'), ok: podeInv && temReq, motivo: !podeInv ? (eu.entrepostos.includes(p) ? 'já tens entreposto aqui' : 'máximo de dois entrepostos') : 'precisas de 1 influência aqui (podes influenciar na outra ação) ou de uma licença' });
  // reparar e recrutar
  out.push({ a: { tipo: 'reparar', navio: n.id }, t: 'Reparar casco', s: `${p === 'BF' ? 1 : CUSTOS.reparar} moedas · +2 casco`, i: A.icone('icone_martelo'), ok: n.casco < n.cascoMax, motivo: 'sem danos' });
  for (const [k, d] of Object.entries(CUSTOS.recrutar)) {
    const custo = d.custo - (p === 'BF' && k !== 'tripulacao' ? 1 : 0);
    const lim = { navio: v.meusNavios.length < LIMITES.navios, artilharia: n.artilharia < LIMITES.artilharia, casco: n.cascoMax < LIMITES.cascoMax, tripulacao: n.tripulacao < LIMITES.tripulacao, porao: n.capacidade < LIMITES.carga }[k];
    out.push({ a: { tipo: 'recrutar', navio: n.id, melhoria: k }, t: `Recrutar: ${d.nome}`, s: `${custo} moedas · ${d.desc}`, i: A.icone(k === 'navio' ? 'icone_estaleiro' : k === 'artilharia' ? 'icone_raio' : k === 'casco' ? 'icone_martelo' : k === 'tripulacao' ? 'icone_chapeu' : 'icone_carga'), ok: lim, motivo: 'já está no máximo' });
  }
  // atacar
  for (const alvo of v.navios.filter((x) => x.dono !== eu.id && !x.incapacitado)) {
    const dono = v.jogadores.find((j) => j.id === alvo.dono);
    const perto = alvo.porto === p || VIZ[alvo.porto].includes(p) || alvo.porto === n.porto;
    if (!perto) continue;
    const pacto = v.acordosPublicos.some((x) => x.pacto && ((x.de === eu.id && x.para === alvo.dono) || (x.para === eu.id && x.de === alvo.dono)));
    out.push({ a: { tipo: 'atacar', navio: n.id, alvoNavio: alvo.id }, t: `Atacar ${dono.nome}`, s: `${alvo.nome} está em ${nomeP(alvo.porto)}${alvo.carregado ? ' · leva carga' : ''}. Só funciona se terminarem no mesmo porto ou na mesma rota.`, i: A.navio(alvo.tipo, 'o'), ok: !pacto && n.casco > 0, motivo: 'tens um pacto com este capitão' });
  }
  return out;
}

function folhaAcao(v, slot) {
  const eu = v.eu;
  const navios = v.meusNavios.filter((n) => !n.incapacitado);
  let html = `<h3>Ação ${slot + 1}</h3>`;
  for (const n of navios) {
    const ops = opcoesAcao(v, n);
    html += `<p class="nota"><b>${esc(n.nome)}</b> em ${esc(nomeP(destinoDe(n)))}</p><div class="opcoes" style="margin-bottom:12px">${ops.map((o, k) => `<button class="opcao" data-op="${n.id}|${k}" ${o.ok ? '' : 'disabled'}><img src="${o.i}" alt=""><div>${esc(o.t)}<small>${esc(o.ok ? o.s : o.motivo)}</small></div><span class="custo"></span></button>`).join('')}</div>`;
  }
  const outros = v.jogadores.filter((j) => j.id !== eu.id);
  html += `<p class="nota"><b>Sem navio</b></p><div class="opcoes">${outros.map((j) => `<button class="opcao" data-espiar="${j.id}" ${eu.dinheiro >= CUSTOS.espiar ? '' : 'disabled'}><img src="${A.icone('icone_chave')}" alt=""><div>Espiar ${esc(j.nome)}<small>${CUSTOS.espiar} moeda · vês o dinheiro, a carga e uma carta</small></div><span></span></button>`).join('')}</div>
    <div style="margin-top:12px"><button class="botao secundario largo" data-fechar>Fechar</button></div>`;
  const f = abrirFolha(html);
  f.querySelectorAll('[data-op]').forEach((b) => (b.onclick = () => {
    const [nid, k] = b.dataset.op.split('|'); const n = v.meusNavios.find((x) => x.id === nid); const o = opcoesAcao(v, n)[+k];
    if (o.qtdMax && o.qtdMax > 1) return folhaQuantidade(v, slot, o);
    st.rascunho.acoes[slot] = o.a; fecharFolha(); enviarRascunho(); desenhar();
  }));
  f.querySelectorAll('[data-espiar]').forEach((b) => (b.onclick = () => { st.rascunho.acoes[slot] = { tipo: 'espiar', alvo: b.dataset.espiar }; fecharFolha(); enviarRascunho(); desenhar(); }));
}

function folhaQuantidade(v, slot, o) {
  fecharFolha();
  let q = o.qtdMax;
  const f = abrirFolha(`<h3>${esc(o.t)}</h3><p>${esc(o.s)}</p>
    <div class="passo" style="justify-content:center;margin:14px 0"><button data-d="-1">−</button><span id="q">${q}</span><button data-d="1">+</button></div>
    <p style="text-align:center" id="tot"></p>
    <div class="grelha2"><button class="botao secundario" data-fechar>Cancelar</button><button class="botao" id="ok">Escolher</button></div>`);
  const atual = () => { $('#q', f).textContent = q; $('#tot', f).innerHTML = `Total estimado: ${moedas(q * o.preco)}`; };
  atual();
  f.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { q = Math.max(1, Math.min(o.qtdMax, q + +b.dataset.d)); atual(); }));
  $('#ok', f).onclick = () => { st.rascunho.acoes[slot] = { ...o.a, qtd: q }; fecharFolha(); enviarRascunho(); desenhar(); };
}

function armazemHtml(v, bloqueado) {
  const eu = v.eu; const linhas = [];
  for (const n of v.meusNavios) {
    const p = destinoDe(n); if (!eu.entrepostos.includes(p) || n.incapacitado) continue;
    const t = st.rascunho.armazem.find((x) => x.navio === n.id);
    const arm = eu.armazens[p] || {};
    linhas.push(`<div class="lista-reg" style="margin-top:8px"><div><b>Entreposto de ${esc(nomeP(p))}</b> (${somaCarga(arm)}/${LIMITES.armazem}): ${Object.entries(arm).map(([m, q]) => `${q} ${nomeM(m)}`).join(', ') || 'vazio'}
      ${t ? `<br>Ordem: ${[...Object.entries(t.depositar || {}).map(([m, q]) => `guardar ${q} ${nomeM(m)}`), ...Object.entries(t.levantar || {}).map(([m, q]) => `levantar ${q} ${nomeM(m)}`)].join(', ')}` : ''}
      ${bloqueado ? '' : `<div style="margin-top:6px"><button class="botao pequeno secundario" data-arm="${n.id}">Guardar / levantar (sem gastar ação)</button></div>`}</div></div>`);
  }
  return linhas.join('');
}

function folhaArmazem(v, nid) {
  const n = v.meusNavios.find((x) => x.id === nid); const p = destinoDe(n); const arm = v.eu.armazens[p] || {};
  let t = st.rascunho.armazem.find((x) => x.navio === nid);
  if (!t) { t = { navio: nid, depositar: {}, levantar: {} }; st.rascunho.armazem.push(t); }
  const linha = (tipo, m, max) => `<div class="linha-flex" style="justify-content:space-between"><span><img class="ico" src="${A.merc(m)}" alt=""> ${nomeM(m)} (máx. ${max})</span><div class="passo"><button data-m="${tipo}|${m}|-1|${max}">−</button><span>${t[tipo][m] || 0}</span><button data-m="${tipo}|${m}|1|${max}">+</button></div></div>`;
  const f = abrirFolha(`<h3>Entreposto de ${esc(nomeP(p))}</h3><p class="nota">Executa-se depois do comércio. Capacidade ${LIMITES.armazem}.</p>
    <h3>Guardar (do navio)</h3>${Object.entries(n.carga).map(([m, q]) => linha('depositar', m, q)).join('') || '<p class="nota">Porão vazio.</p>'}
    <h3>Levantar (para o navio)</h3>${Object.entries(arm).map(([m, q]) => linha('levantar', m, q)).join('') || '<p class="nota">Armazém vazio.</p>'}
    <div style="margin-top:12px"><button class="botao largo" data-fechar>Feito</button></div>`);
  f.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
    const [tipo, m, d, max] = b.dataset.m.split('|'); t[tipo][m] = Math.max(0, Math.min(+max, (t[tipo][m] || 0) + +d)); if (!t[tipo][m]) delete t[tipo][m];
    enviarRascunho(); fecharFolha(); folhaArmazem(v, nid);
  }));
  f.querySelector('[data-fechar]').addEventListener('click', () => desenhar());
}

// ---------- movimento, combate, resolução ----------
function faseMovimento(c, v) {
  c.innerHTML = `<div class="papel cartao" style="text-align:center"><h2>Os navios estão a navegar…</h2></div>
    <div id="mapaMov" class="pequeno"></div>
    ${v.eu.intel.length ? `<div class="papel cartao"><h3>Informações secretas</h3>${v.eu.intel.map((i) => `<p>${esc(i.texto)}</p>`).join('')}</div>` : ''}`;
  const m = criarMapa($('#mapaMov'), { mini: true });
  const origem = { ...v, navios: v.navios.map((n) => ({ ...n, porto: n.origem || n.porto })) };
  m.atualizar(origem, { meuId: v.eu.id });
  setTimeout(() => m.atualizar(v, { meuId: v.eu.id }), 120);
}

function faseCombate(c, v) {
  const meus = v.meusCombates;
  if (!meus.length) { c.innerHTML = `<div class="papel cartao" style="text-align:center"><h2>Combate naval</h2><img src="${A.fx('fx_fogo')}" style="width:40%" alt=""><p>Há navios em combate. Aguarda pelo resultado.</p></div>`; return; }
  const nome = (id) => v.jogadores.find((j) => j.id === id)?.nome;
  c.innerHTML = meus.map((m) => {
    const meu = v.meusNavios.find((n) => n.id === m.meuNavio); const outro = v.navios.find((n) => n.id === m.outroNavio);
    return `<div class="papel cartao"><h2>${m.papel === 'atacante' ? `Atacas ${esc(nome(m.adversario))}!` : `${m.adversario ? esc(nome(m.adversario)) : 'Um navio sem bandeira'} ataca-te!`}</h2>
      <div class="grelha2" style="align-items:center;text-align:center"><div><img src="${A.navio(meu?.tipo, 'e')}" style="width:80%" alt=""><br>${esc(meu?.nome)}${meu ? casco(meu) : ''}<small class="nota">artilharia ${meu?.artilharia} · tripulação ${meu?.tripulacao}</small></div>
      <div><img src="${A.navio(outro?.tipo, 'o')}" style="width:80%" alt=""><br>${esc(outro?.nome)}<br><small class="nota">casco ${outro?.casco}/${outro?.cascoMax}</small></div></div>
      <p class="nota">Escolhe a manobra em segredo. ${m.papel === 'atacante' ? 'Se não escolheres, bombardeias.' : 'Se não escolheres, manobras.'}</p>
      <div class="manobras">${Object.entries(MANOBRAS).map(([k, d]) => `<button class="manobra ${m.escolha === k ? 'sel' : ''}" data-man="${m.id}|${k}"><img src="${A.icone(d.icone)}" alt="">${d.nome}<small>${d.desc}</small></button>`).join('')}</div></div>`;
  }).join('') + `<details class="papel cartao"><summary><b>Matriz de combate</b></summary>${matrizHtml()}</details>`;
  c.querySelectorAll('[data-man]').forEach((b) => (b.onclick = () => { const [id, man] = b.dataset.man.split('|'); enviar({ t: 'manobra', combate: id, manobra: man }); vibrar(); }));
}

function matrizHtml() {
  const L = ['Bombardear', 'Manobrar', 'Abordar', 'Retirar'];
  const M = [['Ambos sofrem 1 dano', 'Falha', 'Defensor sofre 2', 'Defensor sofre 1 e escapa'], ['Evita dano', 'Sem efeito', 'Evita abordagem', 'Separam-se'], ['Atacante sofre 2', 'Falha', 'Compara tripulação', 'Defensor escapa'], ['Atacante sofre 1 e escapa', 'Escapa', 'Escapa', 'Ambos escapam']];
  return `<table style="font-size:12px;border-collapse:collapse;width:100%"><tr><th>Atac. \\ Def.</th>${L.map((l) => `<th>${l}</th>`).join('')}</tr>${M.map((r, i) => `<tr><th>${L[i]}</th>${r.map((x) => `<td style="border:1px solid #c79b4e;padding:3px">${x}</td>`).join('')}</tr>`).join('')}</table><p class="nota">Quem tiver mais artilharia causa +1 dano ao bombardear. A 0 de casco, o navio fica incapacitado uma ronda e paga 3 moedas de recuperação.</p>`;
}

function faseResolucao(c, v) {
  const res = v.resumoMeu || [];
  c.innerHTML = `<div class="papel cartao"><h2>Resolução da ronda ${v.ronda}</h2>
    <div class="opcoes">${res.map((r) => `<div class="slot cheio ${r.ok ? 'ok' : 'falhou'}"><img src="${A.icone(r.ok ? 'icone_sim' : 'icone_nao')}" alt=""><div>${esc(r.texto)}<small>${esc(r.resultado || '')}</small></div><span></span></div>`).join('') || '<p>Não fizeste ações nesta ronda.</p>'}</div>
    ${v.meusCombates.length ? `<h3>Combates</h3>${v.meusCombates.map((m) => `<p>${esc(m.resultado?.texto || '')}</p>`).join('')}` : ''}
    ${v.eu.intel.length ? `<h3>Informações</h3>${v.eu.intel.map((i) => `<p>${esc(i.texto)}</p>`).join('')}` : ''}
    </div>
    <div class="papel cartao"><h3>Diário público</h3><div class="lista-reg">${v.registo.filter((e) => e.ronda === v.ronda).map((e) => `<div class="${e.tipo}">${esc(e.texto)}</div>`).join('')}</div></div>
    ${botaoPronto(v, v.ronda >= v.rondasTotal ? 'Ver resultado final' : 'Continuar para a próxima ronda')}`;
  ligarPronto(c);
}

function faseFim(c, v) {
  const r = v.resultado || [];
  const vencedores = r.filter((l) => l.posicao === 1);
  c.innerHTML = `<div class="papel cartao" style="text-align:center"><img src="${A.fundo('fundo_vitoria')}" style="width:100%;border-radius:12px" alt="">
    <h2>${vencedores.map((l) => esc(l.nome)).join(' e ')} ${vencedores.length > 1 ? 'partilham a vitória!' : 'vence!'}</h2></div>
    ${r.map((l) => `<div class="papel cartao"><div class="linha-flex"><img class="retrato" src="${retratoDe(l.companhia)}" alt=""><div><h3 style="margin:0">${l.posicao}.º ${esc(l.nome)} · ${l.pontos.total} PL</h3><span class="nota">Missão: ${esc(l.missaoNome)} ${l.missaoOk ? '✔ cumprida' : '✘ falhada'}</span></div></div>
      <div class="pts nota" style="margin-top:6px"><span>Prestígio</span><b>${l.pontos.prestigio}</b><span>Entrepostos</span><b>${l.pontos.entrepostos}</b><span>Liderança política</span><b>${l.pontos.politica}</b><span>Missão secreta</span><b>${l.pontos.missao}</b><span>Dinheiro</span><b>${l.pontos.dinheiro}</b><span>Descobertas</span><b>${l.pontos.descobertas}</b><span>Contratos públicos</span><b>${l.pontos.contratos}</b></div></div>`).join('')}
    ${st.sala.admin ? '<button class="botao largo" id="nova">Nova partida</button>' : ''}
    <button class="botao secundario largo" id="sairFim">Sair</button>`;
  $('#nova') && ($('#nova').onclick = () => enviar({ t: 'novaPartida' }));
  $('#sairFim').onclick = sair;
}

// ---------- outras abas ----------
function abaMapa(c, v) {
  c.innerHTML = `<div id="mapaTel" class="pequeno"></div>
    <div class="papel cartao"><h3>Mercado</h3><div class="mercado-mini">${Object.entries(PORTOS).map(([id, p]) => `<b>${esc(p.nome)}</b><span><img src="${A.merc(p.produz)}" alt=""> ${MERCADORIAS[p.produz].origem}🪙 (${v.mercado[id].stock})</span><span>${Object.entries(v.mercado[id].procura).map(([m, d]) => `<img src="${A.merc(m)}" alt="" title="${nomeM(m)}" style="${d.restante ? '' : 'opacity:.35'}">${d.preco}`).join(' ')}</span>`).join('')}</div>
    <p class="nota">Coluna do meio: o que o porto produz (preço e stock). À direita: o que procura e quanto paga. Máximo de ${4} unidades por mercadoria e ronda.</p></div>
    <div class="papel cartao"><h3>Contratos públicos</h3>${v.contratos.map((k) => `<p><img class="ico" src="${A.merc(k.mercadoria)}" alt=""> <b>${k.qtd} ${nomeM(k.mercadoria)}</b> para ${esc(nomeP(k.porto))} · ${k.moedas} moedas${k.prestigio ? ` · ${k.prestigio} prestígio` : ''}</p>`).join('')}</div>
    <div class="papel cartao"><h3>Companhias</h3>${v.jogadores.map((j) => `<p class="linha-flex"><span class="cor" style="background:${companhia(j.companhia).cor}"></span><b>${esc(j.nome)}</b> <span class="nota">★${j.prestigio} · ${j.pontosPublicos} PL visíveis · ${j.entrepostos.length} entrepostos · ${j.contratos} contratos</span></p>`).join('')}</div>`;
  mapaTel = criarMapa($('#mapaTel'), { mini: true, aoTocarPorto: (p) => {
    if (v.fase !== 'planeamento' || v.eu.pronto) return toast(PORTOS[p].nome + ': ' + PORTOS[p].tipo);
    const n = v.meusNavios.find((x) => !x.incapacitado && (x.porto === p || VIZ[x.porto].includes(p)));
    if (!n) return toast(`${PORTOS[p].nome} fica longe demais para esta ronda.`);
    st.rascunho.movimentos[n.id] = p; limparAcoesInvalidas(v); enviarRascunho(); toast(`${n.nome} → ${PORTOS[p].nome}`); desenhar();
  } });
  const alvos = v.fase === 'planeamento' ? [...new Set(v.meusNavios.filter((n) => !n.incapacitado).flatMap((n) => [n.porto, ...VIZ[n.porto]]))] : [];
  mapaTel.atualizar(v, { meuId: v.eu.id, alvos, escolhidos: v.meusNavios.map((n) => destinoDe(n)) });
}

function abaFrota(c, v) {
  const eu = v.eu;
  c.innerHTML = v.meusNavios.map((n) => `<div class="papel cartao"><div class="navio-cartao"><img class="n" src="${A.navio(n.tipo, n.incapacitado ? 'se_avaria' : 'se')}" alt=""><div><h3 style="margin:0">${esc(n.nome)}</h3>${esc(nomeP(n.porto))}${n.incapacitado ? ' · <b>incapacitado</b>' : ''}${casco(n)}</div></div>
    <div class="pts nota" style="margin-top:6px"><span>Casco</span><b>${n.casco}/${n.cascoMax}</b><span>Artilharia</span><b>${n.artilharia}</b><span>Manobra</span><b>${n.manobra}</b><span>Tripulação</span><b>${n.tripulacao}</b><span>Carga</span><b>${somaCarga(n.carga)}/${n.capacidade}</b></div>
    <div style="margin-top:6px">${cargaHtml(n)}</div></div>`).join('') +
    `<div class="papel cartao"><h3>Companhia</h3><div class="pts nota">
      <span>Moedas</span><b>${eu.dinheiro}${eu.divida ? ` (dívida ${eu.divida})` : ''}</b><span>Prestígio</span><b>${eu.prestigio}</b>
      <span>Entrepostos</span><b>${eu.entrepostos.map(nomeP).join(', ') || '—'}</b><span>Licenças</span><b>${eu.licencas.map(nomeP).join(', ') || '—'}</b>
      <span>Pistas</span><b>${eu.pistas}</b><span>Artefactos</span><b>${eu.artefactos.join(', ') || '—'}</b><span>Descobertas</span><b>${eu.descobertas.map((d) => DESCOBERTAS[d].nome).join(', ') || '—'}</b></div>
      <h3>Influência por porto</h3><div class="pts nota">${Object.entries(eu.influencia).map(([p, x]) => `<span>${esc(nomeP(p))}${v.lideres[p] === eu.id ? ' 👑' : ''}</span><b>${'●'.repeat(x)}${'○'.repeat(3 - x)}</b>`).join('')}</div>
      ${Object.keys(eu.armazens).length ? `<h3>Armazéns</h3>${Object.entries(eu.armazens).map(([p, a]) => `<p>${esc(nomeP(p))}: ${Object.entries(a).map(([m, q]) => `${q} ${nomeM(m)}`).join(', ') || 'vazio'}</p>`).join('')}` : ''}</div>`;
}

function abaCartas(c, v) {
  const eu = v.eu;
  const podeFase = ['negociacao', 'planeamento'].includes(v.fase);
  c.innerHTML = `<div class="papel cartao"><h2>Cartas de intriga</h2><p class="nota">Uma carta por ronda, na negociação ou no planeamento. ${eu.cartaUsada ? '<b>Já jogaste uma carta nesta ronda.</b>' : ''}</p></div>
    <div class="cartas">${eu.cartas.map((k, i) => { const d = CARTAS[k]; return `<button class="carta-intriga" data-carta="${k}" ${!podeFase || eu.cartaUsada || (d.fase === 'negociacao' && v.fase !== 'negociacao') ? 'disabled' : ''}><span class="tit">${esc(d.nome)}</span><img src="${A.icone(d.icone)}" alt=""><span>${esc(d.desc)}</span><span class="fase-c">${d.fase === 'negociacao' ? 'Negociação' : d.fase === 'qualquer' ? 'Negociação ou planeamento' : 'Negociação ou planeamento'}</span></button>`; }).join('') || '<p>Não tens cartas. Explora locais para ganhar mais.</p>'}</div>
    ${Object.keys(eu.efeitos).length ? `<div class="papel cartao"><h3>Efeitos ativos</h3><p>${Object.keys(eu.efeitos).map((k) => ({ informador: 'Informador', vento: 'Vento Favorável', contrabandista: 'Contrabandista', mensageiro: 'Mensageiro', bandeira: 'Falsa Bandeira', contacto: 'Contacto no Porto' }[k] || k)).join(', ')}</p></div>` : ''}`;
  c.querySelectorAll('[data-carta]').forEach((b) => (b.onclick = () => folhaCarta(v, b.dataset.carta)));
}

function folhaCarta(v, k) {
  const d = CARTAS[k]; const eu = v.eu;
  let alvoHtml = '';
  if (d.alvo === 'jogador') alvoHtml = `<label>Rival</label><select id="alvo">${v.jogadores.filter((j) => j.id !== eu.id).map((j) => `<option value="${j.id}">${esc(j.nome)}</option>`).join('')}</select>`;
  if (d.alvo === 'navio') alvoHtml = `<label>Navio</label><select id="alvo">${v.meusNavios.map((n) => `<option value="${n.id}">${esc(n.nome)} (casco ${n.casco}/${n.cascoMax})</option>`).join('')}</select>`;
  if (k === 'cartanautica') { const livres = Object.entries(DESCOBERTAS).filter(([id]) => !v.descobertas[id].exploradaPor); alvoHtml = `<label>Local a revelar</label><select id="alvo">${livres.map(([id, x]) => `<option value="${id}">${esc(x.nome)} (${esc(nomeP(x.porto))})${x.misterio ? ' · mistério' : ''}</option>`).join('')}</select>`; }
  const f = abrirFolha(`<h3>${esc(d.nome)}</h3><p>${esc(d.desc)}</p>${alvoHtml}<div class="grelha2" style="margin-top:14px"><button class="botao secundario" data-fechar>Cancelar</button><button class="botao" id="jogar">Jogar carta</button></div>`);
  $('#jogar', f).onclick = () => { enviar({ t: 'carta', carta: k, alvo: $('#alvo', f)?.value || null }); fecharFolha(); };
}

function abaMissao(c, v) {
  const m = v.eu.missao; const p = v.eu.pontos;
  c.innerHTML = `<div class="papel cartao" style="text-align:center"><img src="${A.icone('icone_pergaminho')}" style="width:90px" alt=""><h2>${esc(m.nome)}</h2><p>${esc(m.desc)}</p><p><b>${m.ok ? '✔ Cumprida (4 PL)' : 'Em curso'}</b></p><p class="nota">${esc(m.progresso)}</p><p class="nota">Só tu vês esta missão. Revela-se no fim da partida.</p></div>
    <div class="papel cartao"><h3>Os teus Pontos de Legado, se a partida acabasse agora</h3><div class="pts">
    <span>Prestígio (máx. 10)</span><b>${p.prestigio}</b><span>Entrepostos (2 cada, máx. 4)</span><b>${p.entrepostos}</b><span>Liderança política (máx. 4)</span><b>${p.politica}</b><span>Missão secreta</span><b>${p.missao}</b><span>Dinheiro (1 por 10 moedas, máx. 4)</span><b>${p.dinheiro}</b><span>Descobertas (máx. 4)</span><b>${p.descobertas}</b><span>Contratos públicos (máx. 4)</span><b>${p.contratos}</b><span><b>Total</b></span><b>${p.total}</b></div></div>`;
}

function abaDiario(c, v) {
  const priv = v.eu.registo.map((e) => ({ ...e, priv: true }));
  const todos = [...v.registo, ...priv].sort((a, b) => b.ronda - a.ronda);
  c.innerHTML = `<div class="papel cartao"><h2>Diário de bordo</h2><div class="lista-reg">${todos.map((e) => `<div class="${e.tipo}">R${e.ronda} ${e.priv ? '🔒 ' : ''}${esc(e.texto)}</div>`).join('')}</div></div>
    <button class="botao secundario pequeno" id="sair2">Sair da partida neste telemóvel</button>`;
  $('#sair2').onclick = () => { if (confirm('Sair? Podes voltar a entrar com o mesmo código enquanto este telemóvel guardar a sessão.')) sair(); };
}

// ---------- folhas ----------
let folhaAtual = null;
function abrirFolha(html) {
  fecharFolha();
  const fundo = el(`<div class="folha-fundo"><div class="folha">${html}</div></div>`);
  fundo.addEventListener('click', (e) => { if (e.target === fundo || e.target.closest('[data-fechar]')) fecharFolha(); });
  document.body.appendChild(fundo); folhaAtual = fundo; return fundo.querySelector('.folha');
}
function fecharFolha() { folhaAtual?.remove(); folhaAtual = null; }

// relógio
setInterval(() => {
  const r = $('#rel'); if (!r || !st.sala) return;
  const s = segundosAte(st.sala.prazo); r.textContent = fmtTempo(s); r.classList.toggle('urgente', s !== null && s <= 10);
}, 250);

if (params.get('solo') && temSoloGuardado()) iniciarSolo(null);
else if (params.get('sala') && st.cred?.codigo === params.get('sala').toUpperCase() && st.cred?.token) entrarRede();
else if (params.get('sala')) { entrarRede(); }
desenhar();
