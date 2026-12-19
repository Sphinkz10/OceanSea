// Gera godot/regras/dados.gd a partir de shared/dados.js (fonte única das regras).
// Uso: node tools/gerar-dados-godot.mjs
import { writeFileSync } from 'node:fs';
import * as D from '../shared/dados.js';

function gd(v, ind = '') {
  const prox = ind + '\t';
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object' || x === null)) return '[' + v.map((x) => gd(x)).join(', ') + ']';
    return '[\n' + v.map((x) => prox + gd(x, prox)).join(',\n') + '\n' + ind + ']';
  }
  const ent = Object.entries(v);
  if (!ent.length) return '{}';
  const simples = ent.every(([, x]) => typeof x !== 'object' || x === null || (Array.isArray(x) && x.every((y) => typeof y !== 'object')));
  if (simples && ent.length <= 6) return '{' + ent.map(([k, x]) => `${JSON.stringify(k)}: ${gd(x)}`).join(', ') + '}';
  return '{\n' + ent.map(([k, x]) => `${prox}${JSON.stringify(k)}: ${gd(x, prox)}`).join(',\n') + '\n' + ind + '}';
}

const nomes = ['MERCADORIAS', 'PORTOS', 'ROTAS', 'MERCADO', 'INICIO', 'CUSTOS', 'LIMITES', 'ACOES', 'MANOBRAS', 'CARTAS', 'DESCOBERTAS', 'CONTRATOS', 'ACONTECIMENTOS', 'MISSOES', 'COMPANHIAS', 'MODOS', 'TEMPOS', 'EQUILIBRIO'];
let out = '# GERADO por tools/gerar-dados-godot.mjs a partir de shared/dados.js. Não editar à mão.\n';
out += 'class_name Dados\nextends RefCounted\n\n';
for (const n of nomes) out += `const ${n} = ${gd(D[n])}\n\n`;
out += 'static func modo_para(n: int) -> String:\n\treturn "duelo" if n <= 2 else ("rivais" if n <= 6 else "conselho")\n';
writeFileSync(new URL('../godot/regras/dados.gd', import.meta.url), out);
console.log('godot/regras/dados.gd gerado.');
