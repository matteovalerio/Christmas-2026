# Le 3 porte di Natale 🎄🚪

Un gioco in three.js: tre porte, tre prove da mamma. Superale tutte e tre per sbloccare i due buoni regalo.

1. **🥄 Pappa**: la bimba mangia e si sporca. Strofina il panno su faccina e manine.
2. **🌙 Nanna**: dondola la culla con un ritmo regolare (pulsanti ⬅️ ➡️, frecce della tastiera o inclinando il telefono). Se vai troppo veloce o a scatti, la bimba si sveglia.
3. **🧷 Cambio**: apri, togli, pulisci, cremina, pannolino nuovo, chiudi. Se il tempo finisce… pipì, e si ricomincia a pulire.

**Due giri**
- Giro 1: le 3 prove così come sono → si apre il **regalo n°1**.
- Giro 2: le stesse 3 prove con il **fratellone** 👦 che si affaccia chiedendo attenzioni. Va toccato 3 volte (o si tocca il suo fumetto) prima che finisca la pazienza, altrimenti fa i capricci: lancia la pappa, sveglia la bimba o fa perdere 6 secondi al cambio → si apre il **regalo n°2**. Alla fine i buoni si possono scaricare.

I progressi restano salvati nel browser; "Gioca ancora" azzera tutto.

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
- `js/sdf.js`: mini kit di scultura (forme fuse insieme e trasformate in mesh al caricamento)
- `js/shapes.js`: materiali (pelle, stoffa, pelliccia), tubi morbidi, luci, neve; `js/decor.js`: stanze, alberi, cielo, orsetto
- `js/face.js`: il volto animato (occhi, palpebre, sopracciglia, bocca), comune ai due bimbi
- `js/baby.js`: la bimba 3D; `js/dirt.js`: macchie e pulizia
- `js/kid.js`: il modello del fratellone e i suoi gesti; `js/brother.js`: quando arriva, cosa chiede, i capricci
- `js/hub.js`: la baita con le tre porte; `js/level-pappa.js`, `js/level-nanna.js`, `js/level-cambio.js`
- `vendor/`: three.js r187; `assets/`: i due buoni
