import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jogarPartida } from '../sim/simular.js';
import { criarPartida, iniciarRonda, abrirNegociacao, abrirPlaneamento, submeterOrdens, fecharPlaneamento, resolver, pontuacao } from '../shared/motor.js';

test('100 partidas completas com 2 a 12 bots terminam sem estados inválidos', () => {
  for (let i = 0; i < 100; i++) {
    const n = 2 + (i % 11);
    const { s } = jogarPartida(n, 500 + i, (st) => {
      for (const j of st.jogadores) { assert.ok(j.dinheiro >= 0, 'dinheiro negativo'); assert.ok(j.divida >= 0); }
      for (const nv of st.navios) { const c = Object.values(nv.carga).reduce((a, b) => a + b, 0); assert.ok(c <= nv.capacidade, 'porão acima da capacidade'); assert.ok(nv.casco >= 0 && nv.casco <= nv.cascoMax); }
      for (const p in st.mercado) assert.ok(st.mercado[p].stock >= 0);
    });
    assert.equal(s.fase, 'terminado');
    for (const j of s.jogadores) { const p = pontuacao(s, j); assert.ok(p.total >= 0 && p.total <= 34); }
  }
});

test('exemplo do manual: comprar 3 açúcar a 2 e vender a 4 em Porto Real dá +6', () => {
  const s = criarPartida({ jogadores: [{ id: 'a', nome: 'Inês' }, { id: 'b', nome: 'Brás' }], seed: 1 });
  const nav = s.navios.find((n) => n.dono === 'a'); nav.porto = 'SB';
  iniciarRonda(s); s.acontecimento = { tipo: 'calmaria' };
  abrirNegociacao(s); abrirPlaneamento(s);
  submeterOrdens(s, 'a', { movimentos: { [nav.id]: 'SB' }, acoes: [{ tipo: 'comprar', navio: nav.id, merc: 'acucar', qtd: 3 }] });
  submeterOrdens(s, 'b', {}); fecharPlaneamento(s); resolver(s);
  assert.equal(s.jogadores[0].dinheiro, 6); assert.equal(nav.carga.acucar, 3);
  iniciarRonda(s); s.acontecimento = { tipo: 'calmaria' }; abrirNegociacao(s); abrirPlaneamento(s);
  submeterOrdens(s, 'a', { movimentos: { [nav.id]: 'PR' }, acoes: [{ tipo: 'vender', navio: nav.id, merc: 'acucar', qtd: 3 }] });
  submeterOrdens(s, 'b', {}); fecharPlaneamento(s); resolver(s);
  assert.equal(s.jogadores[0].dinheiro, 18);
});
