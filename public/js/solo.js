// Partida a solo contra bots, a correr inteiramente no telemóvel (sem servidor, funciona offline).
// Fala o mesmo "protocolo" que o servidor, para a interface não precisar de saber a diferença.
import * as M from '/shared/motor.js';
import { jogarPlaneamentoBot, manobraBot, negociarBot } from '/shared/bots.js';
import { COMPANHIAS } from '/shared/dados.js';

const CHAVE = 'sol_solo';
const NOMES_BOT = ['Capitã Rubra', 'Mestre Anselmo', 'Dona Brites', 'Velho Simão', 'Piloto Jacinto', 'Madame Isaura', 'Corsário Leão', 'Irmã Graça', 'Almirante Teles', 'Senhor Quintas', 'Mãe Benedita'];
const TEMPOS = { movimento: 5 };

export const temSoloGuardado = () => { try { const s = JSON.parse(localStorage.getItem(CHAVE)); return s && s.estado && s.estado.fase !== 'terminado' ? s : null; } catch { return null; } };
export const apagarSolo = () => localStorage.removeItem(CHAVE);

export function criarSolo(aoMensagem, config = null) {
  let sala = config ? novaSala(config) : JSON.parse(localStorage.getItem(CHAVE));
  let tempMov = null, tempBots = null;

  function novaSala({ nome, companhia, bots }) {
    const n = Math.max(1, Math.min(11, bots || 3));
    const comp = companhia || 'escuna';
    const livres = COMPANHIAS.map((c) => c.id).filter((c) => c !== comp);
    const lobby = [{ id: 'eu', nome, companhia: comp, bot: false }];
    for (let i = 0; i < n; i++) lobby.push({ id: 'bot' + i, nome: NOMES_BOT[i], companhia: livres[i], bot: true });
    const estado = M.criarPartida({ jogadores: lobby, seed: Math.floor(Math.random() * 2147483646) + 1 });
    M.iniciarRonda(estado);
    return { codigo: 'SOLO', lobby, estado, rascunho: null };
  }

  function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(sala)); } catch { /* sem espaço */ } }

  function difundir() {
    guardar();
    const s = sala.estado;
    aoMensagem({
      t: 'estado',
      sala: { codigo: 'SOLO', solo: true, perfil: 'livre', prazo: s.fase === 'movimento' ? sala.prazoMov : null, agora: Date.now(), admin: true, lobby: sala.lobby.map((j) => ({ ...j, ligado: true })), rondas: null },
      vista: M.vistaJogador(s, 'eu'),
      rascunho: sala.rascunho,
    });
  }

  function correrBots() {
    const s = sala.estado; const bots = s.jogadores.filter((j) => j.bot);
    try {
      if (s.fase === 'negociacao') for (const b of bots) { negociarBot(s, b.id); b.pronto = true; }
      if (s.fase === 'planeamento') for (const b of bots) if (!b.pronto) M.submeterOrdens(s, b.id, jogarPlaneamentoBot(s, b.id));
      if (s.fase === 'combate') for (const c of s.combates) for (const quem of [c.atacante, c.defensor]) {
        const j = M.jog(s, quem); if (j.bot && !c.escolhas[quem === c.atacante ? 'a' : 'd']) M.escolherManobra(s, quem, c.id, manobraBot(s, quem, c));
      }
      if (['acontecimento', 'resolucao'].includes(s.fase)) for (const b of bots) b.pronto = true;
    } catch (e) { console.error('bot', e); }
  }

  function agendarBots() {
    clearTimeout(tempBots);
    tempBots = setTimeout(() => { correrBots(); difundir(); verificarProntos(); }, 600 + Math.random() * 700);
  }

  function verificarProntos() {
    const s = sala.estado;
    if (['acontecimento', 'negociacao', 'planeamento', 'combate', 'resolucao'].includes(s.fase) && M.jog(s, 'eu').pronto) avancar();
  }

  function avancar() {
    const s = sala.estado;
    try {
      switch (s.fase) {
        case 'acontecimento': M.abrirNegociacao(s); break;
        case 'negociacao': M.abrirPlaneamento(s); sala.rascunho = null; break;
        case 'planeamento':
          for (const j of s.jogadores) if (!s.ordens[j.id]) M.submeterOrdens(s, j.id, j.bot ? jogarPlaneamentoBot(s, j.id) : (sala.rascunho || {}));
          M.fecharPlaneamento(s);
          sala.prazoMov = Date.now() + TEMPOS.movimento * 1000;
          clearTimeout(tempMov); tempMov = setTimeout(avancar, TEMPOS.movimento * 1000);
          break;
        case 'movimento':
          if (M.precisaCombate(s)) M.abrirCombate(s); else M.resolver(s);
          break;
        case 'combate': correrBots(); M.resolver(s); break;
        case 'resolucao': M.fimRonda(s); break;
        default: return;
      }
    } catch (e) { console.error('avancar', e); }
    difundir();
    if (s.fase !== 'terminado') agendarBots();
  }

  function enviar(m) {
    const s = sala?.estado;
    try {
      if (!s) throw new Error('Não há partida a solo.');
      switch (m.t) {
        case 'pronto': if (s.fase === 'planeamento') throw new Error('No planeamento, confirma as ordens.'); M.jog(s, 'eu').pronto = m.valor !== false; difundir(); if (M.jog(s, 'eu').pronto) setTimeout(verificarProntos, 150); return;
        case 'acordo': M.proporAcordo(s, 'eu', m.oferta || {}); difundir(); agendarBots(); return;
        case 'responderAcordo': M.responderAcordo(s, 'eu', m.id, !!m.aceitar); difundir(); return;
        case 'carta': { const r = M.jogarCarta(s, 'eu', m.carta, m.alvo); aoMensagem({ t: 'aviso', msg: r }); difundir(); return; }
        case 'rascunho': if (s.fase === 'planeamento') { sala.rascunho = m.ordens; guardar(); } return;
        case 'ordens':
          if (m.cancelar) { delete s.ordens.eu; M.jog(s, 'eu').pronto = false; difundir(); return; }
          M.submeterOrdens(s, 'eu', m.ordens); sala.rascunho = m.ordens; difundir(); setTimeout(verificarProntos, 150); return;
        case 'manobra': M.escolherManobra(s, 'eu', m.combate, m.manobra); difundir(); if (M.jog(s, 'eu').pronto) setTimeout(verificarProntos, 150); return;
        case 'avancar': avancar(); return;
        case 'novaPartida': { const cfg = { nome: sala.lobby[0].nome, companhia: sala.lobby[0].companhia, bots: sala.lobby.length - 1 }; sala = novaSala(cfg); difundir(); agendarBots(); return; }
        default: return;
      }
    } catch (e) { aoMensagem({ t: 'erro', msg: e.message }); }
  }

  // arranque (ou retoma de uma partida guardada)
  setTimeout(() => {
    if (!sala) return aoMensagem({ t: 'erro', msg: 'Não há partida a solo guardada.' });
    if (sala.estado.fase === 'movimento') { clearTimeout(tempMov); tempMov = setTimeout(avancar, 1500); sala.prazoMov = Date.now() + 1500; }
    difundir(); agendarBots();
  }, 0);

  return { enviar, parar: () => { clearTimeout(tempMov); clearTimeout(tempBots); } };
}
