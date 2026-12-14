# Mundo Avesso

Jogo 3D de navegador em português do Brasil, focado em exploração espacial livre e sobrevivência. Sistemas e planetas são gerados a partir de uma seed; cada mundo combina clima, bioma, terreno, recursos, flora, fauna e locais de interesse.

## Recursos

- Exploração a pé em primeira/terceira pessoa, com corrida, jetpack e suporte de vida.
- Mineração de plantas e minerais, catálogo de descobertas, mochila e receitas de crafting.
- Pontos de interesse com estruturas físicas, marcador de sinal, saque e lore; cada local pode ser coletado uma vez por expedição.
- Decolagem contínua da superfície até a órbita, voo livre em 3D, aproximação e pouso em planetas do sistema.
- Sistemas navegáveis com planetas atmosféricos, anéis gerados por planeta, campo de estrelas e nebulosas; saltos usam combustível e exibem um efeito de warp.
- Nave low-poly com propulsores luminosos e câmera suave em terceira pessoa.
- Drones sentinelas aparecem quando o alerta sobe, patrulham e disparam; o pulso defensivo pode desativá-los temporariamente.
- Sons sintetizados no navegador, com efeitos de campo, motores, sentinelas, warp e ambiente.
- Qualidade gráfica Baixa, Média e Alta, sensibilidade do mouse e volume de áudio.
- Salvamento automático no `localStorage`; dados antigos continuam carregando com os novos valores padrão de opções.

## Executar

Na raiz do workspace:

```sh
pnpm --filter @workspace/3d-game run dev
```

Para validar os pacotes do workspace:

```sh
pnpm run typecheck
pnpm run build
```

O jogo não precisa de servidor ou conta externa. O progresso fica no armazenamento local do navegador.

## Controles

| Tecla/ação | A pé | Nave |
| --- | --- | --- |
| `W A S D` ou setas | Andar | Pilotar em 3D |
| `Espaço` | Jetpack | Ganhar altitude |
| `C` | Descer com o jetpack | Perder altitude |
| `Shift` | Correr | Impulso |
| `Mouse` | Olhar ao redor | Mirar e orientar |
| Clique duplo na cena | Ativar captura do mouse | Ativar captura do mouse |
| Clique esquerdo | Minerar o alvo visível | — |
| `E` | Saquear sinal próximo; sem sinal ao alcance, escanear | Escanear |
| `Q` | Disparar pulso defensivo | Disparar pulso defensivo |
| `F` | Embarcar e iniciar a decolagem | Pousar ao se aproximar de um planeta |
| `M` | Abrir mapa do sistema | Abrir mapa do sistema |
| `R` | Abrir locais de interesse | Abrir locais de interesse |
| `U` | Abrir aprimoramentos | Abrir aprimoramentos |
| `O` | Abrir qualidade, sensibilidade e áudio | Abrir qualidade, sensibilidade e áudio |
| `Tab` | Abrir mochila e montagem | Abrir mochila e montagem |
| `?` ou `H` | Abrir ajuda | Abrir ajuda |
| `Esc` | Fechar painel ou menu | Fechar painel ou menu |

O pulso `Q` consome uma carga fabricada com recursos. O pouso automático começa ao chegar perto o suficiente de um planeta; `F` também inicia o pouso quando a nave está dentro do alcance.
