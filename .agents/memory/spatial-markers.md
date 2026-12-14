---
name: Marcadores em cenas 3D
description: Evita erros de desmontagem ao alternar entre cenas 3D no jogo.
---

Em cenas React Three Fiber que alternam entre superfície e órbita, evite rótulos `Html` do Drei em objetos que são desmontados durante a troca. Use marcadores em meshes, como placas com textura de canvas, para manter os sinais dentro da árvore Three.js.

**Why:** A troca de cena desmontou os portals `Html` no meio do render e causou `Failed to execute 'removeChild'`; os rótulos em meshes eliminaram o erro.

**How to apply:** Para rótulos de POI ou objetos que atravessam transições de cena, renderize o texto em textura ou geometria Three.js e evite um root DOM separado.
