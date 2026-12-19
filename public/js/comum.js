// Código partilhado entre o telemóvel e o ecrã partilhado.
import { PORTOS, ROTAS, rotaId, MERCADORIAS, COMPANHIAS, DESCOBERTAS } from '/shared/dados.js';

export const A = {
  icone: (n) => `/assets/icones/${n}.webp`,
  merc: (m) => `/assets/icones/${MERCADORIAS[m].icone}.webp`,
  ilha: (n) => `/assets/ilhas/${n}.webp`,
  navio: (tipo, dir = 'se') => `/assets/navios/${tipo}_${dir}.webp`,
  pessoa: (n) => `/assets/pessoas/${n}.webp`,
  fundo: (n) => `/assets/fundos/${n}.webp`,
  fx: (n) => `/assets/fx/${n}.webp`,
  mascote: (n) => `/assets/mascotes/${n}.webp`,
  misterio: (n) => `/assets/misterio/${n}.webp`,
};

export const companhia = (id) => COMPANHIAS.find((c) => c.id === id) || COMPANHIAS[0];
export const retratoDe = (comp) => A.pessoa(companhia(comp).retrato);

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

export const NOMES_FASE = {
  lobby: 'Sala de espera', acontecimento: 'Acontecimento e mercado', negociacao: 'Negociação', planeamento: 'Planeamento',
  movimento: 'Movimento', combate: 'Combate', resolucao: 'Resolução', fim: 'Fim da ronda', terminado: 'Fim da partida',
};

export function toast(msg, erro = false) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = el(`<div class="toast ${erro ? 'erro' : ''}">${esc(msg)}</div>`);
  document.body.appendChild(t); setTimeout(() => t.remove(), erro ? 4500 : 3200);
}

// ---------- ligação ----------
export function ligar(aoMensagem, aoAbrir) {
  let ws, tentativas = 0, fila = [], aberto = false;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  function abrir() {
    ws = new WebSocket(url);
    ws.onopen = () => { aberto = true; tentativas = 0; aoAbrir?.(); fila.splice(0).forEach((m) => ws.send(m)); };
    ws.onmessage = (e) => { try { aoMensagem(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    ws.onclose = () => { aberto = false; setTimeout(abrir, Math.min(8000, 500 * 2 ** tentativas++)); };
  }
  abrir();
  setInterval(() => { if (aberto) ws.send('{"t":"ping"}'); }, 20000);
  return { enviar: (m) => { const s = JSON.stringify(m); if (aberto) ws.send(s); else fila.push(s); } };
}

// relógio: o servidor envia o prazo em ms do servidor; corrige o desvio
let desvio = 0;
export function sincronizar(agoraServidor) { desvio = agoraServidor - Date.now(); }
export function segundosAte(prazo) { return prazo ? Math.max(0, Math.ceil((prazo - (Date.now() + desvio)) / 1000)) : null; }
export const fmtTempo = (s) => s === null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---------- mapa ----------
const DECOR = [
  { arte: 'atol', x: 21, y: 55, w: 5 }, { arte: 'vulcao', x: 80, y: 82, w: 6 }, { arte: 'basalto', x: 61, y: 9, w: 5 },
  { arte: 'tartarugas', x: 3, y: 46, w: 5 }, { arte: 'coral', x: 52, y: 90, w: 4.5 }, { arte: 'torre', x: 95, y: 18, w: 4.5 },
];
const OFFS = [[-6.5, 2], [6.8, 2.5], [-8.5, -4.5], [8.8, -4], [-4.5, 9.5], [5, 10], [0, -9], [-10.5, 4.5], [11, 5], [-3, -10], [3.5, -10], [0, 13]];
const precarregados = new Set();
function precarregar(tipo) { if (precarregados.has(tipo)) return; precarregados.add(tipo); for (const d of ['e', 'ne', 'n', 'no', 'o', 'so', 's', 'se', 'se_avaria']) { const i = new Image(); i.src = A.navio(tipo, d); } }

function direcao(dx, dy) {
  const ang = Math.atan2(-dy, dx) * 180 / Math.PI; // 0 = este, 90 = norte
  const dirs = ['e', 'ne', 'n', 'no', 'o', 'so', 's', 'se'];
  return dirs[(Math.round(((ang + 360) % 360) / 45)) % 8];
}

export function criarMapa(raiz, { aoTocarPorto = null, mini = false } = {}) {
  raiz.classList.add('mapa'); raiz.innerHTML = '';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 56.25'); svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('rotas');
  const ry = (y) => y * 0.5625;
  for (const [a, b] of ROTAS) {
    const p = PORTOS[a], q = PORTOS[b];
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const mx = (p.x + q.x) / 2 + (q.y - p.y) * 0.08, my = (ry(p.y) + ry(q.y)) / 2 - (q.x - p.x) * 0.045;
    l.setAttribute('d', `M ${p.x} ${ry(p.y)} Q ${mx} ${my} ${q.x} ${ry(q.y)}`); l.classList.add('rota'); l.dataset.rota = rotaId(a, b);
    svg.appendChild(l);
  }
  for (const [id, p] of Object.entries(PORTOS)) raiz.appendChild(el(`<div class="lagoa" style="left:${p.x}%;top:${p.y}%"></div>`));
  raiz.appendChild(svg);
  if (!mini) for (const d of DECOR) raiz.appendChild(el(`<img class="decor" src="${A.ilha(d.arte)}" style="left:${d.x}%;top:${d.y}%;width:${d.w}%" alt="">`));
  const ilhas = {};
  for (const [id, p] of Object.entries(PORTOS)) {
    const prodIco = A.merc(p.produz);
    const n = el(`<div class="ilha" data-porto="${id}" style="left:${p.x}%;top:${p.y}%;--e:${p.escala}">
      <img class="arte" src="${A.ilha(p.arte)}" alt="">
      <img class="prod" src="${prodIco}" alt="" title="Produz ${MERCADORIAS[p.produz].nome}">
      <div class="marcas"></div>
      <div class="nome">${esc(p.nome)}</div></div>`);
    if (aoTocarPorto) n.addEventListener('click', () => aoTocarPorto(id));
    raiz.appendChild(n); ilhas[id] = n;
  }
  const nevoa = el('<div class="nevoa oculto"></div>'); raiz.appendChild(nevoa);
  const camadaNavios = el('<div></div>'); raiz.appendChild(camadaNavios);
  const navios = {}; const explosoes = el('<div></div>'); raiz.appendChild(explosoes);

  function atualizar(v, { meuId = null, alvos = [], escolhidos = [] } = {}) {
    if (!v) return;
    // rotas em tempestade
    svg.querySelectorAll('.rota').forEach((r) => r.classList.toggle('tempestade', v.acontecimento?.tipo === 'tempestade' && v.acontecimento.rota === r.dataset.rota));
    nevoa.classList.toggle('oculto', v.acontecimento?.tipo !== 'nevoeiro');
    // marcas: entrepostos (quadrado) e líder político (círculo)
    const cores = Object.fromEntries(v.jogadores.map((j) => [j.id, companhia(j.companhia).cor]));
    for (const [id, n] of Object.entries(ilhas)) {
      const m = n.querySelector('.marcas'); m.innerHTML = '';
      for (const j of v.jogadores) if (j.entrepostos.includes(id)) m.appendChild(el(`<span class="entreposto" title="Entreposto de ${esc(j.nome)}" style="background:${cores[j.id]}"></span>`));
      if (v.lideres?.[id]) m.appendChild(el(`<span title="Liderança política" style="background:${cores[v.lideres[id]]};border-color:#ffcc57"></span>`));
      n.classList.toggle('alvo', alvos.includes(id)); n.classList.toggle('escolhida', escolhidos.includes(id));
    }
    // navios
    const porPorto = {};
    const vivos = new Set();
    for (const nv of v.navios) {
      vivos.add(nv.id); precarregar(nv.tipo);
      const k = (porPorto[nv.porto] = (porPorto[nv.porto] || 0) + 1) - 1;
      const p = PORTOS[nv.porto]; const o = OFFS[k % OFFS.length];
      const x = p.x + o[0], y = p.y + o[1];
      let e = navios[nv.id];
      if (!e) {
        e = el(`<div class="navio"><img alt=""><span class="bandeira"></span></div>`);
        e.style.left = x + '%'; e.style.top = y + '%'; camadaNavios.appendChild(e); navios[nv.id] = e; e._x = x; e._y = y; e._dir = 'se';
      }
      if (Math.abs(e._x - x) > 0.1 || Math.abs(e._y - y) > 0.1) {
        const dist = Math.hypot(x - e._x, y - e._y);
        if (dist > 6) e._dir = direcao(x - e._x, y - e._y);
        e.style.left = x + '%'; e.style.top = y + '%'; e._x = x; e._y = y;
        clearTimeout(e._volta); e._volta = setTimeout(() => { e._dir = 'se'; e.querySelector('img').src = A.navio(nv.tipo, nv.incapacitado ? 'se_avaria' : 'se'); }, 5200);
      }
      const img = e.querySelector('img');
      const src = A.navio(nv.tipo, nv.incapacitado ? 'se_avaria' : e._dir);
      if (!img.src.endsWith(src)) img.src = src;
      e.querySelector('.bandeira').style.background = cores[nv.dono];
      e.classList.toggle('incapacitado', nv.incapacitado); e.classList.toggle('meu', nv.dono === meuId);
      e.title = `${v.jogadores.find((j) => j.id === nv.dono)?.nome}: ${nv.nome} (casco ${nv.casco}/${nv.cascoMax})`;
    }
    for (const id of Object.keys(navios)) if (!vivos.has(id)) { navios[id].remove(); delete navios[id]; }
    // combates em curso
    explosoes.innerHTML = '';
    if (['combate', 'resolucao'].includes(v.fase)) for (const c of v.combates || []) {
      const n = navios[c.navioD]; if (!n) continue;
      if (v.fase === 'combate' || (c.resultado && (c.resultado.danoA || c.resultado.danoD)))
        explosoes.appendChild(el(`<img class="explosao" src="${A.fx('fx_fogo')}" style="left:${n._x + 2}%;top:${n._y}%" alt="">`));
    }
  }
  return { atualizar, ilhas };
}

export function descobertasDoPorto(p) { return Object.entries(DESCOBERTAS).filter(([, d]) => d.porto === p); }
