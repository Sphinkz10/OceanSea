// Teste ponta a ponta: um humano (via WebSocket) + 3 bots jogam uma partida completa.
import WebSocket from 'ws';
const URL = process.env.URL || 'ws://localhost:8080/ws';
const ws = new WebSocket(URL);
let vista = null, sala = null, fim = false; const visto = new Set();
const enviar = (m) => ws.send(JSON.stringify(m));
const erros = [];
ws.on('open', () => enviar({ t: 'criar', nome: 'Teste' }));
ws.on('message', (d) => {
  const m = JSON.parse(d);
  if (m.t === 'erro') { erros.push(m.msg); }
  if (m.t !== 'estado') return;
  sala = m.sala; vista = m.vista;
  if (!vista) {
    if (sala.lobby.length < 4 && !visto.has('bot' + sala.lobby.length)) { visto.add('bot' + sala.lobby.length); enviar({ t: 'adicionarBot' }); }
    else if (sala.lobby.length === 4 && !visto.has('ini')) { visto.add('ini'); enviar({ t: 'iniciar', perfil: 'livre' }); }
    return;
  }
  const chave = vista.ronda + vista.fase;
  if (vista.fase === 'terminado') { if (!fim) { fim = true; console.log('FIM', JSON.stringify(vista.resultado.map((l) => [l.nome, l.pontos.total, l.missaoNome, l.missaoOk]))); console.log('erros:', erros); process.exit(0); } return; }
  if (visto.has(chave)) return; visto.add(chave);
  const eu = vista.eu;
  if (['acontecimento', 'negociacao', 'resolucao'].includes(vista.fase)) {
    if (vista.fase === 'negociacao' && vista.ronda === 1) { const o = vista.jogadores.find((j) => j.id !== eu.id); enviar({ t: 'acordo', oferta: { para: o.id, dar: { moedas: 1 }, pacto: true } }); enviar({ t: 'carta', carta: eu.cartas[0], alvo: vista.meusNavios[0].id }); }
    setTimeout(() => enviar({ t: 'pronto' }), 50);
  }
  if (vista.fase === 'planeamento') {
    const n = vista.meusNavios[0];
    const acoes = [];
    for (const [m, q] of Object.entries(n.carga)) if (vista.mercado[n.porto].procura[m]) acoes.push({ tipo: 'vender', navio: n.id, merc: m, qtd: 3 });
    acoes.push({ tipo: 'comprar', navio: n.id, merc: 'x', qtd: 3 });
    acoes.push({ tipo: 'influenciar', navio: n.id });
    // comprar no porto atual (fica parado nas rondas pares, move-se nas ímpares)
    const PROD = { PR: 'tecidos', SB: 'acucar', BF: 'ferro', IC: 'rum', IP: 'perolas', SC: 'madeira', IE: 'alimentos', TO: 'rum', IN: 'especiarias' };
    acoes[acoes.findIndex((a) => a.merc === 'x')].merc = PROD[n.porto];
    enviar({ t: 'ordens', ordens: { movimentos: { [n.id]: n.porto }, acoes: acoes.slice(0, 2) } });
    console.log(`R${vista.ronda} ${eu.dinheiro} moedas`, n.porto, JSON.stringify(n.carga), (vista.resumoMeu || []).length);
  }
  if (vista.fase === 'combate') for (const c of vista.meusCombates) enviar({ t: 'manobra', combate: c.id, manobra: 'manobrar' });
});
setTimeout(() => { console.log('TIMEOUT', vista?.ronda, vista?.fase, erros); process.exit(1); }, 120000);
