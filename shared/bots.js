// Bots heurísticos para testes e simulação. Não fazem batota: usam só a vista do próprio jogador
// (mais a posição pública dos navios), tal como um jogador humano.
import { MERCADORIAS, PORTOS, DESCOBERTAS, CONTRATOS, CUSTOS, LIMITES } from './dados.js';
import { rotaId, EQUILIBRIO } from './dados.js';
import { VIZINHOS, distancias, precoVenda, procuraRestante, jog, naviosDe, navio, lideres, jogarCarta, proporAcordo, responderAcordo } from './motor.js';

const BOT = { comercio: 2, reserva: 8, multa: 6 };
if (typeof process !== 'undefined' && process.env && process.env.BOT) Object.assign(BOT, JSON.parse(process.env.BOT));
const somaCarga = (c) => Object.values(c).reduce((a, b) => a + b, 0);

function rand(bot) { bot.r = (bot.r * 1103515245 + 12345) & 0x7fffffff; return bot.r / 0x7fffffff; }

export function perfilBot(s, id) {
  const j = jog(s, id);
  if (!j._bot) j._bot = { r: (s.seed + id.length * 7919 + id.charCodeAt(id.length - 1) * 31) & 0x7fffffff, agressivo: 0 };
  if (!j._bot.agressivo) j._bot.agressivo = j.missao === 'corsario' ? 0.7 : 0.12;
  return j._bot;
}

// melhor preço de venda de uma mercadoria a <= 'alcance' saltos de 'porto'
function melhorDestino(s, porto, merc, alcance = 2) {
  const d = distancias(porto); let melhor = 0;
  for (const p in PORTOS) if (d[p] >= 1 && d[p] <= alcance && PORTOS[p].procura.includes(merc)) melhor = Math.max(melhor, precoVenda(s, p, merc) - (d[p] - 1) * 0.8);
  return melhor;
}

function valorPL(s) { // valor de 1 PL em moedas, cresce no fim da partida
  return 4 + (s.ronda / s.rondasTotal) * 4;
}

function candidatos(s, j, n, dest, bot, cash) {
  const c = []; const fim = s.rondasTotal - s.ronda; const vpl = valorPL(s);
  const livre = n.capacidade - somaCarga(n.carga);
  // contratos
  for (const id of s.contratosVisiveis) {
    const k = CONTRATOS.find((x) => x.id === id);
    const tem = (n.carga[k.mercadoria] || 0) + ((j.armazens[dest] || {})[k.mercadoria] || 0);
    if (k.porto === dest && tem >= k.qtd) {
      let v = k.moedas + k.prestigio * vpl + (j.stats.contratos < 4 ? vpl : 0);
      if (j.missao === 'rotas' || j.missao === 'sombras') v += 4;
      if (j.missao === 'sombras' && !j.stats.contratosPortos.includes(dest)) v += 5;
      c.push({ v, a: { tipo: 'contrato', navio: n.id, contrato: id }, ganho: k.moedas });
    }
  }
  // vender
  for (const [m, q] of Object.entries(n.carga)) {
    if (PORTOS[dest].procura.includes(m)) {
      const qq = Math.min(q, 3, procuraRestante(s, dest, m));
      // não vender o que é preciso para um contrato aqui perto
      const reservado = s.contratosVisiveis.map((id) => CONTRATOS.find((x) => x.id === id)).some((k) => k.mercadoria === m && q >= k.qtd && distancias(dest)[k.porto] <= 1 && k.porto !== dest);
      if (qq > 0) c.push({ v: qq * precoVenda(s, dest, m) * (reservado ? 0.4 : 1), a: { tipo: 'vender', navio: n.id, merc: m, qtd: qq }, ganho: qq * precoVenda(s, dest, m) });
    } else if (j.cartas.includes('contrabandista') && !j.cartaUsada && PORTOS[dest].produz !== m) {
      const qq = Math.min(q, 3);
      c.push({ v: qq * MERCADORIAS[m].procura * 0.9 + (j.missao === 'sombras' && !j.stats.clandestinas ? 10 : 0), a: { tipo: 'vender', navio: n.id, merc: m, qtd: qq, clandestina: true }, carta: 'contrabandista', ganho: qq * MERCADORIAS[m].procura });
    }
  }
  // comprar
  const prod = PORTOS[dest].produz;
  if (livre > 0 && fim >= 1) {
    const preco = MERCADORIAS[prod].origem;
    const q = Math.min(3, livre, Math.floor(cash / preco), s.mercado[dest].stock);
    const margem = melhorDestino(s, dest, prod) - preco;
    const contratoAlvo = s.contratosVisiveis.map((id) => CONTRATOS.find((x) => x.id === id)).find((k) => k.mercadoria === prod);
    let v = q * margem * (fim >= 2 ? BOT.comercio : 1);
    if (contratoAlvo && q >= Math.min(3, contratoAlvo.qtd)) v = Math.max(v, (contratoAlvo.moedas - contratoAlvo.qtd * preco) * 0.8 + vpl * 0.6);
    if (q > 0 && v > 0) c.push({ v, a: { tipo: 'comprar', navio: n.id, merc: prod, qtd: q }, custo: q * preco });
  }
  // influenciar
  if (j.influencia[dest] < LIMITES.influencia) {
    const lid = lideres(s)[dest];
    const max = Math.max(...s.jogadores.map((x) => x.influencia[dest]));
    const prog = s.ronda / s.rondasTotal;
    const custoInf = CUSTOS.influenciar + EQUILIBRIO.influenciaProgressiva * j.influencia[dest];
    let v = -custoInf;
    if (j.influencia[dest] === 0) v += 2 + (j.entrepostos.length < 2 && cash >= 8 ? 4 : 0);
    if (lid !== j.id && j.influencia[dest] + 1 > max - (lid ? 0 : 1)) v += vpl * (0.3 + 0.7 * prog);
    if (j.missao === 'diplomata' && j.influencia[dest] === 0) v += 6;
    if (j.missao === 'senhor') v += 3;
    if (lid === j.id && max - Math.max(...s.jogadores.filter((x) => x.id !== j.id).map((x) => x.influencia[dest])) >= 1) v -= 3;
    if (v > 0) c.push({ v, a: { tipo: 'influenciar', navio: n.id }, custo: custoInf });
  }
  // investir
  if (j.entrepostos.length < LIMITES.entrepostos && !j.entrepostos.includes(dest)) {
    const v = 2 * vpl - CUSTOS.entreposto + (j.missao === 'senhor' ? 8 : 0) + (fim >= 3 ? 3 : 0);
    c.push({ v, a: { tipo: 'investir', navio: n.id }, custo: CUSTOS.entreposto, requerInfluencia: j.influencia[dest] < 1 && !j.licencas.includes(dest) ? dest : null });
  }
  // explorar
  for (const [d, def] of Object.entries(DESCOBERTAS)) {
    if (def.porto !== dest || s.descobertas[d].exploradaPor) continue;
    const r = def.requisito;
    if (r.pista && j.pistas < r.pista) continue;
    if (r.mercadoria && !(n.carga[r.mercadoria] > 0)) continue;
    let v = vpl * 1.2 - (r.moedas || 0) + (def.recompensa.moedas || 0) + (def.recompensa.prestigio || 0) * vpl + (def.recompensa.artefacto ? vpl : 0) + (def.recompensa.carta ? 2 : 0) + (def.recompensa.pista ? 2 : 0);
    if (j.missao === 'cartografo') v += 8;
    c.push({ v, a: { tipo: 'explorar', navio: n.id, local: d }, custo: r.moedas || 0 });
  }
  // reparar
  if (n.casco < n.cascoMax) c.push({ v: (n.cascoMax - n.casco) * 2.5 + (n.casco === 1 ? 5 : 0), a: { tipo: 'reparar', navio: n.id }, custo: dest === 'BF' ? 1 : CUSTOS.reparar });
  // recrutar
  if (naviosDe(s, j.id).length < LIMITES.navios && fim >= 3 && cash >= 16) c.push({ v: 10, a: { tipo: 'recrutar', navio: n.id, melhoria: 'navio' }, custo: CUSTOS.recrutar.navio.custo });
  if (bot.agressivo > 0.5 && n.artilharia < 2 && cash >= 8) c.push({ v: 6, a: { tipo: 'recrutar', navio: n.id, melhoria: 'artilharia' }, custo: 4 });
  if (bot.agressivo > 0.5 && n.tripulacao < 2 && cash >= 7) c.push({ v: 4, a: { tipo: 'recrutar', navio: n.id, melhoria: 'tripulacao' }, custo: 3 });
  if (livre === 0 && n.capacidade < 4 && cash >= 10 && fim >= 3) c.push({ v: 4, a: { tipo: 'recrutar', navio: n.id, melhoria: 'porao' }, custo: 4 });
  // atacar (palpite: o alvo fica no porto onde está)
  if (n.casco >= 2) for (const alvo of s.navios) {
    if (alvo.dono === j.id || alvo.incapacitado || alvo.porto !== dest) continue;
    if (s.pactos.some(([a, b]) => (a === j.id && b === alvo.dono) || (b === j.id && a === alvo.dono))) continue;
    const valorCarga = Object.entries(alvo.carga).reduce((a, [m, q]) => a + q * MERCADORIAS[m].procura, 0);
    let v = (valorCarga * 0.25 + (j.stats.vitorias.includes(alvo.dono) ? 0 : (j.missao === 'corsario' ? 9 : 2))) * bot.agressivo * 1.6;
    if (!j.stats.primeiraVitoria) v += vpl * 0.4 * bot.agressivo;
    if (v > 1.5) c.push({ v, a: { tipo: 'atacar', navio: n.id, alvoNavio: alvo.id } });
  }
  // fundo de maneio: enquanto houver partida pela frente, não gastar o dinheiro que serve para comerciar
  if (fim >= 2) for (const x of c) if (x.custo && x.a.tipo !== 'comprar' && x.a.tipo !== 'investir' && cash - x.custo < BOT.reserva) x.v -= BOT.multa;
  return c;
}

// valor de um destino para um navio
function valorDestino(s, j, n, dest, bot) {
  const cands = candidatos(s, j, n, dest, bot, j.dinheiro).sort((a, b) => b.v - a.v);
  let v = (cands[0]?.v || 0) + (cands[1]?.v || 0) * 0.5;
  // potencial seguinte: carga que leva e que se vende perto
  for (const [m, q] of Object.entries(n.carga)) if (!PORTOS[dest].procura.includes(m)) v += q * melhorDestino(s, dest, m, 1) * 0.25;
  // contratos: aproximar-se do porto de entrega com a carga certa, ou do porto que a produz
  const dAqui = distancias(n.porto); const dLa = distancias(dest); const vpl = valorPL(s);
  for (const id of s.contratosVisiveis) {
    const k = CONTRATOS.find((x) => x.id === id);
    const premio = k.moedas + k.prestigio * vpl + (j.stats.contratos < 4 ? vpl : 0);
    const restam = s.rondasTotal - s.ronda;
    if ((n.carga[k.mercadoria] || 0) >= k.qtd) {
      if (dLa[k.porto] < dAqui[k.porto] && dLa[k.porto] <= restam) v += premio * 0.55;
    } else if (n.capacidade >= k.qtd && j.dinheiro >= k.qtd * MERCADORIAS[k.mercadoria].origem) {
      let fonte = null; for (const p in PORTOS) if (PORTOS[p].produz === k.mercadoria && (fonte === null || dAqui[p] < dAqui[fonte])) fonte = p;
      if (fonte && dLa[fonte] < dAqui[fonte] && dLa[fonte] + distancias(fonte)[k.porto] + 1 <= restam) v += premio * 0.25;
    }
  }
  if (j.missao === 'rotas' && dest !== n.porto && somaCarga(n.carga) > 0 && !j.stats.rotasCarga.includes(rotaId(n.porto, dest))) v += 5;
  if (dest === n.porto) v -= 1; // incentiva a circular
  const ac = s.acontecimento || {};
  if (ac.tipo === 'tempestade' && ac.rota && dest !== n.porto && ac.rota === [n.porto, dest].sort().join('-')) v -= 4;
  if (ac.tipo === 'furacao' && ac.porto === dest && dest !== n.porto) v -= 4;
  return v + rand(bot) * 1.5;
}

export function decidirOrdens(s, id) {
  const j = jog(s, id); const bot = perfilBot(s, id);
  const meus = naviosDe(s, id).filter((n) => !n.incapacitado);
  const movimentos = {};
  for (const n of meus) {
    const opcoes = [n.porto, ...VIZINHOS[n.porto]];
    let melhor = n.porto, mv = -Infinity;
    for (const d of opcoes) { const v = valorDestino(s, j, n, d, bot); if (v > mv) { mv = v; melhor = d; } }
    movimentos[n.id] = melhor;
  }
  // ações: até 2, gerindo o dinheiro
  let cash = j.dinheiro; const acoes = []; let cartaPlano = null;
  const todos = [];
  for (const n of meus) for (const c of candidatos(s, j, n, movimentos[n.id], bot, cash)) todos.push(c);
  todos.sort((a, b) => b.v - a.v);
  const usados = new Set();
  const influenciaPlaneada = new Set();
  for (const c of todos) {
    if (acoes.length >= 2) break;
    const chave = c.a.tipo + (c.a.navio || '') + (c.a.merc || '') + (c.a.local || '') + (c.a.contrato || '');
    if (usados.has(chave)) continue;
    if (c.a.tipo === 'atacar' && acoes.some((x) => x.tipo === 'atacar')) continue;
    if (c.carta && cartaPlano) continue;
    const ganhoAntes = acoes.reduce((a, x) => a + (x._ganho || 0), 0);
    if ((c.custo || 0) > cash + (c.a.tipo === 'comprar' || c.a.tipo === 'investir' ? ganhoAntes : 0)) continue;
    if (c.requerInfluencia) {
      // investir exige influência: precisa de influenciar antes, nesta ronda, no mesmo porto
      if (!influenciaPlaneada.has(c.requerInfluencia)) continue;
    }
    if (c.a.tipo === 'influenciar') influenciaPlaneada.add(movimentos[c.a.navio]);
    usados.add(chave);
    acoes.push({ ...c.a, _ganho: c.ganho || 0 });
    cash -= c.custo || 0;
    if (c.carta) cartaPlano = c.carta;
    // depois de influenciar, reconsiderar investir no mesmo porto
    if (c.a.tipo === 'influenciar' && acoes.length < 2) {
      const n = navio(s, c.a.navio);
      const inv = candidatos(s, j, n, movimentos[n.id], bot, cash).find((x) => x.a.tipo === 'investir');
      if (inv && inv.custo <= cash && inv.v > (todos.find((x) => !usados.has(x.a.tipo + (x.a.navio || '') + (x.a.merc || '') + (x.a.local || '') + (x.a.contrato || '')))?.v || 0)) {
        acoes.push(inv.a); cash -= inv.custo; usados.add('investir' + n.id);
      }
    }
  }
  // ordem: vendas e contratos primeiro, depois compras (o motor resolve por estágios; isto ajuda o dinheiro)
  const peso = { contrato: 0, vender: 1, influenciar: 2, comprar: 3, investir: 4 };
  acoes.sort((a, b) => (peso[a.tipo] ?? 5) - (peso[b.tipo] ?? 5));
  acoes.forEach((a) => delete a._ganho);
  // espiar como recurso, se sobrar ação
  if (acoes.length < 2 && j.dinheiro >= 3 && rand(bot) < 0.3) {
    const alvo = s.jogadores.filter((x) => x.id !== id).sort((a, b) => b.prestigio - a.prestigio)[0];
    if (alvo) acoes.push({ tipo: 'espiar', alvo: alvo.id });
  }
  // armazém: guardar mercadoria para contratos se tiver entreposto
  const armazem = [];
  return { ordens: { movimentos, acoes, armazem }, cartaPlano };
}

// cartas: joga uma carta útil durante o planeamento
export function escolherCarta(s, id, ordens, cartaPlano) {
  const j = jog(s, id); if (j.cartaUsada || !j.cartas.length) return null;
  if (cartaPlano && j.cartas.includes(cartaPlano)) return { carta: cartaPlano };
  const meus = naviosDe(s, id);
  const danificado = meus.find((n) => n.casco < n.cascoMax && !n.incapacitado);
  if (danificado && j.cartas.includes('reparacao')) return { carta: 'reparacao', alvo: danificado.id };
  const ac = s.acontecimento || {};
  if (j.cartas.includes('vento') && (ac.tipo === 'tempestade' || ac.tipo === 'furacao')) {
    const n = meus.find((x) => ordens.movimentos[x.id] && ordens.movimentos[x.id] !== x.porto); if (n) return { carta: 'vento', alvo: n.id };
  }
  if (j.cartas.includes('contacto') && ordens.acoes.some((a) => a.tipo === 'influenciar')) return { carta: 'contacto' };
  if (j.cartas.includes('bandeira') && ordens.acoes.some((a) => a.tipo === 'atacar')) return { carta: 'bandeira' };
  if (j.cartas.includes('cartanautica')) return { carta: 'cartanautica' };
  if (j.cartas.includes('informador')) {
    const alvo = s.jogadores.filter((x) => x.id !== id).sort((a, b) => b.prestigio - a.prestigio)[0];
    if (alvo) return { carta: 'informador', alvo: alvo.id };
  }
  return null;
}

export function jogarPlaneamentoBot(s, id) {
  const { ordens, cartaPlano } = decidirOrdens(s, id);
  const c = escolherCarta(s, id, ordens, cartaPlano);
  if (c) { try { jogarCarta(s, id, c.carta, c.alvo); } catch { /* carta não aplicável */ } }
  // se não conseguiu jogar o Contrabandista, retira a venda clandestina
  if (!jog(s, id).efeitos.contrabandista) ordens.acoes = ordens.acoes.filter((a) => !a.clandestina);
  return ordens;
}

export function manobraBot(s, id, combate) {
  const j = jog(s, id); const bot = perfilBot(s, id);
  const meu = navio(s, combate.atacante === id ? combate.navioA : combate.navioD);
  const outro = navio(s, combate.atacante === id ? combate.navioD : combate.navioA);
  const r = rand(bot);
  if (combate.atacante === id) {
    if (meu.tripulacao > outro.tripulacao && r < 0.45) return 'abordar';
    return r < 0.65 ? 'bombardear' : r < 0.85 ? 'abordar' : 'manobrar';
  }
  const carregado = somaCarga(meu.carga) > 0;
  if (meu.casco <= 1) return r < 0.6 ? 'retirar' : 'manobrar';
  if (carregado) return r < 0.4 ? 'manobrar' : r < 0.7 ? 'retirar' : 'bombardear';
  return r < 0.4 ? 'bombardear' : r < 0.75 ? 'manobrar' : 'retirar';
}

// negociação dos bots: o Diplomata propõe pactos; os outros aceitam pactos se não forem agressivos
export function negociarBot(s, id) {
  const j = jog(s, id); const bot = perfilBot(s, id);
  const pend = s.acordos.filter((a) => a.para === id && a.estado === 'pendente');
  for (const a of pend) {
    const justo = a.dar.moedas + Object.values(a.dar.carga).reduce((x, y) => x + y * 3, 0) >= a.receber.moedas + Object.values(a.receber.carga).reduce((x, y) => x + y * 3, 0);
    const aceitar = justo && (a.pacto ? bot.agressivo < 0.5 : true) && j.acordosRonda < 1;
    try { responderAcordo(s, id, a.id, aceitar); } catch { try { responderAcordo(s, id, a.id, false); } catch { /* já expirou */ } }
  }
  if (j.missao === 'diplomata' && j.stats.acordos === 0 && j.acordosRonda === 0 && !s.acordos.some((a) => a.de === id && a.ronda === s.ronda)) {
    const alvo = s.jogadores.filter((x) => x.id !== id && x.bot)[Math.floor(rand(bot) * Math.max(1, s.jogadores.length - 1))] || s.jogadores.find((x) => x.id !== id);
    if (alvo) { try { proporAcordo(s, id, { para: alvo.id, pacto: true, dar: { moedas: 1 }, texto: 'Paz nesta ronda?' }); } catch { /* sem dinheiro */ } }
  }
}
