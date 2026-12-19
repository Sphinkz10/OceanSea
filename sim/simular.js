// Simulador de partidas completas só com bots, para testar regras e equilíbrio.
// Uso: node sim/simular.js [partidas=500] [jogadores=4] [--detalhe]
import { criarPartida, iniciarRonda, abrirNegociacao, abrirPlaneamento, submeterOrdens, fecharPlaneamento, precisaCombate, abrirCombate, escolherManobra, resolver, fimRonda, pontuacao, missaoCumprida } from '../shared/motor.js';
import { jogarPlaneamentoBot, manobraBot, negociarBot } from '../shared/bots.js';
import { MISSOES } from '../shared/dados.js';

export function jogarPartida(n, seed, aoRegistar = null) {
  const jogadores = Array.from({ length: n }, (_, i) => ({ id: 'b' + i, nome: ['Inês', 'Brás', 'Mara', 'Duarte', 'Rita', 'Tomé', 'Leonor', 'Vasco', 'Sara', 'Gil', 'Beatriz', 'Nuno'][i], bot: true }));
  const s = criarPartida({ jogadores, seed });
  iniciarRonda(s);
  const acoesFeitas = {}; const falhas = {};
  let combates = 0;
  while (s.fase !== 'terminado') {
    abrirNegociacao(s);
    for (let k = 0; k < 2; k++) for (const j of s.jogadores) negociarBot(s, j.id);
    abrirPlaneamento(s);
    for (const j of s.jogadores) submeterOrdens(s, j.id, jogarPlaneamentoBot(s, j.id));
    fecharPlaneamento(s);
    if (precisaCombate(s)) {
      abrirCombate(s);
      for (const c of s.combates) { escolherManobra(s, c.atacante, c.id, manobraBot(s, c.atacante, c)); escolherManobra(s, c.defensor, c.id, manobraBot(s, c.defensor, c)); }
      combates += s.combates.length;
    }
    resolver(s);
    for (const j of s.jogadores) for (const a of s.ordens[j.id].acoes) {
      acoesFeitas[a.tipo] = (acoesFeitas[a.tipo] || 0) + 1;
      if (!a.ok) { const k = a.tipo + ': ' + (a.resultado || '').replace(/\d+/g, 'N').slice(0, 70); falhas[k] = (falhas[k] || 0) + 1; }
    }
    if (aoRegistar) aoRegistar(s);
    fimRonda(s);
  }
  return { s, acoesFeitas, falhas, combates };
}

function principal() {
  const args = process.argv.slice(2);
  const N = +args[0] || 500; const J = +args[1] || 4; const detalhe = args.includes('--detalhe');
  const fontes = ['prestigio', 'entrepostos', 'politica', 'missao', 'dinheiro', 'descobertas', 'contratos', 'total'];
  const soma = Object.fromEntries(fontes.map((f) => [f, 0]));
  const vitoriasMissao = {}; const jogosMissao = {}; const missoesOk = {};
  const acoes = {}; const falhas = {}; let combates = 0; let empates = 0; let moedas = 0;
  const totaisVencedor = []; const margens = [];
  for (let i = 0; i < N; i++) {
    const r = jogarPartida(J, 1000 + i);
    combates += r.combates;
    for (const [k, v] of Object.entries(r.acoesFeitas)) acoes[k] = (acoes[k] || 0) + v;
    for (const [k, v] of Object.entries(r.falhas)) falhas[k] = (falhas[k] || 0) + v;
    const res = r.s.resultado;
    if (res.filter((l) => l.posicao === 1).length > 1) empates++;
    totaisVencedor.push(res[0].pontos.total); margens.push(res[0].pontos.total - res[1].pontos.total);
    for (const j of r.s.jogadores) {
      const p = pontuacao(r.s, j); for (const f of fontes) soma[f] += p[f];
      moedas += j.dinheiro;
      jogosMissao[j.missao] = (jogosMissao[j.missao] || 0) + 1;
      if (missaoCumprida(r.s, j).ok) missoesOk[j.missao] = (missoesOk[j.missao] || 0) + 1;
    }
    for (const l of res.filter((l) => l.posicao === 1)) vitoriasMissao[l.missao] = (vitoriasMissao[l.missao] || 0) + 1;
    if (detalhe && i === 0) {
      console.log('Exemplo de partida (semente 1000):');
      for (const e of r.s.registo) console.log(`  R${e.ronda} ${e.texto}`);
      for (const l of res) console.log(`  ${l.posicao}. ${l.nome} ${l.pontos.total} PL`, JSON.stringify(l.pontos), MISSOES[l.missao].nome, l.missaoOk ? '✔' : '✘');
    }
  }
  const nj = N * J; const f1 = (x) => (x).toFixed(1);
  console.log(`\n=== ${N} partidas simuladas, ${J} jogadores bots ===`);
  console.log('Média de PL por jogador e por fonte:');
  for (const f of fontes) console.log(`  ${f.padEnd(12)} ${f1(soma[f] / nj)}`);
  console.log(`Vencedor: média ${f1(totaisVencedor.reduce((a, b) => a + b, 0) / N)} PL · margem média ${f1(margens.reduce((a, b) => a + b, 0) / N)} PL · empates ${empates}`);
  console.log(`Moedas finais médias: ${f1(moedas / nj)} · combates por partida: ${f1(combates / N)}`);
  console.log('Missões (cumpridas % · vitórias % quando atribuída):');
  for (const m of Object.keys(MISSOES)) console.log(`  ${MISSOES[m].nome.padEnd(22)} ${f1(100 * (missoesOk[m] || 0) / (jogosMissao[m] || 1)).padStart(5)}% · ${f1(100 * (vitoriasMissao[m] || 0) / (jogosMissao[m] || 1)).padStart(5)}%`);
  console.log('Ações por partida:', Object.entries(acoes).map(([k, v]) => `${k} ${f1(v / N)}`).join(' · '));
  const top = Object.entries(falhas).sort((a, b) => b[1] - a[1]).slice(0, 10);
  console.log('Falhas mais comuns (por partida):'); for (const [k, v] of top) console.log(`  ${f1(v / N)}  ${k}`);
}

if (import.meta.url === `file://${process.argv[1]}`) principal();
