# Sprites do jogo do 404 — guia de referência

Todos os sprites são **pixel art monocromática** desenhada em código no
[`sprites.ts`](./sprites.ts) usando um grid de pixels 1-bit:

- **Cor**: primeiro plano `#535353` (cinza do dino do Chrome) sobre fundo
  **transparente**. Nada de antialiasing — cada pixel é 1 ou 0.
- **Escala**: 1 pixel do grid = 1 pixel lógico do canvas (600x150). O
  ciclista tem 52x34; obstáculos ficam entre 12 e 50 px de altura.
- **Orientação**: o ciclista anda para a **direita**; os obstáculos são
  vistos de lado (a onça e o tatu olham para a esquerda, de frente para o
  ciclista).
- **Chão**: todos os obstáculos "de chão" têm a base na última linha do
  grid. O pássaro e o galho ficam no alto (o motor posiciona).
- **Quadros**: itens com 2 quadros são animados (pedal, asas, patas).
  Se substituir a arte, mantenha a MESMA quantidade de quadros e o MESMO
  tamanho de grid (ou ajuste as caixas de colisão `box(x, y, w, h)` junto).
- **Caixas de colisão** (hitboxes) acompanham cada sprite no final da
  função — são retângulos em coordenadas do grid.

## Ordem dos sprites (igual ao sprites.ts e ao sprites-preview.png)

| # | Nome | Grid | Quadros | O que é | Cenário | Mecânica |
|---|------|------|---------|---------|---------|----------|
| 1 | `ciclistaIdle` | 52x34 | 1 | Ciclista parado sobre a bike (pose de pedal) | — | tela inicial |
| 2 | `ciclistaRide` | 52x34 | 2 | Ciclista pedalando (pernas alternando o pedal) | — | estado normal |
| 3 | `ciclistaJump` | 52x34 | 1 | Ciclista no ar (pedais nivelados) | — | pulo |
| 4 | `ciclistaDuck` | 52x34 | 2 | Ciclista abaixado na posição aero (corpo esticado sobre o quadro) | — | passa por baixo do pássaro |
| 5 | `ciclistaWheelie` | 52x34 | 2 | Ciclista empinando (dar o grau): roda traseira no chão, dianteira no ar, tronco inclinado para trás | — | segurar ← |
| 6 | `ciclistaCrash` | 56x26 | 1 | Ciclista caído no chão com estrelas de tontura e bike tombada ao lado | — | depois de bater |
| 7 | `cavalete` | 22x25 | 1 | Cavalete zebrado de obra (bandeira diagonal + pernas em A) | cidade | pular |
| 8 | `cone` | 14x16 | 1 | Cone de trânsito com faixas refletivas e base larga | cidade | pular (pulinho resolve) |
| 9 | `buraco` | 30x10 | 1 | Buraco no asfalto: vala preta com borda esburacada | mata | pular (pulinho resolve) |
| 10 | `espinho` | 26x12 | 1 | Espinhos/mandacaru seco: 4 pontas de alturas diferentes saindo do chão | caatinga | pular (pulinho resolve) |
| 11 | `tatu` | 26x14 | 2 | Tatu de perfil (cabeça à esquerda, casco com faixas, cauda à direita, patinhas andando) | caatinga | pular |
| 12 | `tronco` | 34x14 | 1 | Tronco de árvore caído, casca listrada e anéis visíveis na ponta | mata | pular |
| 13 | `onca` | 40x18 | 2 | Onça pintada correndo (olhando para a esquerda, manchas no corpo, patas em galope) | mata | pular — e ela corre ao encontro do ciclista! |
| 14 | `carro` | 50x24 | 1 | Carro sedan estacionado de perfil (janelas, capô, farol, fresta de porta) | cidade | pular (salto cheio) |
| 15 | `galho` | 42x18 | 2 | Galho de árvore pendurado com folhas (reserva — fora das tabelas de spawn por ora) | — | abaixar/pular |
| 16 | `passaro` | 26x16 | 2 | Pássaro voando com asas batendo (bico à esquerda, cauda à direita) | todos | voa na altura da cabeça: abaixar ou pular |
| 17 | `rampa` | 36x14 | 1 | Rampa/cunha subindo da esquerda para a direita com listras | todos | salto automático; acelerando dá 360 |
| 18 | `cacto` | 18x30 | 1 | Cacto mandacaru (tronco + 2 braços) | fundo da caatinga | decoração (parallax) |
| 19 | `arvore` | 32x38 | 1 | Árvore com copa cheia | fundo da mata | decoração (parallax) |
| 20 | `predioA` | 36x64 | 1 | Prédio alto com antena e grade de janelas | fundo da cidade | decoração (parallax) |
| 21 | `predioB` | 26x44 | 1 | Prédio médio com grade de janelas | fundo da cidade | decoração (parallax) |
| 22 | `sol` | 18x18 | 1 | Sol com raios (círculo vazado) | caatinga | fixo no céu |
| 23 | `nuvem` | 48x15 | 1 | Nuvem fofa (desenhada em cinza claro `#c4c8ca`) | todos | decoração (céu) |

Além dos sprites, a fonte do placar é `DIGITS` (glifos 3x5: 0-9, H e I).

## Piso por cenário (texturas de 1200x8, geradas no engine.ts)

- **Caatinga**: terra seca — linha tracejada com lombadas e pedrinhas.
- **Mata Atlântica**: barro batido — linha grossa e irregular com sulcos e torrões.
- **Cidade**: asfalto — linha quase contínua com rachaduras e tiques de faixa de rolamento.

## Como previewar depois de editar

```sh
cd apps/web/app/components/Commom/not-found-game
node preview.mts   # gera sprites-preview.png (abre o arquivo para ver)
node ascii.mts     # imprime tudo em ASCII no terminal
```

O `sprites-preview.png` mostra cada sprite alinhado pela base (linha do
chão cinza) e as hitboxes em vermelho.
