# Le 3 porte di Natale 🎄🚪

Un gioco in three.js: tre porte, tre prove da mamma. Superale tutte e tre per sbloccare i due buoni regalo.

1. **🥄 Pappa**: la bimba mangia e si sporca. Strofina il panno su faccina e manine (3 pappe).
2. **🌙 Nanna**: dondola la culla con un ritmo regolare (pulsanti ⬅️ ➡️, frecce della tastiera o inclinando il telefono). Se vai troppo veloce o a scatti, la bimba si sveglia.
3. **🧷 Cambio**: apri, togli, pulisci, cremina, pannolino nuovo, chiudi. Se il tempo finisce… pipì, e si ricomincia a pulire.

Le prove superate restano salvate nel browser; "Gioca ancora" le azzera.

## Come giocare
Serve un server web statico (i moduli ES non funzionano con `file://`):

```bash
python3 -m http.server 8000
# poi apri http://localhost:8000
```

Online: https://matteovalerio.github.io/Christmas-2026/

## File
- `index.html`, `style.css`
- `js/main.js`: porte, passaggio tra livelli, premio
- `js/core.js`: scena, camera, animazioni, particelle, audio, input
- `js/baby.js`: la bimba 3D; `js/dirt.js`: macchie e pulizia
- `js/hub.js`, `js/level-pappa.js`, `js/level-nanna.js`, `js/level-cambio.js`
- `vendor/`: three.js r187; `assets/`: i due buoni
