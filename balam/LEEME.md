# Balam: el laberinto
Juego 3D en primera persona de Wedjaguar Studios. Historia, personajes y criaturas originales. Three.js 0.187.0, sin compilación.

- `js/historia.js`: reparto (nombres y ropa), diálogos y guion de los cinco días. Empieza aquí para cambiar la historia.
- `js/persona.js`: cuerpos con esqueleto y animaciones por código. `js/balam.js`: criatura. `js/mundo.js`: escenario. `js/laberinto.js`: planos de los muros.
- `js/main.js`: jugador, reloj (5 min de día y 3 de noche), interfaz, guardado y calidad gráfica.
- `datos/gente.js`: cuerpos generados con `herramientas/gente.py` a partir de la malla base de MakeHuman/MPFB (CC0).
- `tex/`: texturas horneadas con `herramientas/hornea.py` a partir de ambientCG Rock023 y Ground037 (CC0).

Pruebas (Playwright): `pruebas/mapa.mjs`, `pruebas/logica.mjs a|b`, `pruebas/dia.mjs 1..5`, `pruebas/escenas.mjs <carpeta> <escena>`, `pruebas/medir.mjs`.

## Voces
- `voces/*.mp3` y `datos/voces.js` son generados: no los edites a mano. Si cambias un diálogo en `js/historia.js`, la frase nueva sale solo con texto hasta que la regeneres.
- Para regenerar: `node herramientas/lineas.mjs > lineas.json` y luego `herramientas/voces.py` (arriba explica su uso y ahí se elige la voz de cada personaje).
- Modelos usados, todos con uso comercial permitido: Kokoro v1.0 (Apache 2.0), Piper es_MX-claude (Apache 2.0), es_ES-davefx (CC0) y es_ES-sharvard (datos CC BY 3.0: hay que dar crédito a «Sharvard Corpus, Universidad de Edimburgo»).
