// Jogadores simulados que jogam uma partida inteira pela rede, como telemóveis com o jogo em Godot.
// Uso: node sim/jogadores-rede.mjs [ws://localhost:8091/ws] [humanos=3] [bots=1] [externos=0] [ficheiro do código] [perfil=livre] [rondas]
// Com "externos", o anfitrião espera que entrem esses jogadores de fora (por exemplo o jogo em Godot) antes de começar.
import fs from 'node:fs';
import WebSocket from 'ws';
import { jogarPlaneamentoBot, manobraBot } from '../shared/bots.js';

const [url = 'ws://localhost:8091/ws', nHum = '3', nBots = '1', nExt = '0', ficheiro = '', perfil = 'livre', rondas = ''] = process.argv.slice(2);
const falhas = [];
const recusas = []; // jogadas que o servidor recusou pelas regras (não são falhas da rede)
let fim = null;
const acabou = new Promise((r) => { fim = r; });

function jogador(nome, anfitriao, codigo) {
  return new Promise((pronto) => {
    const ws = new WebSocket(url);
    const eu = { nome, id: null, feito: new Set(), iniciou: false };
    const manda = (m) => ws.send(JSON.stringify(m));
    ws.on('open', () => manda(anfitriao ? { t: 'criar', nome, cliente: 'godot' } : { t: 'entrar', codigo, nome, cliente: 'godot' }));
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      if (m.t === 'credenciais') { eu.id = m.jogadorId || eu.id; if (m.codigo && m.jogadorId) pronto({ codigo: m.codigo, manda, eu }); return; }
      if (m.t === 'erro') { recusas.push(`${nome}: ${m.msg}`); return; }
      if (m.t !== 'estado') return;
      const s = m.estado;
      if (!s) {
        if (anfitriao && !eu.iniciou && m.sala.lobby.filter((j) => !j.bot).length >= +nHum + +nExt && m.sala.lobby.length >= +nHum + +nExt + +nBots) { eu.iniciou = true; manda({ t: 'iniciar', perfil, rondas: rondas ? +rondas : undefined }); }
        return;
      }
      for (const campo of ['rng', 'seed']) if (s[campo]) falhas.push(`segredo à vista: ${campo}`);
      for (const j of s.jogadores) if (j.id !== eu.id && (j.missao || j.dinheiro || j.cartas.some((c) => c !== '?'))) falhas.push(`segredo de ${j.nome} à vista para ${nome}`);
      if (s.fase === 'terminado') { fim(s); return; }
      const chave = `${s.ronda}:${s.fase}`;
      const uma = (k, f) => { if (!eu.feito.has(k)) { eu.feito.add(k); f(); } };
      if (s.fase === 'acontecimento' || s.fase === 'resolucao') uma(chave, () => manda({ t: 'pronto' }));
      if (s.fase === 'negociacao') {
        for (const a of s.acordos) if (a.para === eu.id && a.estado === 'pendente') uma('a' + a.id, () => manda({ t: 'responderAcordo', id: a.id, aceitar: Math.random() < 0.5 }));
        uma(chave + 'p', () => { const outro = s.jogadores.find((j) => j.id !== eu.id && !j.bot); if (outro && s.ronda % 2) manda({ t: 'acordo', oferta: { para: outro.id, pacto: true, dar: { moedas: 0 }, receber: { moedas: 0 } } }); });
        uma(chave, () => setTimeout(() => manda({ t: 'pronto' }), 300));
      }
      if (s.fase === 'planeamento' && !s.ordens[eu.id]) uma(chave, () => manda({ t: 'ordens', ordens: jogarPlaneamentoBot(s, eu.id) }));
      if (s.fase === 'combate') for (const c of s.combates) {
        const lado = c.atacante === eu.id ? 'a' : c.defensor === eu.id ? 'd' : null;
        if (lado && !c.resultado && !c.escolhas[lado]) uma('c' + s.ronda + c.id, () => manda({ t: 'manobra', combate: c.id, manobra: manobraBot(s, eu.id, c) }));
      }
    });
    ws.on('error', (e) => { falhas.push(`${nome}: ${e.message}`); fim(null); });
  });
}

const anf = await jogador('Ana', true);
console.log('sala', anf.codigo);
if (ficheiro) fs.writeFileSync(ficheiro, anf.codigo);
for (let i = 1; i < +nHum; i++) await jogador(['Rui', 'Marta', 'Zé', 'Inês', 'Gil'][i - 1], false, anf.codigo);
for (let i = 0; i < +nBots; i++) anf.manda({ t: 'adicionarBot' });
const limite = setTimeout(() => { falhas.push('a partida não acabou a tempo'); fim(null); }, 540000);
const s = await acabou;
clearTimeout(limite);
if (s) { console.log(`partida terminada na ronda ${s.ronda}`); for (const l of s.resultado) console.log(`  ${l.posicao}. ${l.nome} ${l.pontos.total} PL`); }
if (recusas.length) console.log(`jogadas recusadas pelas regras: ${recusas.length}`);
const unicas = [...new Set(falhas)];
if (unicas.length) console.log('FALHAS:\n  ' + unicas.slice(0, 12).join('\n  '));
process.exit(s && !unicas.length ? 0 : 1);
