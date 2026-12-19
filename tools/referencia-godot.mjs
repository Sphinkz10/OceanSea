// Gera godot/testes/referencia.json: resultados de partidas JS para comparar com o motor Godot.
import { writeFileSync } from 'node:fs';
import { jogarPartida } from '../sim/simular.js';
const casos = [];
for (let i = 0; i < 40; i++) {
  const n = 2 + (i % 11); const seed = 500 + i;
  const { s } = jogarPartida(n, seed);
  casos.push({ n, seed, rng: s.rng, registo: s.registo.length, ultimo: s.registo.at(-1).texto,
    textos: s.registo.map((e) => e.texto),
    resultado: s.resultado.map((l) => ({ id: l.id, total: l.pontos.total, posicao: l.posicao, moedas: l.moedas })) });
}
writeFileSync(new URL('../godot/testes/referencia.json', import.meta.url), JSON.stringify(casos));
console.log('referência com', casos.length, 'partidas');
