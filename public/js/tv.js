import { PORTOS, MERCADORIAS, CONTRATOS, MANOBRAS, MISSOES, COMPANHIAS } from '/shared/dados.js';
import { A, $, el, esc, ligar, criarMapa, companhia, retratoDe, NOMES_FASE, sincronizar, segundosAte, fmtTempo, toast } from '/js/comum.js';

const params = new URLSearchParams(location.search);
let codigo = (params.get('sala') || '').toUpperCase();
let ultimo = null; let sala = null;
const mapa = criarMapa($('#mapa'));

const rede = ligar((m) => {
  if (m.t === 'credenciais') {
    codigo = m.codigo;
    if (m.adminToken) localStorage.setItem('sol_admin_' + m.codigo, m.adminToken);
    history.replaceState(null, '', '/tv?sala=' + m.codigo);
  }
  if (m.t === 'estado') { sincronizar(m.sala.agora); sala = m.sala; ultimo = m.vista; desenhar(); }
  if (m.t === 'erro') { toast(m.msg, true); if (/encontrei/.test(m.msg)) { codigo = ''; history.replaceState(null, '', '/tv'); rede.enviar({ t: 'criar' }); } }
}, () => {
  if (codigo) rede.enviar({ t: 'ecra', codigo, adminToken: localStorage.getItem('sol_admin_' + codigo) || undefined });
  else rede.enviar({ t: 'criar' });
});

$('#maisBot').onclick = () => rede.enviar({ t: 'adicionarBot' });
$('#iniciar').onclick = () => rede.enviar({ t: 'iniciar', perfil: $('#perfil').value });
$('#avancar').onclick = () => rede.enviar({ t: 'avancar' });

function desenhar() {
  const v = ultimo;
  $('#codigo').textContent = sala ? `Sala ${sala.codigo}` : '';
  $('#barraAdmin').classList.toggle('oculto', !sala?.admin || !v || v.fase === 'terminado');
  // lobby
  $('#lobby').classList.toggle('oculto', !!v);
  if (!v) return desenharLobby();
  $('#ronda').textContent = `Ronda ${v.ronda} de ${v.rondasTotal}`;
  $('#fase').textContent = NOMES_FASE[v.fase] || v.fase;
  mapa.atualizar(v);
  desenharAcontecimento(v); desenharPlacar(v); desenharMercado(v); desenharContratos(v); desenharRegisto(v);
  desenharCombates(v); desenharFim(v);
}

function desenharLobby() {
  const url = `${location.origin}/?sala=${sala.codigo}`;
  $('#codigoGrande').textContent = sala.codigo;
  $('#url').textContent = url.replace(/^https?:\/\//, '');
  const qr = `/qr?u=${encodeURIComponent(url)}`; if ($('#qr').getAttribute('src') !== qr) $('#qr').src = qr;
  $('#contagem').textContent = `(${sala.lobby.length}/12)`;
  const ul = $('#listaLobby'); ul.innerHTML = '';
  for (const j of sala.lobby) {
    const c = companhia(j.companhia);
    ul.appendChild(el(`<li style="--c:${c.cor}"><img class="retrato" src="${retratoDe(j.companhia)}" alt=""><div>${esc(j.nome)}${j.bot ? ' 🤖' : ''}<br><small style="opacity:.75">${esc(c.nome)}</small></div></li>`));
  }
  $('#adminLobby').classList.toggle('oculto', !sala.admin);
  const n = sala.lobby.length;
  $('#dicaLobby').textContent = n < 2 ? 'São precisos pelo menos 2 jogadores. Podes juntar bots para testar.' : `Modo ${n <= 2 ? 'Duelo (6 rondas)' : n <= 6 ? 'Companhias Rivais (8 rondas)' : 'Grande Conselho (7 rondas)'}.`;
}

function desenharAcontecimento(v) {
  const a = v.acontecimento; if (!a) return;
  $('#acontecimento').innerHTML = `<img src="${A.icone(a.arte)}" alt=""><div><h3>${esc(a.nome)}</h3><div>${esc(a.desc)}</div></div>`;
}

function desenharPlacar(v) {
  const p = $('#placar'); p.innerHTML = '';
  const ordem = [...v.jogadores].sort((a, b) => b.pontosPublicos - a.pontosPublicos);
  const espera = ['negociacao', 'planeamento', 'combate', 'acontecimento', 'resolucao'].includes(v.fase);
  for (const j of ordem) {
    const c = companhia(j.companhia);
    const infl = Object.values(j.influencia).reduce((a, b) => a + b, 0);
    p.appendChild(el(`<div class="jog" style="--c:${c.cor}">
      <img class="retrato" src="${retratoDe(j.companhia)}" alt="">
      <div><div class="nome">${esc(j.nome)} ${espera && j.pronto ? '<span class="ok">✔</span>' : ''} ${v.prioridade[0] === j.id ? '<span title="Prioridade nesta ronda">⚓</span>' : ''}</div>
        <div class="det"><span>★ ${j.prestigio}</span><span>Influência ${infl}</span><span>Entrepostos ${j.entrepostos.length}</span><span>Contratos ${j.contratos}</span><span>Descobertas ${j.descobertas}</span><span>Cartas ${j.cartas}</span></div></div>
      <div class="pl">${j.pontosPublicos}<small>PL visíveis</small></div></div>`));
  }
}

function desenharMercado(v) {
  const m = $('#mercado'); m.innerHTML = '';
  for (const [id, p] of Object.entries(PORTOS)) {
    const mk = v.mercado[id];
    const proc = '<div class="proc">' + Object.entries(mk.procura).map(([mer, d]) => `<span class="${d.restante ? '' : 'esgotado'}" title="${MERCADORIAS[mer].nome}: compra até ${d.restante}"><img src="${A.merc(mer)}" alt="">${d.preco}🪙${d.restante < 4 ? `<small>×${d.restante}</small>` : ''}</span>`).join('') + '</div>';
    m.appendChild(el(`<div class="porto"><h4>${esc(p.nome)}</h4>
      <div class="linha prod ${mk.stock ? '' : 'esgotado'}" title="Produz ${MERCADORIAS[p.produz].nome}"><img src="${A.merc(p.produz)}" alt=""><span>${MERCADORIAS[p.produz].origem}🪙</span><span>stock ${mk.stock}</span></div>${proc}</div>`));
  }
}

function desenharContratos(v) {
  const c = $('#contratos'); c.innerHTML = '';
  for (const k of v.contratos) c.appendChild(el(`<div class="contrato"><img src="${A.merc(k.mercadoria)}" alt=""><div><b>${k.qtd} ${esc(MERCADORIAS[k.mercadoria].nome)}</b></div><div>→ ${esc(PORTOS[k.porto].nome)}</div><div>${k.moedas}🪙${k.prestigio ? ` · ★${k.prestigio}` : ''}</div></div>`));
  if (!v.contratos.length) c.appendChild(el('<div style="opacity:.7">Não há mais contratos.</div>'));
}

function desenharRegisto(v) {
  const r = $('#registo'); r.innerHTML = '';
  for (const e of v.registo.slice(-7).reverse()) r.appendChild(el(`<div class="${e.tipo}">R${e.ronda} · ${esc(e.texto)}</div>`));
}

function desenharCombates(v) {
  const mostrar = (v.fase === 'combate' || v.fase === 'resolucao') && v.combates.length;
  $('#combates').classList.toggle('oculto', !mostrar || (v.fase === 'resolucao' && segundosAte(sala.prazo) !== null && segundosAte(sala.prazo) < 12));
  if (!mostrar) return;
  const nome = (id) => v.jogadores.find((j) => j.id === id)?.nome ?? 'Navio sem bandeira';
  const comp = (id) => v.jogadores.find((j) => j.id === id)?.companhia;
  let html = `<h2>${v.fase === 'combate' ? 'Combate naval! Os capitães escolhem a manobra em segredo…' : 'Resultado dos combates'}</h2>`;
  for (const c of v.combates) {
    const navA = v.navios.find((n) => n.id === c.navioA), navD = v.navios.find((n) => n.id === c.navioD);
    const r = c.resultado;
    const man = (m) => m ? `<div class="man"><img src="${A.icone(MANOBRAS[m].icone)}" alt="">${MANOBRAS[m].nome}</div>` : '<div class="man">?</div>';
    html += `<div class="duelo">
      <div class="lado">${c.atacante ? esc(nome(c.atacante)) : 'Navio sem bandeira'}<img class="n" src="${A.navio(navA?.tipo || 'corsario', 'e')}" alt="">${r ? man(r.manobraA) : ''}</div>
      <div class="vs">⚔</div>
      <div class="lado">${esc(nome(c.defensor))}<img class="n" src="${A.navio(navD?.tipo || 'escuna', 'o')}" alt="">${r ? man(r.manobraD) : ''}</div></div>
      ${r ? `<p><b>${esc(r.texto)}</b></p>` : ''}`;
  }
  $('#combatesConteudo').innerHTML = html;
}

function desenharFim(v) {
  $('#fim').classList.toggle('oculto', v.fase !== 'terminado');
  if (v.fase !== 'terminado' || !v.resultado) return;
  const cab = ['', 'Capitão', 'Prestígio', 'Entrepostos', 'Política', 'Missão', 'Dinheiro', 'Descobertas', 'Contratos', 'Total'];
  let html = `<h1 style="text-align:center">${v.resultado.filter((l) => l.posicao === 1).map((l) => esc(l.nome)).join(' e ')} ${v.resultado.filter((l) => l.posicao === 1).length > 1 ? 'partilham a vitória!' : 'vence o Sol das Caraíbas!'}</h1>
    <table><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr>`;
  for (const l of v.resultado) {
    const p = l.pontos;
    html += `<tr class="${l.posicao === 1 ? 'primeiro' : ''}"><td>${l.posicao}.º</td><td><img class="retrato" style="width:2.4vw;height:2.4vw" src="${retratoDe(l.companhia)}" alt=""> ${esc(l.nome)}<br><small>${esc(l.missaoNome)} ${l.missaoOk ? '✔' : '✘'}</small></td>
      <td>${p.prestigio}</td><td>${p.entrepostos}</td><td>${p.politica}</td><td>${p.missao}</td><td>${p.dinheiro}</td><td>${p.descobertas}</td><td>${p.contratos}</td><td><b style="font-size:1.4vw">${p.total}</b></td></tr>`;
  }
  html += '</table>';
  if (sala?.admin) html += '<div style="text-align:center;margin-top:1vw"><button class="botao" id="novaPartida">Nova partida com os mesmos capitães</button></div>';
  $('#fimConteudo').innerHTML = html;
  $('#novaPartida')?.addEventListener('click', () => rede.enviar({ t: 'novaPartida' }));
}

setInterval(() => { if (sala) $('#relogio').textContent = fmtTempo(segundosAte(sala.prazo)) || '—'; }, 250);
