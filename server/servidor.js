// Servidor do Sol das Caraíbas: ficheiros estáticos + salas multijogador por WebSocket.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import * as M from '../shared/motor.js';
import { jogarPlaneamentoBot, manobraBot, negociarBot } from '../shared/bots.js';
import { COMPANHIAS, TEMPOS } from '../shared/dados.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORTA = +process.env.PORT || 8080;
const DADOS = process.env.DADOS_DIR || path.join(RAIZ, 'dados');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.pck': 'application/octet-stream' };

const PERFIS_TEMPO = {
  normal: { acontecimento: 8, negociacao: TEMPOS.negociacao, planeamento: TEMPOS.planeamento, movimento: 6, combate: TEMPOS.combate, resolucao: 25 },
  rapido: { acontecimento: 5, negociacao: 60, planeamento: 45, movimento: 5, combate: 20, resolucao: 15 },
  livre:  { acontecimento: 0, negociacao: 0, planeamento: 0, movimento: 6, combate: 0, resolucao: 0 },
};

const salas = new Map();
const novoCodigo = () => { let c; do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(24)]).join(''); while (salas.has(c)); return c; };
const token = () => crypto.randomBytes(12).toString('hex');
const NOMES_BOT = ['Capitã Rubra', 'Mestre Anselmo', 'Dona Brites', 'Velho Simão', 'Piloto Jacinto', 'Madame Isaura', 'Corsário Leão', 'Irmã Graça', 'Almirante Teles', 'Senhor Quintas', 'Mãe Benedita'];

// ---------- persistência simples ----------
fs.mkdirSync(DADOS, { recursive: true });
const FICHEIRO = path.join(DADOS, 'salas.json');
function guardar() {
  const lista = [...salas.values()].filter((s) => Date.now() - s.atividade < 12 * 3600e3).map((s) => ({ ...s, clientes: undefined, temporizador: undefined, botTimer: undefined }));
  fs.writeFile(FICHEIRO, JSON.stringify(lista), () => {});
}
let guardarPendente = null;
const agendarGuardar = () => { clearTimeout(guardarPendente); guardarPendente = setTimeout(guardar, 1500); };
try {
  for (const s of JSON.parse(fs.readFileSync(FICHEIRO, 'utf8'))) { s.clientes = new Set(); salas.set(s.codigo, s); if (s.estado && s.prazo) s.prazo = Date.now() + 15000; }
} catch { /* sem salas guardadas */ }

// ---------- salas ----------
function criarSala() {
  const s = { codigo: novoCodigo(), criada: Date.now(), atividade: Date.now(), adminToken: token(), lobby: [], estado: null, perfil: 'normal', rondas: null, prazo: null, rascunhos: {}, clientes: new Set() };
  salas.set(s.codigo, s); return s;
}

function lugarLivre(sala) {
  const usadas = new Set(sala.lobby.map((j) => j.companhia));
  return COMPANHIAS.find((c) => !usadas.has(c.id))?.id;
}

function enviar(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }

function infoSala(sala, ws) {
  return {
    codigo: sala.codigo, perfil: sala.perfil, prazo: sala.prazo, agora: Date.now(), admin: ws.admin === true,
    lobby: sala.lobby.map((j) => ({ id: j.id, nome: j.nome, companhia: j.companhia, bot: j.bot, ligado: [...sala.clientes].some((c) => c.jogadorId === j.id) })),
    rascunhoGuardado: ws.jogadorId ? !!sala.rascunhos[ws.jogadorId] : false,
    rondas: sala.rondas, emJogo: !!sala.estado, euId: ws.jogadorId || null,
  };
}

function difundir(sala) {
  sala.atividade = Date.now();
  for (const ws of sala.clientes) {
    // o cliente Godot recebe o estado (sem os segredos dos outros) e desenha-o com as regras que já tem
    if (ws.completo) { enviar(ws, { t: 'estado', sala: infoSala(sala, ws), estado: sala.estado && ws.jogadorId ? M.estadoPara(sala.estado, ws.jogadorId) : null }); continue; }
    let vista = null;
    if (sala.estado) vista = ws.jogadorId ? M.vistaJogador(sala.estado, ws.jogadorId) : M.vistaPublica(sala.estado);
    enviar(ws, { t: 'estado', sala: infoSala(sala, ws), vista, rascunho: ws.jogadorId ? sala.rascunhos[ws.jogadorId] || null : null });
  }
  agendarGuardar();
}

// ---------- ciclo de fases ----------
function definirPrazo(sala, fase) {
  clearTimeout(sala.temporizador);
  const seg = PERFIS_TEMPO[sala.perfil][fase] ?? 0;
  sala.prazo = seg ? Date.now() + seg * 1000 : null;
  if (seg) sala.temporizador = setTimeout(() => avancar(sala, 'prazo'), seg * 1000 + 300);
}

function humanos(sala) { return sala.estado.jogadores.filter((j) => !j.bot); }

function verificarProntos(sala) {
  const s = sala.estado; if (!s) return;
  if (['acontecimento', 'negociacao', 'planeamento', 'combate', 'resolucao'].includes(s.fase) && humanos(sala).every((j) => j.pronto)) avancar(sala, 'prontos');
}

function correrBots(sala) {
  const s = sala.estado; if (!s) return;
  const bots = s.jogadores.filter((j) => j.bot);
  if (!bots.length) return;
  try {
    if (s.fase === 'negociacao') for (const b of bots) { negociarBot(s, b.id); b.pronto = true; }
    if (s.fase === 'planeamento') for (const b of bots) if (!b.pronto) M.submeterOrdens(s, b.id, jogarPlaneamentoBot(s, b.id));
    if (s.fase === 'combate') for (const c of s.combates) for (const quem of [c.atacante, c.defensor]) {
      const j = M.jog(s, quem); if (j.bot && !c.escolhas[quem === c.atacante ? 'a' : 'd']) M.escolherManobra(s, quem, c.id, manobraBot(s, quem, c));
    }
    if (['acontecimento', 'resolucao', 'movimento'].includes(s.fase)) for (const b of bots) b.pronto = true;
  } catch (e) { console.error('bot', e); }
}

function agendarBots(sala) {
  clearTimeout(sala.botTimer);
  sala.botTimer = setTimeout(() => { correrBots(sala); difundir(sala); verificarProntos(sala); }, 1200 + Math.random() * 1500);
}

function avancar(sala, motivo) {
  const s = sala.estado; if (!s) return;
  try {
    switch (s.fase) {
      case 'acontecimento': M.abrirNegociacao(s); definirPrazo(sala, 'negociacao'); break;
      case 'negociacao': M.abrirPlaneamento(s); sala.rascunhos = {}; definirPrazo(sala, 'planeamento'); break;
      case 'planeamento':
        for (const j of s.jogadores) if (!s.ordens[j.id]) {
          if (j.bot) M.submeterOrdens(s, j.id, jogarPlaneamentoBot(s, j.id));
          else if (sala.rascunhos[j.id]) { try { M.submeterOrdens(s, j.id, sala.rascunhos[j.id]); } catch { /* rascunho inválido */ } }
        }
        M.fecharPlaneamento(s); definirPrazo(sala, 'movimento'); break;
      case 'movimento':
        if (M.precisaCombate(s)) { M.abrirCombate(s); definirPrazo(sala, 'combate'); }
        else { M.resolver(s); definirPrazo(sala, 'resolucao'); }
        break;
      case 'combate': M.resolver(s); definirPrazo(sala, 'resolucao'); break;
      case 'resolucao':
        M.fimRonda(s);
        if (s.fase === 'terminado') { clearTimeout(sala.temporizador); sala.prazo = null; }
        else definirPrazo(sala, 'acontecimento');
        break;
      default: return;
    }
  } catch (e) { console.error('avancar', e); }
  difundir(sala);
  if (s.fase !== 'terminado') agendarBots(sala);
  // a fase de movimento avança sempre por tempo (animação)
  if (s.fase === 'movimento' && !sala.prazo) { sala.temporizador = setTimeout(() => avancar(sala, 'anim'), 6000); }
}

function iniciarPartida(sala, perfil, rondas) {
  if (sala.lobby.length < 2) throw new Error('São precisos pelo menos 2 jogadores (podes adicionar bots).');
  sala.perfil = PERFIS_TEMPO[perfil] ? perfil : 'normal';
  sala.rondas = rondas ? Math.max(1, Math.min(12, +rondas)) : null;
  sala.estado = M.criarPartida({ jogadores: sala.lobby.map((j) => ({ id: j.id, nome: j.nome, companhia: j.companhia, bot: j.bot })), seed: crypto.randomInt(2 ** 31 - 1), rondas: sala.rondas });
  M.iniciarRonda(sala.estado);
  definirPrazo(sala, 'acontecimento');
  difundir(sala); agendarBots(sala);
}

// ---------- mensagens ----------
function tratar(ws, msg) {
  const sala = ws.sala;
  const exigirSala = () => { if (!sala) throw new Error('Não estás numa sala.'); return sala; };
  const exigirAdmin = () => { exigirSala(); if (!ws.admin) throw new Error('Só o anfitrião pode fazer isso.'); };
  const exigirJogo = () => { exigirSala(); if (!sala.estado) throw new Error('A partida ainda não começou.'); if (!ws.jogadorId) throw new Error('Estás a ver como ecrã.'); return sala.estado; };
  if (msg.cliente === 'godot') ws.completo = true;
  switch (msg.t) {
    case 'criar': {
      const nova = criarSala(); entrarSala(ws, nova); ws.admin = true;
      enviar(ws, { t: 'credenciais', codigo: nova.codigo, adminToken: nova.adminToken });
      if (msg.nome) juntarJogador(ws, nova, msg.nome, msg.companhia);
      difundir(nova); return;
    }
    case 'ecra': case 'entrar': {
      const s = salas.get(String(msg.codigo || '').toUpperCase().trim());
      if (!s) throw new Error('Não encontrei essa sala. Confirma o código.');
      entrarSala(ws, s);
      if (msg.adminToken && msg.adminToken === s.adminToken) ws.admin = true;
      if (msg.t === 'entrar') {
        const existente = msg.token && s.lobby.find((j) => j.token === msg.token);
        if (existente) { ws.jogadorId = existente.id; enviar(ws, { t: 'credenciais', codigo: s.codigo, token: existente.token, jogadorId: existente.id, adminToken: ws.admin ? s.adminToken : undefined }); }
        else if (msg.nome) juntarJogador(ws, s, msg.nome, msg.companhia);
      }
      difundir(s); return;
    }
    case 'companhia': {
      exigirSala(); if (sala.estado) throw new Error('A partida já começou.');
      const j = sala.lobby.find((x) => x.id === ws.jogadorId); if (!j) return;
      if (sala.lobby.some((x) => x.companhia === msg.companhia && x.id !== j.id)) throw new Error('Essa companhia já foi escolhida.');
      if (COMPANHIAS.some((c) => c.id === msg.companhia)) j.companhia = msg.companhia;
      difundir(sala); return;
    }
    case 'adicionarBot': {
      exigirAdmin(); if (sala.estado) throw new Error('A partida já começou.');
      if (sala.lobby.length >= 12) throw new Error('A sala está cheia (12 jogadores).');
      const usados = new Set(sala.lobby.map((j) => j.nome));
      sala.lobby.push({ id: 'b' + token().slice(0, 6), nome: NOMES_BOT.find((n) => !usados.has(n)) || 'Bot', companhia: lugarLivre(sala), bot: true, token: token() });
      difundir(sala); return;
    }
    case 'remover': {
      exigirAdmin(); if (sala.estado) throw new Error('A partida já começou.');
      sala.lobby = sala.lobby.filter((j) => j.id !== msg.id);
      for (const c of sala.clientes) if (c.jogadorId === msg.id) c.jogadorId = null;
      difundir(sala); return;
    }
    case 'iniciar': exigirAdmin(); if (sala.estado && sala.estado.fase !== 'terminado') throw new Error('A partida já começou.'); iniciarPartida(sala, msg.perfil, msg.rondas); return;
    case 'novaPartida': exigirAdmin(); sala.estado = null; sala.prazo = null; clearTimeout(sala.temporizador); difundir(sala); return;
    case 'avancar': exigirAdmin(); if (!sala.estado) return; avancar(sala, 'admin'); return;
    case 'pronto': {
      const s = exigirJogo(); const j = M.jog(s, ws.jogadorId);
      if (s.fase === 'planeamento') throw new Error('No planeamento, confirma as ordens.');
      j.pronto = msg.valor !== false; difundir(sala); verificarProntos(sala); return;
    }
    case 'acordo': { const s = exigirJogo(); M.proporAcordo(s, ws.jogadorId, msg.oferta || {}); difundir(sala); agendarBots(sala); return; }
    case 'responderAcordo': { const s = exigirJogo(); M.responderAcordo(s, ws.jogadorId, msg.id, !!msg.aceitar); difundir(sala); return; }
    case 'carta': { const s = exigirJogo(); const r = M.jogarCarta(s, ws.jogadorId, msg.carta, msg.alvo); enviar(ws, { t: 'aviso', msg: r }); difundir(sala); return; }
    case 'rascunho': { const s = exigirJogo(); if (s.fase !== 'planeamento') return; sala.rascunhos[ws.jogadorId] = msg.ordens; return; }
    case 'ordens': {
      const s = exigirJogo();
      if (msg.cancelar) { if (s.fase !== 'planeamento') return; delete s.ordens[ws.jogadorId]; M.jog(s, ws.jogadorId).pronto = false; difundir(sala); return; }
      M.submeterOrdens(s, ws.jogadorId, msg.ordens); sala.rascunhos[ws.jogadorId] = msg.ordens; difundir(sala); verificarProntos(sala); return;
    }
    case 'manobra': { const s = exigirJogo(); M.escolherManobra(s, ws.jogadorId, msg.combate, msg.manobra); difundir(sala); verificarProntos(sala); return; }
    case 'ping': enviar(ws, { t: 'pong', agora: Date.now() }); return;
    default: throw new Error('Mensagem desconhecida.');
  }
}

function entrarSala(ws, s) { if (ws.sala && ws.sala !== s) ws.sala.clientes.delete(ws); ws.sala = s; s.clientes.add(ws); }

function juntarJogador(ws, s, nome, companhia) {
  if (s.estado) throw new Error('A partida já começou. Pede ao anfitrião uma nova partida.');
  if (s.lobby.length >= 12) throw new Error('A sala está cheia (12 jogadores).');
  const limpo = String(nome).replace(/[<>]/g, '').trim().slice(0, 18) || 'Capitão';
  const comp = companhia && COMPANHIAS.some((c) => c.id === companhia) && !s.lobby.some((j) => j.companhia === companhia) ? companhia : lugarLivre(s);
  const j = { id: 'j' + token().slice(0, 8), nome: limpo, companhia: comp, bot: false, token: token() };
  s.lobby.push(j); ws.jogadorId = j.id;
  enviar(ws, { t: 'credenciais', codigo: s.codigo, token: j.token, jogadorId: j.id, adminToken: ws.admin ? s.adminToken : undefined });
}

// ---------- HTTP ----------
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/qr') {
    try { const svg = await QRCode.toString(String(url.searchParams.get('u') || '').slice(0, 300), { type: 'svg', margin: 1, color: { dark: '#3a1f0e', light: '#f6e7c1' } }); res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=3600' }); res.end(svg); }
    catch { res.writeHead(400); res.end(); }
    return;
  }
  if (url.pathname === '/precache.json') {
    const lista = [];
    const andar = (d, rel) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) andar(path.join(d, f.name), rel + '/' + f.name); else if (/\.(webp|png|jpg|ttf)$/.test(f.name)) lista.push(rel + '/' + f.name); } };
    andar(path.join(RAIZ, 'public', 'assets'), '/assets');
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'max-age=3600' }); res.end(JSON.stringify(lista)); return;
  }
  if (url.pathname === '/saude') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok ' + salas.size); return; }
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  if (rel === '/tv' || rel === '/ecra') rel = '/tv.html';
  if (rel === '/godot') { res.writeHead(302, { location: '/godot/' }); res.end(); return; }
  if (rel === '/godot/') rel = '/godot/index.html';
  const base = rel.startsWith('/shared/') ? RAIZ : path.join(RAIZ, 'public');
  const ficheiro = path.normalize(path.join(base, rel));
  if (!ficheiro.startsWith(base)) { res.writeHead(403); res.end(); return; }
  const ext = path.extname(ficheiro);
  const enviar = (f, st, gz) => {
    const cache = ext === '.webp' || ext === '.png' || ext === '.jpg' ? 'public, max-age=604800' : 'no-cache';
    const cab = { 'content-type': TIPOS[ext] || 'application/octet-stream', 'cache-control': cache, 'content-length': st.size };
    if (gz) cab['content-encoding'] = 'gzip';
    res.writeHead(200, cab);
    fs.createReadStream(f).pipe(res);
  };
  fs.stat(ficheiro, (err, st) => {
    if (!err && st.isFile()) return enviar(ficheiro, st, false);
    // ficheiros grandes do jogo Godot (.wasm, .pck) vão no repositório já comprimidos
    fs.stat(ficheiro + '.gz', (err2, st2) => {
      if (err2 || !st2.isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Não encontrado'); return; }
      enviar(ficheiro + '.gz', st2, true);
    });
  });
});

const wss = new WebSocketServer({ server: servidor, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', (ws) => {
  ws.vivo = true;
  ws.on('pong', () => { ws.vivo = true; });
  ws.on('message', (data) => {
    let msg; try { msg = JSON.parse(data); } catch { return; }
    try { tratar(ws, msg); } catch (e) { enviar(ws, { t: 'erro', msg: e.message }); }
  });
  ws.on('close', () => { if (ws.sala) { ws.sala.clientes.delete(ws); difundir(ws.sala); } });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.vivo) { ws.terminate(); continue; } ws.vivo = false; ws.ping(); } }, 25000);
setInterval(() => { for (const [c, s] of salas) if (Date.now() - s.atividade > 12 * 3600e3 && !s.clientes.size) salas.delete(c); }, 600000);

servidor.listen(PORTA, () => console.log(`Sol das Caraíbas a correr em http://localhost:${PORTA}`));
