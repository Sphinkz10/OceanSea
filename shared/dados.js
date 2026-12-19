// Sol das Caraíbas — dados da partida experimental (regras V2.1).
// Valores marcados "TESTE" são propostas iniciais para afinar com o simulador.

export const MERCADORIAS = {
  alimentos:   { nome: 'Alimentos',   origem: 1, procura: 2, icone: 'icone_pao' },
  madeira:     { nome: 'Madeira',     origem: 2, procura: 3, icone: 'icone_madeira' },
  acucar:      { nome: 'Açúcar',      origem: 2, procura: 4, icone: 'icone_cana' },
  ferro:       { nome: 'Ferro',       origem: 3, procura: 5, icone: 'icone_ferro' },
  rum:         { nome: 'Rum',         origem: 3, procura: 5, icone: 'icone_garrafa' },
  tecidos:     { nome: 'Tecidos',     origem: 3, procura: 5, icone: 'icone_tecido' },
  especiarias: { nome: 'Especiarias', origem: 4, procura: 7, icone: 'icone_especiarias' },
  perolas:     { nome: 'Pérolas',     origem: 5, procura: 8, icone: 'icone_perola' },
};

// x, y em percentagem do mapa (16:9).
export const PORTOS = {
  PR: { nome: 'Porto Real',       produz: 'tecidos',     procura: ['acucar', 'rum', 'especiarias', 'perolas'], tipo: 'Grande mercado',       arte: 'sc_ilhas_porto_real', x: 30, y: 40, escala: 1.25 },
  SB: { nome: 'Santa Brisa',      produz: 'acucar',      procura: ['ferro', 'tecidos', 'madeira'],             tipo: 'Agricultura',          arte: 'sc_ilhas_canavial',   x: 12, y: 72, escala: 1.0 },
  BF: { nome: 'Baía do Ferro',    produz: 'ferro',       procura: ['alimentos', 'madeira', 'rum'],             tipo: 'Construção naval',     arte: 'mina',                x: 10, y: 20, escala: 1.0 },
  IC: { nome: 'Ilha da Caveira',  produz: 'rum',         procura: ['alimentos', 'ferro', 'tecidos'],           tipo: 'Contrabando',          arte: 'sc_ilhas_caveira',    x: 72, y: 22, escala: 1.0 },
  IP: { nome: 'Ilha das Pérolas', produz: 'perolas',     procura: ['alimentos', 'tecidos', 'madeira'],         tipo: 'Comércio de luxo',     arte: 'perolas',             x: 66, y: 80, escala: 1.0 },
  SC: { nome: 'São Cristóvão',    produz: 'madeira',     procura: ['ferro', 'acucar', 'alimentos'],            tipo: 'Fortaleza',            arte: 'forte',               x: 45, y: 14, escala: 1.0 },
  IE: { nome: 'Ilha Esmeralda',   produz: 'alimentos',   procura: ['tecidos', 'ferro', 'rum'],                 tipo: 'Exploração',           arte: 'cascata',             x: 36, y: 82, escala: 1.0 },
  TO: { nome: 'Tortuga',          produz: 'rum',         procura: ['acucar', 'perolas', 'especiarias', 'alimentos'], tipo: 'Refúgio independente', arte: 'contrabando', x: 51, y: 52, escala: 1.0 },
  IN: { nome: 'Ilha da Névoa',    produz: 'especiarias', procura: ['alimentos', 'madeira', 'rum'],             tipo: 'Descobertas',          arte: 'templo',              x: 89, y: 52, escala: 1.0 },
};

// TESTE: 15 ligações. Diâmetro do grafo = 3 (nenhum porto fica a mais de 3 rondas de outro).
export const ROTAS = [
  ['PR', 'SB'], ['PR', 'BF'], ['PR', 'SC'], ['PR', 'TO'],
  ['SB', 'BF'], ['SB', 'IE'], ['BF', 'SC'], ['SC', 'IC'],
  ['SC', 'TO'], ['TO', 'IE'], ['TO', 'IP'], ['TO', 'IC'],
  ['IE', 'IP'], ['IP', 'IN'], ['IC', 'IN'],
];

export const rotaId = (a, b) => [a, b].sort().join('-');

// TESTE: stock e produção do porto produtor.
export const MERCADO = { stockInicial: 6, producao: 3, stockMax: 9, procuraPorRonda: 4 };

export const INICIO = { dinheiro: 12, carga: 3, casco: 3, artilharia: 1, manobra: 2, tripulacao: 1, cartas: 2 };

export const CUSTOS = {
  entreposto: 6, influenciar: 2, espiar: 1, reparar: 2, recuperacao: 3,
  // TESTE: custos de recrutamento.
  recrutar: {
    navio:      { custo: 10, nome: 'Nova escuna', desc: 'Segundo navio (máx. 2) no porto atual' },
    artilharia: { custo: 4,  nome: 'Canhões',     desc: '+1 artilharia (máx. 3)' },
    casco:      { custo: 4,  nome: 'Reforço do casco', desc: '+1 casco máximo e repara 1 (máx. 5)' },
    tripulacao: { custo: 3,  nome: 'Tripulação',  desc: '+1 tripulação (máx. 3)' },
    porao:      { custo: 4,  nome: 'Porão maior', desc: '+1 capacidade de carga (máx. 5)' },
  },
};

export const LIMITES = { entrepostos: 2, influencia: 3, navios: 2, armazem: 3, artilharia: 3, cascoMax: 5, tripulacao: 3, carga: 5 };

export const ACOES = {
  comprar:     { nome: 'Comprar',          icone: 'icone_moeda',     desc: 'Compra até 3 unidades da mercadoria produzida no porto' },
  vender:      { nome: 'Vender',           icone: 'icone_mercado',   desc: 'Vende até 3 unidades de uma mercadoria procurada' },
  investir:    { nome: 'Investir',         icone: 'icone_armazem',   desc: 'Constrói um entreposto (6 moedas, exige influência ou licença)' },
  explorar:    { nome: 'Explorar',         icone: 'icone_oculo',     desc: 'Explora um local de descoberta do porto' },
  influenciar: { nome: 'Influenciar',      icone: 'icone_selo',      desc: '+1 influência no porto (2 moedas)' },
  espiar:      { nome: 'Espiar',           icone: 'icone_chave',     desc: 'Descobre dinheiro, carga e uma carta de um rival (1 moeda)' },
  atacar:      { nome: 'Atacar',           icone: 'icone_raio',      desc: 'Interceta um navio no mesmo porto ou na mesma rota' },
  reparar:     { nome: 'Reparar',          icone: 'icone_martelo',   desc: '+2 casco (2 moedas; 1 moeda na Baía do Ferro)' },
  recrutar:    { nome: 'Recrutar',         icone: 'icone_estaleiro', desc: 'Novo navio ou melhoria' },
  contrato:    { nome: 'Cumprir contrato', icone: 'icone_pergaminho', desc: 'Entrega a carga exigida por um contrato público' },
  licenca:     { nome: 'Licença',          icone: 'icone_selo',      desc: '' },
};

export const MANOBRAS = {
  bombardear: { nome: 'Bombardear', icone: 'icone_raio',  desc: 'Tenta causar danos no casco inimigo' },
  manobrar:   { nome: 'Manobrar',   icone: 'icone_leme',  desc: 'Evita ataques e melhora a posição' },
  abordar:    { nome: 'Abordar',    icone: 'icone_corda', desc: 'Tenta capturar carga ou forçar rendição' },
  retirar:    { nome: 'Retirar',    icone: 'icone_vela',  desc: 'Tenta escapar ao confronto' },
};

export const CARTAS = {
  informador:   { nome: 'Informador',        fase: 'planeamento', alvo: 'jogador', icone: 'icone_oculo',     desc: 'Quando o planeamento termina, vês as ordens do rival escolhido antes do combate.' },
  vento:        { nome: 'Vento Favorável',   fase: 'planeamento', alvo: 'navio',   icone: 'icone_vela',      desc: 'O navio escolhido ignora a penalização meteorológica desta ronda.' },
  contrabandista:{ nome: 'Contrabandista',   fase: 'planeamento', alvo: 'nenhum',  icone: 'icone_barril',    desc: 'Nesta ronda, uma venda pode ser clandestina: vendes uma mercadoria em qualquer porto que não a produza, ao preço de procura e sem limite de procura.' },
  reparacao:    { nome: 'Reparação Rápida',  fase: 'qualquer',    alvo: 'navio',   icone: 'icone_martelo',   desc: 'O navio escolhido recupera 1 ponto de casco de imediato.' },
  mensageiro:   { nome: 'Mensageiro',        fase: 'negociacao',  alvo: 'nenhum',  icone: 'icone_carta',     desc: 'Permite um acordo registado adicional nesta ronda.' },
  bandeira:     { nome: 'Falsa Bandeira',    fase: 'planeamento', alvo: 'nenhum',  icone: 'icone_tubarao',   desc: 'As tuas interceções desta ronda ficam anónimas até à resolução.' },
  contacto:     { nome: 'Contacto no Porto', fase: 'planeamento', alvo: 'nenhum',  icone: 'icone_caneca',    desc: 'Influenciar custa menos 1 moeda nesta ronda.' },
  cartanautica: { nome: 'Carta Náutica',     fase: 'qualquer',    alvo: 'nenhum',  icone: 'icone_mapa',      desc: 'Revela a recompensa de um local de mistério e dá-te uma pista.' },
};

// Seis locais de descoberta. requisito: { moedas, mercadoria, pista }.
export const DESCOBERTAS = {
  destrocos:   { nome: 'Enseada dos Destroços', porto: 'SB', arte: 'cemiterio',   misterio: false, requisito: {},                       recompensa: { moedas: 4, carta: 1 },                         desc: '4 moedas e 1 carta de intriga' },
  observatorio:{ nome: 'Observatório Antigo',   porto: 'SC', arte: 'observatorio',misterio: false, requisito: { moedas: 2 },            recompensa: { pista: 1, prestigio: 1 },                      desc: '1 pista e 1 prestígio' },
  cascata:     { nome: 'Cascata Esmeralda',     porto: 'IE', arte: 'arco_iris',   misterio: false, requisito: { mercadoria: 'alimentos' }, recompensa: { pista: 1, carta: 1, moedas: 2 },          desc: '1 pista, 1 carta de intriga e 2 moedas' },
  recife:      { nome: 'Recife de Coral',       porto: 'IP', arte: 'coral',       misterio: false, requisito: { moedas: 1 },            recompensa: { carga: { perolas: 2 } },                       desc: '2 pérolas' },
  gruta:       { nome: 'Gruta da Caveira',      porto: 'IC', arte: 'gruta',       misterio: true,  requisito: {},                       recompensa: { artefacto: 'Cálice Amaldiçoado', prestigio: 1, moedas: 3 }, desc: 'Artefacto raro, 1 prestígio e 3 moedas' },
  templo:      { nome: 'Templo Submerso',       porto: 'IN', arte: 'idolo',       misterio: true,  requisito: { pista: 1 },             recompensa: { artefacto: 'Ídolo do Sol', prestigio: 2 },     desc: 'Artefacto raro e 2 prestígio' },
};

// TESTE: baralho de contratos públicos (3 visíveis de cada vez).
export const CONTRATOS = [
  { id: 'c1',  porto: 'SC', mercadoria: 'acucar',      qtd: 3, moedas: 9,  prestigio: 0 },
  { id: 'c2',  porto: 'IC', mercadoria: 'tecidos',     qtd: 2, moedas: 9,  prestigio: 0 },
  { id: 'c3',  porto: 'PR', mercadoria: 'especiarias', qtd: 2, moedas: 13, prestigio: 1 },
  { id: 'c4',  porto: 'BF', mercadoria: 'madeira',     qtd: 3, moedas: 8,  prestigio: 0 },
  { id: 'c5',  porto: 'IN', mercadoria: 'alimentos',   qtd: 3, moedas: 7,  prestigio: 0 },
  { id: 'c6',  porto: 'TO', mercadoria: 'perolas',     qtd: 2, moedas: 15, prestigio: 1 },
  { id: 'c7',  porto: 'SB', mercadoria: 'ferro',       qtd: 2, moedas: 9,  prestigio: 0 },
  { id: 'c8',  porto: 'IP', mercadoria: 'madeira',     qtd: 2, moedas: 6,  prestigio: 0 },
  { id: 'c9',  porto: 'IE', mercadoria: 'rum',         qtd: 2, moedas: 9,  prestigio: 0 },
  { id: 'c10', porto: 'PR', mercadoria: 'rum',         qtd: 3, moedas: 13, prestigio: 1 },
  { id: 'c11', porto: 'SC', mercadoria: 'ferro',       qtd: 3, moedas: 13, prestigio: 1 },
  { id: 'c12', porto: 'TO', mercadoria: 'acucar',      qtd: 3, moedas: 10, prestigio: 0 },
];

// TESTE: acontecimentos (um por ronda).
export const ACONTECIMENTOS = [
  { id: 'tempestade', nome: 'Tempestade',          arte: 'icone_tempestade',     desc: 'Uma tempestade varre a rota {rota}. Os navios que a atravessarem sofrem 1 dano.', tipo: 'tempestade' },
  { id: 'furacao',    nome: 'Furacão',             arte: 'icone_remoinho',  desc: 'Um furacão ameaça {porto}. Os navios que lá chegarem sofrem 1 dano.', tipo: 'furacao' },
  { id: 'festa',      nome: 'Festa em {porto}',    arte: 'icone_sino', desc: 'As mercadorias procuradas em {porto} pagam +1 moeda nesta ronda.', tipo: 'festa' },
  { id: 'colheita',   nome: 'Colheita farta',      arte: 'icone_ananas', desc: 'Todos os portos produzem +2 unidades nesta ronda.', tipo: 'colheita' },
  { id: 'escassez',   nome: 'Escassez de {merc}',  arte: 'icone_ampulheta',     desc: '{merc} paga +2 moedas em todos os portos que a procuram nesta ronda.', tipo: 'escassez' },
  { id: 'patrulha',   nome: 'Patrulha real',       arte: 'icone_forte', desc: 'A armada vigia {porto}: as interceções nesse porto falham.', tipo: 'patrulha' },
  { id: 'calmaria',   nome: 'Calmaria',            arte: 'icone_sol',      desc: 'Um mar sereno. Sem efeitos especiais.', tipo: 'calmaria' },
  { id: 'nevoeiro',   nome: 'Nevoeiro',            arte: 'icone_nuvem',   desc: 'O nevoeiro cobre o arquipélago: as interceções só são válidas em porto.', tipo: 'nevoeiro' },
  { id: 'regata',     nome: 'Regata do Governador',arte: 'icone_trofeu', desc: 'O primeiro a cumprir um contrato público nesta ronda recebe +1 prestígio.', tipo: 'regata' },
  { id: 'feira',      nome: 'Feira de {porto}',    arte: 'icone_mercado',      desc: '{porto} compra até 6 unidades de cada mercadoria procurada nesta ronda.', tipo: 'feira' },
];

export const MISSOES = {
  sombras:    { nome: 'Mercador das Sombras', desc: 'Concluir contratos públicos em dois portos diferentes e realizar uma venda clandestina. Começas com a carta Contrabandista.' },
  diplomata:  { nome: 'Diplomata',            desc: 'Obter influência em cinco portos e concluir um acordo registado com outro jogador.' },
  corsario:   { nome: 'Corsário',             desc: 'Vencer uma interceção e terminar com um navio operacional.' },
  cartografo: { nome: 'Cartógrafo',           desc: 'Descobrir três locais e recuperar um artefacto raro.' },
  senhor:     { nome: 'Senhor dos Portos',    desc: 'Construir dois entrepostos e liderar politicamente um porto.' },
  rotas:      { nome: 'Mestre das Rotas',     desc: 'Transportar mercadorias por quatro ligações marítimas diferentes e concluir um contrato público.' },
};

// Identidade visual de cada companhia (modelo de navio + retrato + cor).
export const COMPANHIAS = [
  { id: 'escuna',   nome: 'Companhia do Sol',      cor: '#2f7fd6', retrato: 'pessoas_navegante' },
  { id: 'brigue',   nome: 'Casa Escarlate',        cor: '#d23a2e', retrato: 'pessoas_barba' },
  { id: 'galeao',   nome: 'Coroa de Ébano',        cor: '#3b3b46', retrato: 'pessoas_governador' },
  { id: 'caravela', nome: 'Rubi do Atlântico',     cor: '#b5193f', retrato: 'pessoas_coral' },
  { id: 'paquete',  nome: 'Ouro de Sevilha',       cor: '#e2b13c', retrato: 'pessoas_mercador' },
  { id: 'chalupa',  nome: 'Laranja Mecânica',      cor: '#e27a2a', retrato: 'pessoas_ruivo' },
  { id: 'balandra', nome: 'Violeta dos Mares',     cor: '#7a46c2', retrato: 'pessoas_mascara' },
  { id: 'corsario', nome: 'Irmandade da Lua',      cor: '#1d2b4a', retrato: 'pessoas_corsario' },
  { id: 'nau',      nome: 'Velas Brancas',         cor: '#d9d4c4', retrato: 'pessoas_indigo' },
  { id: 'almirante',nome: 'Almirantado Azul',      cor: '#174f8f', retrato: 'pessoas_governadora' },
  { id: 'falua',    nome: 'Mercadores do Turbante',cor: '#2aa198', retrato: 'pessoas_turbante' },
  { id: 'bote',     nome: 'Pescadores do Recife',  cor: '#8a6a3a', retrato: 'pessoas_piloto' },
];

export const MODOS = {
  duelo:    { nome: 'Duelo',             min: 2, max: 2,  rondas: 6 },
  rivais:   { nome: 'Companhias Rivais', min: 3, max: 6,  rondas: 8 },
  conselho: { nome: 'Grande Conselho',   min: 7, max: 12, rondas: 7 },
};

export const modoPara = (n) => n <= 2 ? 'duelo' : n <= 6 ? 'rivais' : 'conselho';

export const TEMPOS = { negociacao: 180, planeamento: 90, combate: 30 };

// Afinação do equilíbrio aprovada a 19/12/2026 (o manual V2.1 tinha: 10 moedas por PL, sombras 3 portos sem carta,
// diplomata 3 portos, corsário 2 vitórias, senhor 2 portos liderados, rotas 2 contratos).
export const EQUILIBRIO = { moedasPorPL: 6, influenciaProgressiva: 0, sombrasComCarta: true, diplomataPortos: 5, sombrasPortos: 2, rotasContratos: 1, corsarioVitorias: 1, senhorPortos: 1 };
if (typeof process !== 'undefined' && process.env && process.env.EQ) Object.assign(EQUILIBRIO, JSON.parse(process.env.EQ));
