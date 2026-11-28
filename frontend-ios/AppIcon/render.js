// Esporta l'icona dell'app nelle tre varianti richieste da iOS 18+:
// chiara (default), scura e tinta (scala di grigi, il sistema la colora).
// Uso: node render.js <cartella di uscita>  —  vedi README.md
const { chromium } = require('playwright');
const path = require('path');

const out = process.argv[2];

// Geometria comune: tre dischi sovrapposti — più fonti che convergono — che
// dove si incontrano si fondono in un sole. È l'idea dell'app (una previsione
// sola da molte) e la tiene lontana dal sole-dietro-la-nuvola di ogni app meteo.
// Nessun angolo arrotondato e nessuna trasparenza: la maschera la applica iOS.
const centers = [[512.0, 450.0], [565.7, 543.0], [458.3, 543.0]];
const discs = (cols, op, blend) => centers
  .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="196" fill="${cols[i]}" fill-opacity="${op}" style="mix-blend-mode:${blend}"/>`)
  .join('');

// La corona di raggi: dodici tratti corti e arrotondati, che fanno del nucleo
// un sole senza aggiungere un'altra forma da leggere.
const rays = (color, op) => Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 - 90) * Math.PI / 180;
  const [r1, r2] = [318, 392];
  const p = (r) => [512 + Math.cos(a) * r, 512 + Math.sin(a) * r].map((v) => v.toFixed(1));
  const [x1, y1] = p(r1); const [x2, y2] = p(r2);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-opacity="${op}" stroke-width="34" stroke-linecap="round"/>`;
}).join('');

const variants = {
  light: `
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stop-color="#2F86F0"/><stop offset="1" stop-color="#0A3F9E"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="1024" fill="url(#sky)"/>
    ${rays('#FFE08A', 0.95)}
    <g style="isolation:isolate">${discs(['#FFD23F', '#FF8A3D', '#FF5C8A'], 0.92, 'screen')}</g>`,
  dark: `
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" stop-color="#132A52"/><stop offset="1" stop-color="#040A18"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="1024" fill="url(#sky)"/>
    ${rays('#FFC94D', 0.9)}
    <g style="isolation:isolate">${discs(['#FFC72C', '#FF7A2E', '#FF4D7E'], 0.9, 'screen')}</g>`,
  // Tinta: scala di grigi su nero. iOS ne usa la luminosità per applicare il
  // colore scelto dall'utente; le sovrapposizioni restano più chiare, così il
  // disegno si legge anche in un colore solo.
  tinted: `
    <rect width="1024" height="1024" fill="#000000"/>
    ${rays('#BDBDBD', 1)}
    <g style="isolation:isolate">${discs(['#7A7A7A', '#7A7A7A', '#7A7A7A'], 1, 'screen')}</g>`,
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  for (const [name, body] of Object.entries(variants)) {
    await page.setContent(`<html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${body}</svg></body></html>`);
    await page.screenshot({ path: path.join(out, `AppIcon-${name}.png`), omitBackground: false });
  }
  await browser.close();
})();
