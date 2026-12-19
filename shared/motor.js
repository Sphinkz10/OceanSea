// Sol das Caraíbas — motor de regras V2.1 (puro, determinístico com semente).
// O estado é um objeto JSON simples. O servidor e o simulador usam as mesmas funções.
import { EQUILIBRIO } from './dados.js';
import {
  MERCADORIAS, PORTOS, ROTAS, rotaId, MERCADO, INICIO, CUSTOS, LIMITES, CARTAS,
  DESCOBERTAS, CONTRATOS, ACONTECIMENTOS, MISSOES, COMPANHIAS, MODOS, modoPara, MANOBRAS,
} from './dados.js';

// ---------- utilitários ----------
export const VIZINHOS = (() => {
  const v = {}; for (const p in PORTOS) v[p] = [];
  for (const [a, b] of ROTAS) { v[a].push(b); v[b].push(a); }
  return v;
})();

export function distancias(origem) {
  const d = { [origem]: 0 }; const fila = [origem];
  while (fila.length) { const p = fila.shift(); for (const q of VIZINHOS[p]) if (d[q] === undefined) { d[q] = d[p] + 1; fila.push(q); } }
  return d;
}

function rnd(s) { // mulberry32
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function baralhar(s, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const escolher = (s, arr) => arr[Math.floor(rnd(s) * arr.length)];
const somaCarga = (c) => Object.values(c).reduce((a, b) => a + b, 0);
export const jog = (s, id) => s.jogadores.find((j) => j.id === id);
export const navio = (s, id) => s.navios.find((n) => n.id === id);
export const naviosDe = (s, id) => s.navios.filter((n) => n.dono === id);
const nomeJ = (s, id) => jog(s, id)?.nome ?? '?';
const nomeP = (p) => PORTOS[p]?.nome ?? p;
const nomeM = (m) => MERCADORIAS[m]?.nome ?? m;

function registar(s, texto, privadoPara = null, tipo = 'info') {
  const e = { ronda: s.ronda, fase: s.fase, texto, tipo };
  if (privadoPara) { const j = jog(s, privadoPara); if (j) j.registo.push(e); }
  else s.registo.push(e);
}

// ---------- criação ----------
export function criarPartida({ jogadores, seed = Date.now() % 2147483647, modo = null, rondas = null }) {
  const n = jogadores.length;
  if (n < 2 || n > 12) throw new Error('A partida precisa de 2 a 12 jogadores.');
  const m = modo || modoPara(n);
  const s = {
    versao: 'V2.1', modo: m, rondasTotal: rondas || MODOS[m].rondas, ronda: 0, fase: 'lobby',
    rng: seed >>> 0, seed, jogadores: [], navios: [], mercado: {}, descobertas: {},
    contratosVisiveis: [], baralhoContratos: [], contratosFeitos: [],
    baralhoCartas: [], descarte: [], baralhoAcontecimentos: [], acontecimento: null,
    prioridade: 0, ordens: {}, combates: [], acordos: [], pactos: [], registo: [],
    movimentos: [], resumo: null, resultado: null, seqId: 1,
  };
  for (const p in PORTOS) s.mercado[p] = { stock: MERCADO.stockInicial, vendido: {} };
  for (const d in DESCOBERTAS) s.descobertas[d] = { exploradaPor: null };
  // baralho de intriga: 3 cópias de cada efeito (24 cartas)
  s.baralhoCartas = baralhar(s, Object.keys(CARTAS).flatMap((c) => [c, c, c]));
  s.baralhoContratos = baralhar(s, CONTRATOS.map((c) => c.id));
  s.contratosVisiveis = s.baralhoContratos.splice(0, 3);
  s.baralhoAcontecimentos = baralhar(s, ACONTECIMENTOS.map((a) => a.id));
  const missoes = baralhar(s, Object.keys(MISSOES));
  // portos iniciais distintos e espalhados (até 9; acima disso repetem-se)
  const portosIniciais = baralhar(s, ['SB', 'BF', 'IC', 'IP', 'SC', 'IE', 'PR', 'TO', 'IN']);
  const companhiasLivres = COMPANHIAS.map((c) => c.id).filter((c) => !jogadores.some((j) => j.companhia === c));
  jogadores.forEach((dj, i) => {
    const companhia = dj.companhia || companhiasLivres.shift();
    const j = {
      id: dj.id, nome: dj.nome, companhia, bot: !!dj.bot,
      dinheiro: INICIO.dinheiro, divida: 0, prestigio: 0,
      influencia: Object.fromEntries(Object.keys(PORTOS).map((p) => [p, 0])),
      entrepostos: [], armazens: {}, licencas: [], cartas: [], missao: missoes[i % missoes.length],
      pistas: 0, artefactos: [], descobertas: [], segredosVistos: [],
      stats: { contratosPortos: [], contratos: 0, clandestinas: 0, acordos: 0, vitorias: [], rotasCarga: [], primeiraVitoria: false, entrepostoContrato: [] },
      efeitos: {}, cartaUsada: false, acordosRonda: 0, pronto: false, registo: [], intel: [],
    };
    for (let k = 0; k < INICIO.cartas; k++) comprarCarta(s, j);
    if (EQUILIBRIO.sombrasComCarta && j.missao === 'sombras' && !j.cartas.includes('contrabandista')) j.cartas.push('contrabandista');
    s.jogadores.push(j);
    criarNavio(s, j.id, portosIniciais[i % portosIniciais.length]);
  });
  s.prioridade = Math.floor(rnd(s) * n);
  return s;
}

function criarNavio(s, dono, porto) {
  const j = jog(s, dono);
  const num = naviosDe(s, dono).length + 1;
  const n = {
    id: 'n' + s.seqId++, dono, tipo: j.companhia, nome: num === 1 ? 'Escuna' : 'Escuna II', porto,
    casco: INICIO.casco, cascoMax: INICIO.casco, artilharia: INICIO.artilharia, manobra: INICIO.manobra,
    tripulacao: INICIO.tripulacao, capacidade: INICIO.carga, carga: {}, incapacitado: 0, origem: porto, rota: null,
  };
  s.navios.push(n); return n;
}

function comprarCarta(s, j) {
  if (!s.baralhoCartas.length) { s.baralhoCartas = baralhar(s, s.descarte); s.descarte = []; }
  const c = s.baralhoCartas.shift(); if (c) j.cartas.push(c); return c;
}

// ---------- fase 1: acontecimento e mercado ----------
export function iniciarRonda(s) {
  s.ronda += 1; s.fase = 'acontecimento';
  s.ordens = {}; s.combates = []; s.pactos = []; s.movimentos = []; s.resumo = null;
  for (const j of s.jogadores) { j.efeitos = {}; j.cartaUsada = false; j.acordosRonda = 0; j.pronto = false; j.intel = []; j.descontoUsado = {}; }
  for (const a of s.acordos) if (a.estado === 'pendente') a.estado = 'expirado';
  // acontecimento
  if (!s.baralhoAcontecimentos.length) s.baralhoAcontecimentos = baralhar(s, ACONTECIMENTOS.map((a) => a.id));
  const proximo = s.baralhoAcontecimentos.shift();
  const base = ACONTECIMENTOS.find((a) => a.id === proximo);
  const ac = { id: base.id, tipo: base.tipo, arte: base.arte };
  const porto = escolher(s, Object.keys(PORTOS));
  const rota = escolher(s, ROTAS);
  const merc = escolher(s, Object.keys(MERCADORIAS).filter((m) => Object.values(PORTOS).some((p) => p.procura.includes(m))));
  if (['furacao', 'festa', 'patrulha', 'feira'].includes(base.tipo)) ac.porto = porto;
  if (base.tipo === 'tempestade') ac.rota = rotaId(...rota);
  if (base.tipo === 'escassez') ac.merc = merc;
  const fill = (t) => t.replace(/\{porto\}/g, nomeP(ac.porto)).replace(/\{rota\}/g, ac.rota ? ac.rota.split('-').map(nomeP).join(' ↔ ') : '').replace(/\{merc\}/g, ac.merc ? nomeM(ac.merc) : '');
  ac.nome = fill(base.nome); ac.desc = fill(base.desc);
  s.acontecimento = ac;
  // mercado: produção e recuperação da procura
  const extra = ac.tipo === 'colheita' ? 2 : 0;
  for (const p in PORTOS) {
    const m = s.mercado[p];
    if (s.ronda > 1 || extra) m.stock = Math.min(MERCADO.stockMax + extra, m.stock + (s.ronda > 1 ? MERCADO.producao : 0) + extra);
    m.vendido = {};
  }
  // navios incapacitados recuperam ao fim de uma ronda
  for (const n of s.navios) if (n.incapacitado > 0 && s.ronda - n.incapacitado >= 2) { n.incapacitado = 0; n.casco = Math.max(1, n.casco); }
  registar(s, `Ronda ${s.ronda}: ${ac.nome}. ${ac.desc}`, null, 'acontecimento');
  return s;
}

export function abrirNegociacao(s) { s.fase = 'negociacao'; for (const j of s.jogadores) j.pronto = false; }
export function abrirPlaneamento(s) { s.fase = 'planeamento'; for (const j of s.jogadores) j.pronto = false; }

// ---------- preços ----------
export function precoVenda(s, porto, merc) {
  let p = MERCADORIAS[merc].procura;
  const ac = s.acontecimento || {};
  if (ac.tipo === 'festa' && ac.porto === porto) p += 1;
  if (ac.tipo === 'escassez' && ac.merc === merc) p += 2;
  return p;
}
export const limiteProcura = (s, porto) => (s.acontecimento?.tipo === 'feira' && s.acontecimento.porto === porto ? 6 : MERCADO.procuraPorRonda);
export const procuraRestante = (s, porto, merc) => (PORTOS[porto].procura.includes(merc) ? limiteProcura(s, porto) - (s.mercado[porto].vendido[merc] || 0) : 0);

// ---------- negociação: acordos registados ----------
// oferta: { para, dar: {moedas, carga:{m:q}, licenca}, receber: {moedas, carga:{m:q}}, pacto }
export function proporAcordo(s, de, oferta) {
  if (!['negociacao', 'planeamento'].includes(s.fase)) throw new Error('Os acordos registados só se fazem na negociação ou no planeamento.');
  const para = jog(s, oferta.para); if (!para || para.id === de) throw new Error('Escolhe outro jogador.');
  const limpo = (x = {}) => ({ moedas: Math.max(0, Math.floor(+x.moedas || 0)), carga: Object.fromEntries(Object.entries(x.carga || {}).filter(([m, q]) => MERCADORIAS[m] && q > 0).map(([m, q]) => [m, Math.floor(q)])), licenca: x.licenca && PORTOS[x.licenca] ? x.licenca : null });
  const a = { id: 'a' + s.seqId++, ronda: s.ronda, de, para: para.id, dar: limpo(oferta.dar), receber: limpo(oferta.receber), pacto: !!oferta.pacto, estado: 'pendente', texto: oferta.texto?.slice(0, 140) || '' };
  if (a.receber.licenca) a.receber.licenca = null;
  if (!a.pacto && !a.dar.moedas && !a.receber.moedas && !somaCarga(a.dar.carga) && !somaCarga(a.receber.carga) && !a.dar.licenca) throw new Error('O acordo está vazio.');
  verificarRecursosAcordo(s, de, a.dar);
  s.acordos.push(a);
  return a;
}

function limiteAcordos(j) { return 1 + (j.efeitos.mensageiro || 0); }

function verificarRecursosAcordo(s, quem, lado) {
  const j = jog(s, quem);
  if (lado.moedas > j.dinheiro) throw new Error(`${j.nome} não tem ${lado.moedas} moedas.`);
  for (const [m, q] of Object.entries(lado.carga)) {
    const tem = naviosDe(s, quem).reduce((a, n) => a + (n.carga[m] || 0), 0);
    if (tem < q) throw new Error(`${j.nome} não tem ${q} ${nomeM(m)} a bordo.`);
  }
  if (lado.licenca && j.influencia[lado.licenca] < 2) throw new Error(`Para conceder uma licença em ${nomeP(lado.licenca)} é preciso influência 2.`);
}

function transferirCarga(s, de, para, carga) {
  for (const [m, q0] of Object.entries(carga)) {
    let q = q0;
    // procura um par de navios no mesmo porto
    const nd = naviosDe(s, de).filter((n) => (n.carga[m] || 0) > 0);
    for (const a of nd) {
      const b = naviosDe(s, para).find((x) => x.porto === a.porto && somaCarga(x.carga) < x.capacidade);
      if (!b) continue;
      const t = Math.min(q, a.carga[m], b.capacidade - somaCarga(b.carga));
      a.carga[m] -= t; if (!a.carga[m]) delete a.carga[m];
      b.carga[m] = (b.carga[m] || 0) + t; q -= t; if (!q) break;
    }
    if (q > 0) return false;
  }
  return true;
}

function podeTransferir(s, de, para, carga) {
  // simulação numa cópia
  const copia = JSON.parse(JSON.stringify({ navios: s.navios, jogadores: [] }));
  return transferirCarga({ ...s, navios: copia.navios }, de, para, carga);
}

export function responderAcordo(s, quem, id, aceitar) {
  const a = s.acordos.find((x) => x.id === id);
  if (!a || a.estado !== 'pendente') throw new Error('Este acordo já não está disponível.');
  if (quem !== a.para && !(quem === a.de && !aceitar)) throw new Error('Não és o destinatário deste acordo.');
  if (!aceitar) { a.estado = quem === a.de ? 'cancelado' : 'recusado'; registar(s, `${nomeJ(s, a.para)} recusou o acordo de ${nomeJ(s, a.de)}.`, a.de); return a; }
  const jd = jog(s, a.de), jp = jog(s, a.para);
  if (jd.acordosRonda >= limiteAcordos(jd)) throw new Error(`${jd.nome} já usou os acordos registados desta ronda.`);
  if (jp.acordosRonda >= limiteAcordos(jp)) throw new Error('Já usaste os acordos registados desta ronda (o Mensageiro dá mais um).');
  verificarRecursosAcordo(s, a.de, a.dar); verificarRecursosAcordo(s, a.para, a.receber);
  if (somaCarga(a.dar.carga) && !podeTransferir(s, a.de, a.para, a.dar.carga)) throw new Error('Para trocar carga, os dois precisam de navios no mesmo porto e espaço no porão.');
  if (somaCarga(a.receber.carga) && !podeTransferir(s, a.para, a.de, a.receber.carga)) throw new Error('Para trocar carga, os dois precisam de navios no mesmo porto e espaço no porão.');
  jd.dinheiro -= a.dar.moedas; jp.dinheiro += a.dar.moedas;
  jp.dinheiro -= a.receber.moedas; jd.dinheiro += a.receber.moedas;
  transferirCarga(s, a.de, a.para, a.dar.carga); transferirCarga(s, a.para, a.de, a.receber.carga);
  if (a.dar.licenca && !jp.licencas.includes(a.dar.licenca)) jp.licencas.push(a.dar.licenca);
  if (a.pacto) s.pactos.push([a.de, a.para]);
  jd.acordosRonda++; jp.acordosRonda++; jd.stats.acordos++; jp.stats.acordos++;
  a.estado = 'aceite';
  registar(s, `Acordo registado entre ${jd.nome} e ${jp.nome}${a.pacto ? ' (pacto de não agressão)' : ''}.`, null, 'acordo');
  return a;
}

// ---------- cartas de intriga ----------
export function jogarCarta(s, quem, carta, alvo = null) {
  const j = jog(s, quem); const def = CARTAS[carta];
  if (!def || !j.cartas.includes(carta)) throw new Error('Não tens essa carta.');
  if (j.cartaUsada) throw new Error('Só podes jogar uma carta de intriga por ronda.');
  const fases = def.fase === 'negociacao' ? ['negociacao'] : ['negociacao', 'planeamento'];
  if (!fases.includes(s.fase)) throw new Error(`${def.nome} joga-se na fase de ${def.fase === 'negociacao' ? 'negociação' : 'negociação ou planeamento'}.`);
  let msg = '';
  switch (carta) {
    case 'informador': {
      const t = jog(s, alvo); if (!t || t.id === quem) throw new Error('Escolhe um rival.');
      j.efeitos.informador = [...(j.efeitos.informador || []), t.id]; msg = `Quando o planeamento terminar, verás as ordens de ${t.nome}.`; break;
    }
    case 'vento': {
      const n = navio(s, alvo); if (!n || n.dono !== quem) throw new Error('Escolhe um dos teus navios.');
      j.efeitos.vento = [...(j.efeitos.vento || []), n.id]; msg = `${n.nome} ignora o mau tempo nesta ronda.`; break;
    }
    case 'contrabandista': j.efeitos.contrabandista = 1; msg = 'Uma venda desta ronda pode ser clandestina.'; break;
    case 'reparacao': {
      const n = navio(s, alvo); if (!n || n.dono !== quem) throw new Error('Escolhe um dos teus navios.');
      if (n.casco >= n.cascoMax) throw new Error('Esse navio não precisa de reparação.');
      n.casco += 1; msg = `${n.nome} recuperou 1 ponto de casco.`; break;
    }
    case 'mensageiro': j.efeitos.mensageiro = (j.efeitos.mensageiro || 0) + 1; msg = 'Podes fazer mais um acordo registado nesta ronda.'; break;
    case 'bandeira': j.efeitos.bandeira = true; msg = 'As tuas interceções desta ronda ficam anónimas.'; break;
    case 'contacto': j.efeitos.contacto = true; msg = 'Influenciar custa menos 1 moeda nesta ronda.'; break;
    case 'cartanautica': {
      const livres = Object.keys(DESCOBERTAS).filter((d) => !s.descobertas[d].exploradaPor);
      const misterios = livres.filter((d) => DESCOBERTAS[d].misterio);
      const d = (alvo && livres.includes(alvo)) ? alvo : (misterios[0] || livres[0]);
      j.pistas += 1;
      if (d) { if (!j.segredosVistos.includes(d)) j.segredosVistos.push(d); msg = `Pista obtida. ${DESCOBERTAS[d].nome} (${nomeP(DESCOBERTAS[d].porto)}): ${DESCOBERTAS[d].desc}.`; }
      else msg = 'Pista obtida. Todos os locais já foram explorados.';
      break;
    }
    default: throw new Error('Carta desconhecida.');
  }
  j.cartas.splice(j.cartas.indexOf(carta), 1); s.descarte.push(carta); j.cartaUsada = true;
  registar(s, `Jogaste ${def.nome}. ${msg}`, quem, 'carta');
  return msg;
}

// ---------- fase 3: planeamento ----------
// ordens: { movimentos: {navioId: porto}, acoes: [acao, acao], armazem: [{navio, depositar:{}, levantar:{}}] }
export function submeterOrdens(s, quem, ordens) {
  if (s.fase !== 'planeamento') throw new Error('Não é a fase de planeamento.');
  const mov = {};
  for (const n of naviosDe(s, quem)) {
    const d = ordens?.movimentos?.[n.id];
    if (!d || d === n.porto || n.incapacitado) { mov[n.id] = n.porto; continue; }
    if (!VIZINHOS[n.porto].includes(d)) throw new Error(`${nomeP(d)} não está ligado a ${nomeP(n.porto)}.`);
    mov[n.id] = d;
  }
  const acoes = (ordens?.acoes || []).filter(Boolean).slice(0, 2).map((a) => ({ ...a }));
  s.ordens[quem] = { movimentos: mov, acoes, armazem: (ordens?.armazem || []).slice(0, 4) };
  jog(s, quem).pronto = true;
  return s.ordens[quem];
}

export function ordemPrioridade(s) {
  const n = s.jogadores.length; return Array.from({ length: n }, (_, i) => s.jogadores[(s.prioridade + i) % n].id);
}

// ---------- fase 4: movimento ----------
export function fecharPlaneamento(s) {
  for (const j of s.jogadores) if (!s.ordens[j.id]) s.ordens[j.id] = { movimentos: {}, acoes: [], armazem: [] };
  // Informador
  for (const j of s.jogadores) for (const alvo of j.efeitos.informador || []) {
    const o = s.ordens[alvo]; const t = jog(s, alvo);
    const txt = o.acoes.map((a) => descreverAcao(s, a)).join(' · ') || 'sem ações';
    const movs = Object.entries(o.movimentos).map(([nid, p]) => `${navio(s, nid).nome} → ${nomeP(p)}`).join(', ');
    j.intel.push({ tipo: 'informador', alvo, texto: `${t.nome}: ${movs}. Ações: ${txt}.` });
    registar(s, `Informador: ${t.nome} planeou ${movs}. Ações: ${txt}.`, j.id, 'intel');
  }
  s.fase = 'movimento'; s.movimentos = [];
  const ac = s.acontecimento || {};
  for (const n of s.navios) {
    const dest = s.ordens[n.dono]?.movimentos?.[n.id] ?? n.porto;
    n.origem = n.porto; n.rota = null;
    if (dest !== n.porto && !n.incapacitado) {
      n.rota = rotaId(n.porto, dest);
      if (somaCarga(n.carga) > 0) { const st = jog(s, n.dono).stats; if (!st.rotasCarga.includes(n.rota)) st.rotasCarga.push(n.rota); }
      n.porto = dest;
    }
    const protegido = (jog(s, n.dono).efeitos.vento || []).includes(n.id);
    let dano = 0;
    if (ac.tipo === 'tempestade' && n.rota === ac.rota) dano = 1;
    if (ac.tipo === 'furacao' && n.rota && n.porto === ac.porto) dano = 1;
    if (dano && !protegido) { n.casco = Math.max(0, n.casco - dano); registar(s, `${nomeJ(s, n.dono)}: ${n.nome} sofreu ${dano} dano com o mau tempo.`, null, 'perigo'); if (n.casco === 0) incapacitar(s, n, null); }
    else if (dano && protegido) registar(s, `${nomeJ(s, n.dono)}: Vento Favorável protegeu ${n.nome} do mau tempo.`, n.dono, 'carta');
    s.movimentos.push({ navio: n.id, dono: n.dono, de: n.origem, para: n.porto });
  }
  // combates declarados
  for (const quem of ordemPrioridade(s)) {
    s.ordens[quem].acoes.forEach((a, slot) => {
      if (a.tipo !== 'atacar') return;
      const atac = navio(s, a.navio), alvo = navio(s, a.alvoNavio);
      const falha = validarAtaque(s, quem, atac, alvo);
      a.resolvida = true;
      if (falha) { a.resultado = 'falhou: ' + falha; registar(s, `Ataque falhou: ${falha}`, quem, 'falha'); return; }
      a.ok = true; a.resultado = 'Interceção declarada.';
      s.combates.push({ id: 'c' + s.seqId++, atacante: quem, navioA: atac.id, defensor: alvo.dono, navioD: alvo.id, local: atac.porto === alvo.porto ? atac.porto : atac.rota, anonimo: !!jog(s, quem).efeitos.bandeira, escolhas: {}, slot, resultado: null });
    });
  }
  return s;
}

function validarAtaque(s, quem, atac, alvo) {
  if (!atac || atac.dono !== quem) return 'navio inválido.';
  if (!alvo || alvo.dono === quem) return 'alvo inválido.';
  if (atac.incapacitado || atac.casco <= 0) return 'o teu navio está incapacitado.';
  if (alvo.incapacitado) return 'o alvo já está incapacitado.';
  if (s.pactos.some(([a, b]) => (a === quem && b === alvo.dono) || (b === quem && a === alvo.dono))) return `há um pacto de não agressão com ${nomeJ(s, alvo.dono)}.`;
  const ac = s.acontecimento || {};
  const mesmoPorto = atac.porto === alvo.porto;
  const mesmaRota = atac.rota && atac.rota === alvo.rota && ac.tipo !== 'nevoeiro';
  if (!mesmoPorto && !mesmaRota) return 'o alvo não terminou o movimento no mesmo porto nem na mesma rota.';
  if (mesmoPorto && ac.tipo === 'patrulha' && ac.porto === atac.porto && !mesmaRota) return `a patrulha real vigia ${nomeP(atac.porto)}.`;
  return null;
}

export function precisaCombate(s) { return s.combates.some((c) => !c.resultado); }
export function abrirCombate(s) { s.fase = 'combate'; for (const j of s.jogadores) j.pronto = !s.combates.some((c) => c.atacante === j.id || c.defensor === j.id); }

export function escolherManobra(s, quem, combateId, manobra) {
  if (s.fase !== 'combate') throw new Error('Não há combate a decorrer.');
  const c = s.combates.find((x) => x.id === combateId);
  if (!c || (c.atacante !== quem && c.defensor !== quem)) throw new Error('Não participas neste combate.');
  if (!MANOBRAS[manobra]) throw new Error('Manobra desconhecida.');
  c.escolhas[quem === c.atacante ? 'a' : 'd'] = manobra;
  const j = jog(s, quem);
  j.pronto = s.combates.filter((x) => x.atacante === quem || x.defensor === quem).every((x) => x.escolhas[x.atacante === quem ? 'a' : 'd']);
}

// ---------- combate ----------
function dano(s, n, q, fonte) {
  if (q <= 0) return 0;
  n.casco = Math.max(0, n.casco - q); return q;
}

function capturar(s, de, para, max) {
  let feitas = [];
  for (let i = 0; i < max; i++) {
    if (somaCarga(para.carga) >= para.capacidade) break;
    const ms = Object.keys(de.carga).filter((m) => de.carga[m] > 0).sort((a, b) => MERCADORIAS[b].procura - MERCADORIAS[a].procura);
    if (!ms.length) break;
    const m = ms[0]; de.carga[m]--; if (!de.carga[m]) delete de.carga[m]; para.carga[m] = (para.carga[m] || 0) + 1; feitas.push(m);
  }
  return feitas;
}

function portoSeguro(s, n) {
  const j = jog(s, n.dono); const d = distancias(n.porto);
  const seguros = Object.keys(PORTOS).filter((p) => j.entrepostos.includes(p) || j.influencia[p] > 0);
  if (!seguros.length) return n.porto;
  return seguros.sort((a, b) => d[a] - d[b] || a.localeCompare(b))[0];
}

function incapacitar(s, n, vencedorNavio) {
  n.incapacitado = s.ronda; const j = jog(s, n.dono);
  const destino = portoSeguro(s, n);
  if (destino !== n.porto) s.movimentos.push({ navio: n.id, dono: n.dono, de: n.porto, para: destino, recuo: true });
  n.porto = destino; n.casco = 1;
  if (j.dinheiro >= CUSTOS.recuperacao) j.dinheiro -= CUSTOS.recuperacao; else { j.divida += CUSTOS.recuperacao - j.dinheiro; j.dinheiro = 0; }
  registar(s, `${j.nome}: ${n.nome} ficou incapacitado e regressou a ${nomeP(destino)} (custo de recuperação ${CUSTOS.recuperacao}).`, null, 'perigo');
}

export function resolverCombate(s, c) {
  const A = navio(s, c.navioA), D = navio(s, c.navioD);
  const ja = jog(s, c.atacante), jd = jog(s, c.defensor);
  const ma = c.escolhas.a || 'bombardear', md = c.escolhas.d || 'manobrar';
  c.escolhas.a = ma; c.escolhas.d = md;
  if (A.incapacitado || D.incapacitado) { c.resultado = { texto: 'O confronto não aconteceu: um dos navios já estava incapacitado.', vencedor: null }; return c; }
  const bonusA = A.artilharia > D.artilharia ? 1 : 0, bonusD = D.artilharia > A.artilharia ? 1 : 0;
  let dA = 0, dD = 0, texto = '', vencedor = null, captura = [];
  const k = ma + '/' + md;
  switch (k) {
    case 'bombardear/bombardear': dA = 1 + bonusD; dD = 1 + bonusA; texto = 'Troca de bordadas: ambos sofrem danos.'; break;
    case 'bombardear/manobrar': texto = 'O defensor manobrou e o bombardeamento falhou.'; break;
    case 'bombardear/abordar': dD = 2 + bonusA; texto = 'O defensor tentou abordar e foi apanhado pelos canhões.'; break;
    case 'bombardear/retirar': dD = 1 + bonusA; texto = 'O defensor fugiu, mas sofreu um tiro.'; break;
    case 'manobrar/bombardear': texto = 'O atacante manobrou e evitou os canhões.'; break;
    case 'manobrar/manobrar': texto = 'Os dois navios manobraram sem efeito.'; break;
    case 'manobrar/abordar': texto = 'O atacante evitou a abordagem.'; break;
    case 'manobrar/retirar': texto = 'Os navios separaram-se.'; break;
    case 'abordar/bombardear': dA = 2 + bonusD; texto = 'A abordagem foi recebida a tiro: o atacante sofre 2 danos.'; break;
    case 'abordar/manobrar': texto = 'O defensor esquivou-se e a abordagem falhou.'; break;
    case 'abordar/abordar': {
      if (A.tripulacao > D.tripulacao) { captura = capturar(s, D, A, 2); vencedor = 'a'; texto = 'Combate corpo a corpo: a tripulação atacante venceu.'; }
      else if (D.tripulacao > A.tripulacao) { dA = 1; vencedor = 'd'; texto = 'Combate corpo a corpo: a tripulação defensora repeliu a abordagem.'; }
      else texto = 'Combate corpo a corpo equilibrado: ninguém cede.';
      break;
    }
    case 'abordar/retirar': texto = 'O defensor escapou antes da abordagem.'; break;
    case 'retirar/bombardear': dA = 1 + bonusD; texto = 'O atacante retirou-se debaixo de fogo.'; break;
    default: texto = 'O atacante desistiu e os navios separaram-se.';
  }
  dano(s, A, dA); dano(s, D, dD);
  if (!vencedor) { if (dD > 0 && dA === 0) vencedor = 'a'; else if (dA > 0 && dD === 0) vencedor = 'd'; }
  if (D.casco === 0 && A.casco > 0) { captura.push(...capturar(s, D, A, 1)); vencedor = 'a'; }
  if (A.casco === 0 && D.casco > 0) { captura.push(...capturar(s, A, D, 1)); vencedor = 'd'; }
  if (vencedor) {
    const jv = vencedor === 'a' ? ja : jd, jp = vencedor === 'a' ? jd : ja;
    if (!jv.stats.vitorias.includes(jp.id)) jv.stats.vitorias.push(jp.id);
    if (!jv.stats.primeiraVitoria) { jv.stats.primeiraVitoria = true; jv.prestigio += 1; texto += ` Primeira vitória naval de ${jv.nome}: +1 prestígio.`; }
  }
  if (captura.length) texto += ` Capturou: ${captura.map(nomeM).join(', ')}.`;
  const nomeAtac = c.anonimo ? 'Um navio sem bandeira' : ja.nome;
  c.resultado = { texto, vencedor: vencedor === 'a' ? ja.id : vencedor === 'd' ? jd.id : null, danoA: dA, danoD: dD, manobraA: ma, manobraD: md, captura };
  registar(s, `Combate: ${nomeAtac} (${MANOBRAS[ma].nome}) contra ${jd.nome} (${MANOBRAS[md].nome}). ${texto}${c.anonimo ? ` O atacante era ${ja.nome}.` : ''}`, null, 'combate');
  if (D.casco === 0) incapacitar(s, D); if (A.casco === 0) incapacitar(s, A);
  const ordem = s.ordens[c.atacante]?.acoes?.[c.slot];
  if (ordem) ordem.resultado = `Combate contra ${jd.nome}: ${texto}`;
  return c;
}

// ---------- fase 5: resolução ----------
const ESTAGIOS = [['contrato'], ['vender', 'comprar'], ['__armazem'], ['explorar'], ['influenciar', 'investir'], ['reparar', 'recrutar'], ['espiar']];

export function resolver(s) {
  for (const c of s.combates) if (!c.resultado) resolverCombate(s, c);
  s.fase = 'resolucao';
  const ordem = ordemPrioridade(s);
  s._primeiroContrato = false;
  for (const est of ESTAGIOS) {
    if (est[0] === '__armazem') { for (const q of ordem) for (const t of s.ordens[q].armazem || []) executarArmazem(s, q, t); continue; }
    for (const slot of [0, 1]) for (const quem of ordem) {
      const a = s.ordens[quem].acoes[slot];
      if (!a || a.resolvida || !est.includes(a.tipo)) continue;
      a.resolvida = true;
      try { a.resultado = executarAcao(s, quem, a); a.ok = true; registar(s, a.resultado, quem, 'acao'); }
      catch (e) { a.resultado = 'Falhou: ' + e.message; a.ok = false; registar(s, `${descreverAcao(s, a)} falhou: ${e.message}`, quem, 'falha'); }
    }
  }
  // ações não reconhecidas
  for (const q of ordem) for (const a of s.ordens[q].acoes) if (!a.resolvida) { a.resolvida = true; a.ok = false; a.resultado = 'Falhou: ação inválida.'; }
  s.resumo = resumoRonda(s);
  for (const j of s.jogadores) j.pronto = j.bot;
  return s;
}

function navioNoPorto(s, quem, id) {
  const n = navio(s, id);
  if (!n || n.dono !== quem) throw new Error('navio inválido.');
  if (n.incapacitado) throw new Error(`${n.nome} está incapacitado.`);
  return n;
}

function pagar(j, v) { if (j.dinheiro < v) throw new Error(`faltam moedas (precisas de ${v}).`); j.dinheiro -= v; }

function executarAcao(s, quem, a) {
  const j = jog(s, quem);
  switch (a.tipo) {
    case 'comprar': {
      const n = navioNoPorto(s, quem, a.navio); const p = n.porto; const m = a.merc;
      if (PORTOS[p].produz !== m) throw new Error(`${nomeP(p)} não produz ${nomeM(m)}.`);
      const preco = MERCADORIAS[m].origem;
      let q = Math.min(Math.max(1, Math.floor(a.qtd || 3)), 3, s.mercado[p].stock, n.capacidade - somaCarga(n.carga));
      if (q <= 0) throw new Error(s.mercado[p].stock <= 0 ? 'o porto esgotou o stock.' : 'o porão está cheio.');
      const temDesconto = j.entrepostos.includes(p) && !j.descontoUsado[p];
      const custo = (qq) => Math.max(qq, qq * preco - (temDesconto ? 1 : 0));
      while (q > 0 && custo(q) > j.dinheiro) q--;
      if (q <= 0) throw new Error(`faltam moedas (cada unidade custa ${preco}).`);
      const total = custo(q); j.dinheiro -= total; if (temDesconto) j.descontoUsado[p] = true;
      s.mercado[p].stock -= q; n.carga[m] = (n.carga[m] || 0) + q;
      return `Compraste ${q} ${nomeM(m)} em ${nomeP(p)} por ${total} moedas${temDesconto ? ' (desconto do entreposto)' : ''}.`;
    }
    case 'vender': {
      const n = navioNoPorto(s, quem, a.navio); const p = n.porto; const m = a.merc;
      const tem = n.carga[m] || 0; if (!tem) throw new Error(`${n.nome} não leva ${nomeM(m)}.`);
      let clandestina = false;
      let cap = procuraRestante(s, p, m);
      if (!PORTOS[p].procura.includes(m) || (a.clandestina && j.efeitos.contrabandista)) {
        if (j.efeitos.contrabandista && PORTOS[p].produz !== m) { clandestina = true; cap = 3; }
        else throw new Error(`${nomeP(p)} não procura ${nomeM(m)}.`);
      }
      const q = Math.min(Math.max(1, Math.floor(a.qtd || 3)), 3, tem, cap);
      if (q <= 0) throw new Error(`a procura de ${nomeM(m)} em ${nomeP(p)} esgotou nesta ronda.`);
      const preco = clandestina ? MERCADORIAS[m].procura : precoVenda(s, p, m);
      n.carga[m] -= q; if (!n.carga[m]) delete n.carga[m];
      if (!clandestina) s.mercado[p].vendido[m] = (s.mercado[p].vendido[m] || 0) + q;
      else { j.efeitos.contrabandista = 0; j.stats.clandestinas++; }
      receber(j, q * preco);
      return `Vendeste ${q} ${nomeM(m)} em ${nomeP(p)} por ${q * preco} moedas${clandestina ? ' (venda clandestina)' : ''}.`;
    }
    case 'investir': {
      const n = navioNoPorto(s, quem, a.navio); const p = n.porto;
      if (j.entrepostos.includes(p)) throw new Error(`já tens um entreposto em ${nomeP(p)}.`);
      if (j.entrepostos.length >= LIMITES.entrepostos) throw new Error('já tens dois entrepostos.');
      if (j.influencia[p] < 1 && !j.licencas.includes(p)) throw new Error(`precisas de 1 influência ou de uma licença em ${nomeP(p)}.`);
      pagar(j, CUSTOS.entreposto); j.entrepostos.push(p); j.armazens[p] = {};
      return `Construíste um entreposto em ${nomeP(p)}.`;
    }
    case 'explorar': {
      const n = navioNoPorto(s, quem, a.navio); const d = DESCOBERTAS[a.local];
      if (!d) throw new Error('local desconhecido.');
      if (d.porto !== n.porto) throw new Error(`${d.nome} fica em ${nomeP(d.porto)}.`);
      if (s.descobertas[a.local].exploradaPor) throw new Error(`${d.nome} já foi explorado.`);
      const r = d.requisito;
      if (r.pista && j.pistas < r.pista) throw new Error('precisas de uma pista.');
      if (r.mercadoria && !(n.carga[r.mercadoria] > 0)) throw new Error(`precisas de levar 1 ${nomeM(r.mercadoria)}.`);
      if (r.moedas) pagar(j, r.moedas);
      if (r.mercadoria) { n.carga[r.mercadoria]--; if (!n.carga[r.mercadoria]) delete n.carga[r.mercadoria]; }
      if (r.pista) j.pistas -= r.pista;
      s.descobertas[a.local].exploradaPor = quem; j.descobertas.push(a.local);
      const rec = d.recompensa; const ganhos = [];
      if (rec.moedas) { receber(j, rec.moedas); ganhos.push(`${rec.moedas} moedas`); }
      if (rec.carta) for (let i = 0; i < rec.carta; i++) { const c = comprarCarta(s, j); if (c) ganhos.push(`carta ${CARTAS[c].nome}`); }
      if (rec.pista) { j.pistas += rec.pista; ganhos.push('1 pista'); }
      if (rec.prestigio) { j.prestigio += rec.prestigio; ganhos.push(`${rec.prestigio} prestígio`); }
      if (rec.artefacto) { j.artefactos.push(rec.artefacto); ganhos.push(`artefacto ${rec.artefacto}`); }
      if (rec.carga) for (const [m, q] of Object.entries(rec.carga)) { const t = Math.min(q, n.capacidade - somaCarga(n.carga)); if (t > 0) { n.carga[m] = (n.carga[m] || 0) + t; ganhos.push(`${t} ${nomeM(m)}`); } }
      registar(s, `${j.nome} explorou ${d.nome}.`, null, 'descoberta');
      return `Exploraste ${d.nome}: ${ganhos.join(', ')}.`;
    }
    case 'influenciar': {
      const n = navioNoPorto(s, quem, a.navio); const p = n.porto;
      if (j.influencia[p] >= LIMITES.influencia) throw new Error(`já tens influência máxima em ${nomeP(p)}.`);
      const custo = Math.max(0, CUSTOS.influenciar + EQUILIBRIO.influenciaProgressiva * j.influencia[p] - (j.efeitos.contacto ? 1 : 0));
      pagar(j, custo); j.influencia[p] += 1;
      return `Influência em ${nomeP(p)} sobe para ${j.influencia[p]} (${custo} moedas).`;
    }
    case 'espiar': {
      const t = jog(s, a.alvo); if (!t || t.id === quem) throw new Error('alvo inválido.');
      pagar(j, CUSTOS.espiar);
      const carga = naviosDe(s, t.id).map((n) => `${n.nome} em ${nomeP(n.porto)}: ${Object.entries(n.carga).map(([m, q]) => `${q} ${nomeM(m)}`).join(', ') || 'vazio'}`).join('; ');
      const carta = t.cartas.length ? CARTAS[t.cartas[Math.floor(rnd(s) * t.cartas.length)]].nome : 'nenhuma';
      const txt = `${t.nome} tem ${t.dinheiro} moedas${t.divida ? ` e ${t.divida} de dívida` : ''}, ${t.cartas.length} carta(s) (uma delas: ${carta}). ${carga}.`;
      j.intel.push({ tipo: 'espiar', alvo: t.id, texto: txt });
      return `Espionagem: ${txt}`;
    }
    case 'reparar': {
      const n = navioNoPorto(s, quem, a.navio);
      if (n.casco >= n.cascoMax) throw new Error(`${n.nome} não tem danos.`);
      const custo = n.porto === 'BF' ? 1 : CUSTOS.reparar; pagar(j, custo);
      const antes = n.casco; n.casco = Math.min(n.cascoMax, n.casco + 2);
      return `${n.nome} reparado: casco ${antes} → ${n.casco} (${custo} moedas).`;
    }
    case 'recrutar': {
      const n = navioNoPorto(s, quem, a.navio); const m = a.melhoria; const def = CUSTOS.recrutar[m];
      if (!def) throw new Error('escolhe o que recrutar.');
      const custo = def.custo - (n.porto === 'BF' && m !== 'tripulacao' ? 1 : 0);
      if (m === 'navio' && naviosDe(s, quem).length >= LIMITES.navios) throw new Error('já tens dois navios.');
      if (m === 'artilharia' && n.artilharia >= LIMITES.artilharia) throw new Error('artilharia no máximo.');
      if (m === 'casco' && n.cascoMax >= LIMITES.cascoMax) throw new Error('casco no máximo.');
      if (m === 'tripulacao' && n.tripulacao >= LIMITES.tripulacao) throw new Error('tripulação no máximo.');
      if (m === 'porao' && n.capacidade >= LIMITES.carga) throw new Error('porão no máximo.');
      pagar(j, custo);
      if (m === 'navio') { const nn = criarNavio(s, quem, n.porto); return `Nova escuna (${nn.nome}) em ${nomeP(n.porto)} por ${custo} moedas.`; }
      if (m === 'artilharia') n.artilharia++;
      if (m === 'casco') { n.cascoMax++; n.casco = Math.min(n.cascoMax, n.casco + 1); }
      if (m === 'tripulacao') n.tripulacao++;
      if (m === 'porao') n.capacidade++;
      return `${def.nome} em ${n.nome} por ${custo} moedas.`;
    }
    case 'contrato': {
      const n = navioNoPorto(s, quem, a.navio); const c = CONTRATOS.find((x) => x.id === a.contrato);
      if (!c || !s.contratosVisiveis.includes(c.id)) throw new Error('esse contrato já não está disponível.');
      if (c.porto !== n.porto) throw new Error(`o contrato é para entregar em ${nomeP(c.porto)}.`);
      const arm = j.armazens[n.porto] || {};
      const tem = (n.carga[c.mercadoria] || 0) + (arm[c.mercadoria] || 0);
      if (tem < c.qtd) throw new Error(`precisas de ${c.qtd} ${nomeM(c.mercadoria)}.`);
      let falta = c.qtd; const doNavio = Math.min(falta, n.carga[c.mercadoria] || 0);
      n.carga[c.mercadoria] -= doNavio; if (!n.carga[c.mercadoria]) delete n.carga[c.mercadoria]; falta -= doNavio;
      if (falta) { arm[c.mercadoria] -= falta; if (!arm[c.mercadoria]) delete arm[c.mercadoria]; }
      receber(j, c.moedas); j.prestigio += c.prestigio;
      j.stats.contratos++; if (!j.stats.contratosPortos.includes(c.porto)) j.stats.contratosPortos.push(c.porto);
      const extras = [];
      if (c.prestigio) extras.push(`+${c.prestigio} prestígio`);
      if (j.entrepostos.includes(c.porto) && !j.stats.entrepostoContrato.includes(c.porto)) { j.stats.entrepostoContrato.push(c.porto); j.prestigio += 1; extras.push('+1 prestígio do entreposto'); }
      if (s.acontecimento?.tipo === 'regata' && !s._primeiroContrato) { s._primeiroContrato = true; j.prestigio += 1; extras.push('+1 prestígio da regata'); }
      s.contratosVisiveis = s.contratosVisiveis.filter((x) => x !== c.id);
      s.contratosFeitos.push({ id: c.id, jogador: quem, ronda: s.ronda });
      if (s.baralhoContratos.length) s.contratosVisiveis.push(s.baralhoContratos.shift());
      registar(s, `${j.nome} cumpriu o contrato público de ${c.qtd} ${nomeM(c.mercadoria)} para ${nomeP(c.porto)}.`, null, 'contrato');
      return `Contrato cumprido em ${nomeP(c.porto)}: +${c.moedas} moedas${extras.length ? ', ' + extras.join(', ') : ''}.`;
    }
    default: throw new Error('ação desconhecida.');
  }
}

function receber(j, v) {
  const paga = Math.min(j.divida, v); j.divida -= paga; j.dinheiro += v - paga;
}

function executarArmazem(s, quem, t) {
  const j = jog(s, quem); const n = navio(s, t.navio);
  if (!n || n.dono !== quem || n.incapacitado || !j.entrepostos.includes(n.porto)) return;
  const arm = j.armazens[n.porto] ||= {};
  for (const [m, q0] of Object.entries(t.levantar || {})) {
    const q = Math.min(q0, arm[m] || 0, n.capacidade - somaCarga(n.carga)); if (q <= 0) continue;
    arm[m] -= q; if (!arm[m]) delete arm[m]; n.carga[m] = (n.carga[m] || 0) + q;
    registar(s, `Levantaste ${q} ${nomeM(m)} do entreposto de ${nomeP(n.porto)}.`, quem, 'acao');
  }
  for (const [m, q0] of Object.entries(t.depositar || {})) {
    const q = Math.min(q0, n.carga[m] || 0, LIMITES.armazem - somaCarga(arm)); if (q <= 0) continue;
    n.carga[m] -= q; if (!n.carga[m]) delete n.carga[m]; arm[m] = (arm[m] || 0) + q;
    registar(s, `Guardaste ${q} ${nomeM(m)} no entreposto de ${nomeP(n.porto)}.`, quem, 'acao');
  }
}

export function descreverAcao(s, a) {
  const n = a.navio ? navio(s, a.navio) : null; const onde = n ? '' : '';
  switch (a.tipo) {
    case 'comprar': return `Comprar ${a.qtd || 3} ${nomeM(a.merc)}${onde}`;
    case 'vender': return `Vender ${a.qtd || 3} ${nomeM(a.merc)}${a.clandestina ? ' (clandestina)' : ''}`;
    case 'investir': return 'Construir entreposto';
    case 'explorar': return `Explorar ${DESCOBERTAS[a.local]?.nome ?? ''}`;
    case 'influenciar': return 'Influenciar';
    case 'espiar': return `Espiar ${nomeJ(s, a.alvo)}`;
    case 'atacar': { const t = navio(s, a.alvoNavio); return `Atacar ${t ? nomeJ(s, t.dono) : '?'}`; }
    case 'reparar': return 'Reparar';
    case 'recrutar': return `Recrutar: ${CUSTOS.recrutar[a.melhoria]?.nome ?? ''}`;
    case 'contrato': { const c = CONTRATOS.find((x) => x.id === a.contrato); return c ? `Contrato ${c.qtd} ${nomeM(c.mercadoria)} → ${nomeP(c.porto)}` : 'Contrato'; }
    default: return a.tipo;
  }
}

function resumoRonda(s) {
  return {
    ronda: s.ronda,
    combates: s.combates.map((c) => ({ ...c, atacanteNome: nomeJ(s, c.atacante), defensorNome: nomeJ(s, c.defensor) })),
    acoes: Object.fromEntries(s.jogadores.map((j) => [j.id, (s.ordens[j.id]?.acoes || []).map((a) => ({ texto: descreverAcao(s, a), ok: a.ok, resultado: a.resultado }))])),
  };
}

// ---------- fase 6: fim da ronda ----------
export function fimRonda(s) {
  s.fase = 'fim';
  s.prioridade = (s.prioridade + 1) % s.jogadores.length;
  if (s.ronda >= s.rondasTotal) return terminar(s);
  return iniciarRonda(s);
}

// ---------- pontuação ----------
export function lideres(s) {
  const r = {};
  for (const p in PORTOS) {
    let max = 0, quem = [];
    for (const j of s.jogadores) { const v = j.influencia[p]; if (v > max) { max = v; quem = [j.id]; } else if (v === max && v > 0) quem.push(j.id); }
    r[p] = max >= 1 && quem.length === 1 ? quem[0] : null;
  }
  return r;
}

export function missaoCumprida(s, j) {
  const st = j.stats; const lid = lideres(s);
  const portosLiderados = Object.values(lid).filter((x) => x === j.id).length;
  const portosComInfluencia = Object.values(j.influencia).filter((v) => v >= 1).length;
  switch (j.missao) {
    case 'sombras': return { ok: st.contratosPortos.length >= EQUILIBRIO.sombrasPortos && st.clandestinas >= 1, progresso: `${st.contratosPortos.length}/${EQUILIBRIO.sombrasPortos} portos com contratos · ${Math.min(1, st.clandestinas)}/1 venda clandestina` };
    case 'diplomata': return { ok: portosComInfluencia >= EQUILIBRIO.diplomataPortos && st.acordos >= 1, progresso: `${portosComInfluencia}/${EQUILIBRIO.diplomataPortos} portos com influência · ${Math.min(1, st.acordos)}/1 acordo registado` };
    case 'corsario': { const op = naviosDe(s, j.id).some((n) => !n.incapacitado && n.casco > 0); return { ok: st.vitorias.length >= EQUILIBRIO.corsarioVitorias && op, progresso: `${st.vitorias.length}/${EQUILIBRIO.corsarioVitorias} vitórias contra rivais diferentes · ${op ? 'navio operacional' : 'sem navio operacional'}` }; }
    case 'cartografo': return { ok: j.descobertas.length >= 3 && j.artefactos.length >= 1, progresso: `${j.descobertas.length}/3 descobertas · ${Math.min(1, j.artefactos.length)}/1 artefacto` };
    case 'senhor': return { ok: j.entrepostos.length >= 2 && portosLiderados >= EQUILIBRIO.senhorPortos, progresso: `${j.entrepostos.length}/2 entrepostos · ${portosLiderados}/${EQUILIBRIO.senhorPortos} portos liderados` };
    case 'rotas': return { ok: st.rotasCarga.length >= 4 && st.contratos >= EQUILIBRIO.rotasContratos, progresso: `${st.rotasCarga.length}/4 rotas com carga · ${st.contratos}/${EQUILIBRIO.rotasContratos} contratos` };
  }
  return { ok: false, progresso: '' };
}

export function pontuacao(s, j) {
  const lid = lideres(s);
  const liquido = j.dinheiro - j.divida;
  const m = missaoCumprida(s, j);
  const p = {
    prestigio: Math.min(10, j.prestigio),
    entrepostos: Math.min(4, j.entrepostos.length * 2),
    politica: Math.min(4, Object.values(lid).filter((x) => x === j.id).length),
    missao: m.ok ? 4 : 0,
    dinheiro: Math.max(0, Math.min(4, Math.floor(liquido / EQUILIBRIO.moedasPorPL))),
    descobertas: Math.min(4, j.descobertas.length + (j.artefactos.length ? 1 : 0)),
    contratos: Math.min(4, j.stats.contratos),
  };
  p.total = Object.values(p).reduce((a, b) => a + b, 0);
  return p;
}

export function classificacao(s) {
  const linhas = s.jogadores.map((j) => {
    const p = pontuacao(s, j); const m = missaoCumprida(s, j);
    return { id: j.id, nome: j.nome, companhia: j.companhia, pontos: p, missao: j.missao, missaoOk: m.ok, influenciaTotal: Object.values(j.influencia).reduce((a, b) => a + b, 0), moedas: j.dinheiro - j.divida };
  });
  linhas.sort((a, b) => b.pontos.total - a.pontos.total || (b.missaoOk - a.missaoOk) || b.influenciaTotal - a.influenciaTotal || b.moedas - a.moedas);
  let pos = 1;
  linhas.forEach((l, i) => {
    const prev = linhas[i - 1];
    if (prev && prev.pontos.total === l.pontos.total && prev.missaoOk === l.missaoOk && prev.influenciaTotal === l.influenciaTotal && prev.moedas === l.moedas) l.posicao = prev.posicao;
    else l.posicao = pos; pos++;
  });
  return linhas;
}

function terminar(s) {
  s.fase = 'terminado';
  s.resultado = classificacao(s);
  const venc = s.resultado.filter((l) => l.posicao === 1).map((l) => l.nome);
  registar(s, venc.length > 1 ? `Vitória partilhada: ${venc.join(' e ')}.` : `${venc[0]} vence o Sol das Caraíbas!`, null, 'fim');
  return s;
}

// ---------- vistas ----------
export function vistaPublica(s) {
  const lid = lideres(s);
  return {
    modo: s.modo, ronda: s.ronda, rondasTotal: s.rondasTotal, fase: s.fase, acontecimento: s.acontecimento,
    prioridade: ordemPrioridade(s),
    jogadores: s.jogadores.map((j) => ({
      id: j.id, nome: j.nome, companhia: j.companhia, bot: j.bot, pronto: j.pronto, prestigio: j.prestigio,
      influencia: j.influencia, entrepostos: j.entrepostos, cartas: j.cartas.length, descobertas: j.descobertas.length,
      artefactos: j.artefactos, contratos: j.stats.contratos, navios: naviosDe(s, j.id).length,
      pontosPublicos: Math.min(10, j.prestigio) + Math.min(4, j.entrepostos.length * 2) + Math.min(4, Object.values(lid).filter((x) => x === j.id).length) + Math.min(4, j.stats.contratos) + Math.min(4, j.descobertas.length + (j.artefactos.length ? 1 : 0)),
    })),
    navios: s.navios.map((n) => ({ id: n.id, dono: n.dono, tipo: n.tipo, nome: n.nome, porto: n.porto, origem: n.origem, rota: n.rota, casco: n.casco, cascoMax: n.cascoMax, incapacitado: !!n.incapacitado, carregado: somaCarga(n.carga) > 0 })),
    mercado: Object.fromEntries(Object.keys(PORTOS).map((p) => [p, {
      stock: s.mercado[p].stock,
      procura: Object.fromEntries(PORTOS[p].procura.map((m) => [m, { preco: precoVenda(s, p, m), restante: procuraRestante(s, p, m) }])),
    }])),
    lideres: lid,
    descobertas: Object.fromEntries(Object.entries(s.descobertas).map(([d, v]) => [d, { exploradaPor: v.exploradaPor }])),
    contratos: s.contratosVisiveis.map((id) => CONTRATOS.find((c) => c.id === id)),
    contratosFeitos: s.contratosFeitos,
    movimentos: s.movimentos,
    combates: s.combates.map((c) => ({ id: c.id, atacante: c.anonimo && !c.resultado ? null : c.atacante, defensor: c.defensor, navioA: c.navioA, navioD: c.navioD, local: c.local, resultado: c.resultado, anonimo: c.anonimo })),
    acordosPublicos: s.acordos.filter((a) => a.estado === 'aceite' && a.ronda === s.ronda).map((a) => ({ de: a.de, para: a.para, pacto: a.pacto })),
    registo: s.registo.slice(-40),
    resultado: s.fase === 'terminado' ? s.resultado.map((l) => ({ ...l, missaoNome: MISSOES[l.missao].nome })) : null,
  };
}

export function vistaJogador(s, id) {
  const j = jog(s, id); if (!j) return null;
  const pub = vistaPublica(s);
  return {
    ...pub,
    eu: {
      id: j.id, nome: j.nome, companhia: j.companhia, dinheiro: j.dinheiro, divida: j.divida, prestigio: j.prestigio,
      influencia: j.influencia, entrepostos: j.entrepostos, armazens: j.armazens, licencas: j.licencas, cartas: j.cartas,
      missao: { id: j.missao, ...MISSOES[j.missao], ...missaoCumprida(s, j) }, pistas: j.pistas, artefactos: j.artefactos,
      descobertas: j.descobertas, segredosVistos: j.segredosVistos, efeitos: j.efeitos, cartaUsada: j.cartaUsada,
      acordosRonda: j.acordosRonda, limiteAcordos: limiteAcordos(j), pronto: j.pronto, intel: j.intel,
      registo: j.registo.slice(-40), pontos: pontuacao(s, j), stats: j.stats,
      ordens: s.ordens[id] || null,
    },
    meusNavios: naviosDe(s, id).map((n) => ({ ...n })),
    acordos: s.acordos.filter((a) => (a.de === id || a.para === id) && a.ronda === s.ronda),
    meusCombates: s.combates.filter((c) => c.atacante === id || c.defensor === id).map((c) => ({
      id: c.id, papel: c.atacante === id ? 'atacante' : 'defensor', adversario: c.atacante === id ? c.defensor : (c.anonimo && !c.resultado ? null : c.atacante),
      meuNavio: c.atacante === id ? c.navioA : c.navioD, outroNavio: c.atacante === id ? c.navioD : c.navioA,
      escolha: c.escolhas[c.atacante === id ? 'a' : 'd'] || null, resultado: c.resultado,
    })),
    resumoMeu: s.resumo ? s.resumo.acoes[id] : null,
  };
}

// Estado completo visto por um jogador, com os segredos dos outros apagados. Serve o cliente Godot,
// que desenha o jogo com as mesmas funções de leitura do motor.
export function estadoPara(s, id) {
  const c = JSON.parse(JSON.stringify(s));
  c.rng = 0; c.seed = 0; c.baralhoCartas = []; c.baralhoContratos = []; c.baralhoAcontecimentos = []; c.descarte = [];
  for (const j of c.jogadores) {
    if (j.id === id) continue;
    j.dinheiro = 0; j.divida = 0; j.cartas = j.cartas.map(() => '?'); j.missao = '';
    j.pistas = 0; j.segredosVistos = []; j.registo = []; j.intel = []; j.efeitos = {}; j.armazens = {}; j.licencas = [];
  }
  for (const n of c.navios) if (n.dono !== id) { n.carregado = somaCarga(n.carga) > 0; n.carga = {}; }
  c.ordens = s.ordens[id] ? { [id]: c.ordens[id] } : {};
  c.acordos = c.acordos.filter((a) => a.de === id || a.para === id || a.estado === 'aceite');
  for (const k of c.combates) {
    if (k.resultado) continue;
    const meu = k.atacante === id ? 'a' : k.defensor === id ? 'd' : null;
    k.escolhas = meu && k.escolhas[meu] ? { [meu]: k.escolhas[meu] } : {};
    if (k.anonimo && k.atacante !== id) k.atacante = '';
  }
  c.registo = c.registo.slice(-60);
  if (c.resumo) c.resumo = { ...c.resumo, acoes: c.resumo.acoes[id] ? { [id]: c.resumo.acoes[id] } : {} };
  return c;
}
