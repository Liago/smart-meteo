# Icona dell'app

Tre dischi caldi sovrapposti — più fonti che convergono — che dove si
incontrano si fondono nel nucleo di un sole, con una corona di raggi. È l'idea
di Smart Meteo (una previsione sola da molte fonti) ed evita di proposito il
sole-dietro-la-nuvola su cielo blu, che è l'icona di Meteo di Apple.

`render.js` genera le tre varianti a 1024 px che iOS 18+ chiede nel formato a
dimensione unica: chiara, scura e tinta (scala di grigi su nero, che il sistema
colora). Niente angoli arrotondati e niente trasparenza: la maschera la applica
iOS.

```bash
cd frontend-ios/AppIcon
mkdir -p out && NODE_PATH=$(npm root -g) node render.js out
cp out/AppIcon-*.png ../smart-meteo/smart-meteo/Assets.xcassets/AppIcon.appiconset/
```

Serve Playwright con Chromium. Lo script usa solo SVG e CSS (`mix-blend-mode:
screen`), quindi qualunque Chromium recente dà lo stesso risultato.
