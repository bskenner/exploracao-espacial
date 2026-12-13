# Exploração Espacial 🚀

Jogo de **exploração espacial e sobrevivência** no navegador, inspirado em **No Man's Sky**. Você é um explorador perdido em um universo gerado proceduralmente: cada *seed* cria um sistema estelar com cinco planetas, cada um com bioma, clima, cores de céu e solo, relevo, flora, fauna e recursos próprios. Saltos estelares levam a novos sistemas, então sempre há mais mundos para descobrir.

> Protótipo jogável em 3D (React + Three.js / React Three Fiber), feito com o Replit Agent.

## 🎮 Jogar online

O projeto fica hospedado no Replit: **https://replit.com/@bskenner86/exploracao-espacial**

## ✨ O que tem no jogo

- **Universo procedural**: sistemas com 5 planetas gerados a partir de uma seed (biomas como floresta de cristais, deserto de vidro, pântano bioluminescente…).
- **Climas variados**: ameno, gelado, tóxico, radioativo e superaquecido, cada um com sua temperatura.
- **Sobrevivência**: oxigênio, proteção contra perigos do ambiente (traje), vida, jetpack e combustível da nave. Em climas hostis os recursos caem mais rápido; sem oxigênio ou proteção, a vida diminui.
- **Mineração**: colete carbono, ferrita, sódio, oxigênio e combustível de plantas, cristais e depósitos.
- **Escaneamento e descobertas**: escaneie formas de vida e cataloge criaturas no diário de campo.
- **Crafting (montagem)**: recarga de oxigênio, escudo climático e combustível de nave.
- **Nave**: embarque, pilote, viaje entre os planetas do sistema e faça saltos para novos sistemas.
- **Salvamento automático** no navegador (localStorage).

## 🕹️ Controles

| Tecla | Ação |
| --- | --- |
| **W A S D** / setas | Andar ou pilotar a nave |
| **Mouse** | Olhar ao redor (clique duplo na cena para ativar) |
| **Espaço** | Jetpack / impulso vertical da nave |
| **Shift** | Impulso da nave / correr |
| **C** / **Ctrl** | Descer em voo |
| **Clique** | Minerar plantas e cristais / catalogar criatura visível |
| **E** | Escanear a próxima forma de vida |
| **F** | Embarcar / desembarcar da nave |
| **Tab** | Abrir mochila e montagem |
| **?** ou **H** | Abrir a ajuda de controles |
| **Esc** | Fechar janelas |

## 🛠️ Rodar localmente

O projeto é um monorepo **pnpm** (workspaces). Requer Node.js 20+ e pnpm.

```bash
# instalar dependências (use pnpm; npm/yarn são bloqueados pelo preinstall)
pnpm install

# rodar o jogo em modo desenvolvimento
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/3d-game run dev
# abra http://localhost:3000

# build de produção (saída em artifacts/3d-game/dist/public)
PORT=3000 BASE_PATH=/ pnpm --filter @workspace/3d-game run build
```

As variáveis `PORT` e `BASE_PATH` são obrigatórias para o servidor/build do Vite do jogo.

## 📁 Estrutura

- `artifacts/3d-game/`: o jogo (Vite + React + Three.js)
  - `src/game/engine.ts`: geração procedural, sobrevivência, mineração, crafting, viagens e salvamento
  - `src/pages/game.tsx`: cena 3D, controles e interface (HUD, mochila, carta estelar, ajuda)
- `artifacts/api-server/`, `lib/`: estrutura padrão do workspace Replit (API/DB), não usada pelo jogo diretamente
