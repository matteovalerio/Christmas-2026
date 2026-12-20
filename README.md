# Pappa di Natale 🎄👶

Un piccolo gioco in three.js: la bimba mangia la pappa e si sporca. Strofina il panno
su faccina e manine per pulirla. Dopo 3 pappe si sbloccano i due buoni regalo.

## Come giocare
Apri `index.html` da un server web statico (i moduli ES non funzionano aprendo il file con `file://`):

```bash
python3 -m http.server 8000
# poi apri http://localhost:8000
```

Funziona anche con GitHub Pages (Settings → Pages → branch). Funziona con mouse e touch.

## File
- `index.html`, `style.css`, `game.js`: il gioco
- `vendor/`: three.js r187 (incluso nel repo, nessun CDN necessario)
- `assets/`: i due buoni mostrati come premio
