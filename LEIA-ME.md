# Sol das Caraíbas · protótipo jogável (regras V2.1)

Jogo multijogador de estratégia, comércio e pirataria para 2 a 12 capitães. Cada pessoa joga no telemóvel. Uma TV, tablet ou portátil mostra o mapa partilhado, sem informação secreta.

## Como pôr a correr

Precisa de Node.js 20 ou mais recente.

```
npm install
npm start
```

Depois:

1. Abre `http://<endereço-do-computador>:8080/tv` na TV ou no portátil. Aparece o código da sala e um QR.
2. Cada jogador lê o QR com o telemóvel (ou abre `http://<endereço>:8080` e escreve o código).
3. Na TV, carrega em **+ Bot** se quiseres completar a mesa e depois em **Içar velas!**

Os telemóveis têm de estar na mesma rede Wi-Fi que o computador. Também se pode criar a sala só num telemóvel ("Criar sala aqui"), sem TV.

Variáveis opcionais: `PORT` (porta, por omissão 8080) e `DADOS_DIR` (pasta onde as salas ficam guardadas, para sobreviverem a um reinício).

## O que está implementado

- **As seis fases da ronda:** acontecimento e mercado, negociação (3 min), planeamento (90 s), movimento animado, combate e resolução. Há também perfis de tempo rápido e "sem relógio".
- **Modos:** Duelo (2 jogadores, 6 rondas), Companhias Rivais (3–6, 8 rondas) e Grande Conselho (7–12, 7 rondas).
- **Mapa:** 9 ilhas com os nomes do manual e 15 rotas.
- **Movimento:** uma ligação por ronda, revelada em simultâneo.
- **Ações:** as 10 ações principais, com falha sem custo quando a condição muda e prioridade rotativa.
- **Mercado:** tabela de preços do manual, stock e produção por porto, e procura limitada a 4 unidades por ronda.
- **Entrepostos:** armazém de 3 cargas, desconto na primeira compra e prestígio no primeiro contrato.
- **Influência:** de 0 a 3 por porto, liderança política e licenças comerciais (concedidas por acordo).
- **Descobertas:** 6 locais, incluindo 2 mistérios com recompensa escondida e o Templo, que exige uma pista.
- **Combate:** 4 manobras secretas, a matriz do manual, artilharia (+1 dano), abordagem por tripulação, incapacitação e regresso ao porto seguro com custo de 3 moedas ou dívida.
- **Acordos registados:** moedas, carga, licenças e pacto de não agressão, com limite por ronda.
- **Intriga e missões:** 24 cartas de intriga (8 efeitos, 3 cópias) e 6 missões secretas, reveladas no fim.
- **Pontos de Legado:** as 7 fontes com os máximos do manual (34 PL no total) e os desempates.
- **Bots:** para completar mesas e para testes.

## Valores de teste que eu escolhi

O manual deixa estes pontos em aberto. Estão todos em `shared/dados.js` e mudam-se num minuto.

- **Ligações entre ilhas:** 15 rotas, e nenhum porto fica a mais de 3 rondas de outro.
- **Mercado:** stock inicial de 6, produção de +3 por ronda, máximo de 9.
- **Recrutamento:** nova escuna por 10 moedas (máximo de 2 navios). Canhões, reforço do casco e porão maior custam 4, e tripulação custa 3. Na Baía do Ferro tudo custa menos 1, e a reparação também.
- **Contratos públicos:** baralho de 12, com 3 visíveis de cada vez.
- **Acontecimentos:** 10 tipos (tempestade, furacão, festa, colheita, escassez, patrulha, calmaria, nevoeiro, regata e feira).
- **Dinheiro:** 6 moedas valem 1 PL (o manual V2.1 dizia 10; alterado a 19/12/2026 com as missões, ver EQUILIBRIO em shared/dados.js).
- **Informador:** revela as ordens do rival quando o planeamento termina, antes do combate. No manual dizia "próxima ronda".

## Simulador de equilíbrio

```
npm run simular              # 500 partidas, 4 bots
node sim/simular.js 300 6    # 300 partidas, 6 bots
npm test                     # 100 partidas de 2 a 12 jogadores + exemplo do manual
```

## Estrutura

- `shared/dados.js`: todos os números das regras
- `shared/motor.js`: o motor de regras (puro, com semente)
- `shared/bots.js`: os bots
- `server/servidor.js`: o servidor HTTP e WebSocket com as salas
- `public/`: a TV (`tv.html`), o telemóvel (`index.html`) e a arte (WebP dos pacotes originais)

## Versão Godot (em curso)

O jogo está a passar para Godot 4.8: primeiro em 2D com os ecrãs de referência, depois com o mundo 3D no mesmo projeto.

- `godot/regras/` — regras, bots e simulador em GDScript. `dados.gd` é gerado a partir de `shared/dados.js` (`npm run godot:dados`), que continua a ser a fonte única dos valores das regras.
- `godot/cenas/` — ecrãs. Hoje: menu principal (ecrã de referência 01-Menu) e a partida a solo sobre o mapa (ecrã de referência 02-Mapa): destino, ações no porto, cartas, combate e resultados.
- `godot/testes/jogar_partida.gd` — joga uma partida inteira carregando nos botões reais e tira capturas (precisa de ecrã: `xvfb-run`).
- `godot/arte/ecras/` — os 8 ecrãs de referência.
- `godot/testes/testar.gd` — `npm run godot:test`: 40 partidas comparadas texto a texto com a versão JS, 100 partidas de invariantes e o exemplo do manual.
- `npm run godot:web` — exporta para `public/godot/` (sem threads, para funcionar no Safari do iPhone). O servidor serve-a em `/godot/`.

A versão web original (`/`) fica online como referência até a versão Godot a igualar.

## Jogar com amigos, cada um no seu telemóvel

No jogo em `/godot/`: Nova partida, Com amigos. Quem cria a sala recebe um código de 4 letras e pode partilhar a ligação (`/godot/?sala=ABCD`). O servidor de salas (`server/servidor.js`) é o árbitro: cada telemóvel recebe o estado sem os segredos dos outros e só envia as suas decisões. Se a rede cair, o jogo volta a ligar-se sozinho e recupera o lugar.

Testes: `node sim/jogadores-rede.mjs` joga uma partida inteira com telemóveis simulados; `godot/testes/jogar_rede.gd` entra numa sala e joga pela interface real.
