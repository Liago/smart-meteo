# Changelog

Tutte le modifiche rilevanti di Smart Meteo, nel formato di
[Keep a Changelog](https://keepachangelog.com/it/1.1.0/).

Il progetto segue il [versionamento semantico](https://semver.org/lang/it/):
`MAJOR.MINOR.PATCH`, con un numero di build monotono accanto — App Store
Connect rifiuta un archivio con una build già caricata, quindi la build non si
azzera mai, nemmeno quando cambia la versione.

La versione vive in `version.json` in radice ed è **una sola** per le tre
piattaforme: backend, web e iOS. Come si cambia: `docs/VERSIONING.md`.

## [Non rilasciato]

### Modificato

- **Pesi delle fonti:** WeatherAPI e WorldWeatherOnline, che sembrano servire lo
  stesso dato, ora si dividono il peso quando rispondono entrambe e per la
  fiducia contano come una voce sola. Se una delle due manca, o tace su una
  grandezza, l'altra pesa per intero.

### Corretto

- **Pesi delle fonti:** due letture della stessa località nella stessa ora
  facevano rifiutare al database tutti i confronti della giornata. Ora ne resta
  una sola per fonte e ora.
- **Pesi delle fonti:** le previsioni, in UTC, venivano confrontate con le
  temperature osservate in ora locale, cioè con un'ora diversa. Ora entrambe
  sono in UTC.
- **Pesi delle fonti:** l'errore medio leggeva al massimo le prime 1000 righe.
  Ora legge tutti i confronti della finestra di 30 giorni.

## [1.6.0] — 2026-12-28 (build 7)

### Aggiunto

- **Claude anche sul web,** con le stesse funzioni dell'app iOS: la giornata
  raccontata in «Oggi», le prossime 48 ore con la fiducia di ogni fascia, le
  spiegazioni di aria, allerte e fonti, e le domande aperte per chi ha
  l'accesso. Senza `ANTHROPIC_API_KEY` sul backend non compare nulla.

### Cambiato

- **Web:** quando c'è il racconto di Claude, la scheda a fasce mostra solo i
  consigli. Se il racconto manca, torna intera.

## [1.5.0] — 2026-12-28 (build 6)

### Aggiunto

- **Claude nell'app iOS.** Dettagli, costi e configurazione in `docs/CLAUDE_AI.md`.
  - **La giornata:** in «Oggi» una scheda racconta il tempo da adesso in poi.
    Un tocco apre la previsione descrittiva a 48 ore, divisa in fasce, con la
    fiducia di ciascuna e il confronto con la media 1991-2020.
  - **Spiegazioni:** l'aria, le allerte e l'accordo fra le fonti, ciascuna
    nella propria schermata. Il bollettino ufficiale resta sempre visibile.
  - **Domande aperte:** «Nel 1985 oggi com'era il tempo a Rimini?», con dati
    dal 1940. Serve l'accesso, e c'è un limite giornaliero.
- **Backend:** `GET /api/ai/status`, `GET /api/ai/briefing`,
  `POST /api/ai/chat` e la migrazione 025. Senza `ANTHROPIC_API_KEY` tutto
  resta spento e l'app non mostra nulla.

### Cambiato

- **iOS, il dettaglio orario passa al linguaggio del revamp.** Era l'ultima
  schermata con la grafica di settembre: freccia indietro in un quadratino,
  titolo grande in grassetto, testi a dimensione fissa e grigi fissi.
  - **Navigazione:** è un foglio con la barra di sistema. Il titolo è il
    dato e il sottotitolo il giorno. Il dato si cambia dal menu del titolo,
    lo stesso gesto del nome della località in «Oggi». La «x» chiude.
  - **Giorni:** pillole su due righe, sigla del giorno e numero, con il
    giorno scelto pieno nell'accento della condizione.
  - **Grafici:** una card per sezione. La lettura dell'ora è allineata a
    sinistra come sulla curva di «Oggi»: valore grande, ora nell'accento,
    contesto sotto. Le metriche con due grafici (pioggia, temporali)
    intitolano ciascuna card. Il codice dei grafici non cambia, cambiano
    solo font e colori degli assi, e la guida dell'ora selezionata prende
    l'accento.
  - **Testo e colori:** stili di testo di sistema (Dynamic Type) e colori
    semantici, quindi chiaro e scuro funzionano senza eccezioni.

## [1.4.0] — 2026-11-29 (build 5)

### Aggiunto

- **Web, «Personalizza» in Per te.** Si accende e si spegne ogni scheda;
  la scelta resta in `localStorage`, come la potenza del fotovoltaico. Si
  salvano le schede spente, così una scheda nuova compare da sola. L'ordine
  resta quello della rilevanza di oggi, e il numero accanto alla voce conta
  solo le schede accese. Le schede nascoste sono dichiarate per nome in
  fondo alla sezione, e con tutte spente la sezione resta, per poterle
  riaccendere.
- **Web, impostazioni su telefono.** Un'icona a ingranaggio
  nell'intestazione apre un foglio con «Aspetto», le schede di Per te e la
  gestione fonti. Prima su telefono «Aspetto» non c'era, perché stava solo
  nella barra laterale.
- **Web, errore medio nella gestione fonti.** Una colonna nuova mostra lo
  scarto medio di ogni fonte dalla temperatura osservata, da
  `GET /api/accuracy`, con il numero di confronti. Sotto la soglia dei 20
  confronti dichiara che il dato non pesa ancora. «Peso effettivo» è ora il
  peso statico per il moltiplicatore dell'accuratezza, cioè quello con cui
  la fonte entra davvero nella media. Se l'accuratezza non risponde, la
  tabella resta usabile.

## [1.3.0] — 2026-11-29 (build 4)

### Cambiato

- **Web, revamp completo della UI** (dal canvas «Smart Meteo Web — Revamp»).
  Il tema unico scuro «Notte» lascia il posto a colori semantici chiari e
  scuri, che seguono il sistema; la voce «Aspetto» nella barra laterale lo
  forza su Chiaro o Scuro, e uno script nel `<head>` lo applica prima del
  primo disegno. La navigazione è quella dell'app iOS: Oggi, Settimana, Per
  te e Località nella barra laterale su desktop e in una barra dei tab su
  telefono, con Fonti e account nel gruppo secondario. Le voci sono link con
  `aria-current`, non più linguette.
- **Web, Oggi.** Temperatura e condizione sul fondo pagina, con massima,
  minima e percepita, e una riga su domani che apre la settimana. Accanto ci
  sono le allerte e la pioggia minuto per minuto. Sotto: le prossime 12 ore
  con la temperatura scritta sotto la curva, sei riquadri (vento in km/h,
  pioggia di oggi, umidità, UV, qualità dell'aria, pressione con un
  giudizio), la giornata con i consigli, e «Sole e luna» accanto
  all'affidabilità delle fonti. I riquadri aprono il dettaglio orario sulla
  loro metrica. Le tessere girevoli non ci sono più: la qualità dell'aria,
  l'unico dato con un dettaglio vero, stava sul retro delle precipitazioni.
- **Web, tutte le allerte sono visibili in Oggi**, non solo le severe: il
  badge dell'intestazione che nascondeva le gialle è stato tolto.
- **Web, Settimana.** Elenco dei giorni con le barre sulla scala della
  settimana e, accanto, il dettaglio del giorno scelto: le ore ogni tre,
  pioggia, vento massimo, UV e «Ora per ora». Oggi è la prima riga, come su
  iOS; ieri resta fuori, scelto per data.
- **Web, Per te.** La scheda più rilevante occupa la riga intera, e le
  schede assenti sono dichiarate («Mare: località nell'entroterra»).
- **Web, gestione fonti e accesso** sul nuovo linguaggio. Le fonti stanno in
  una tabella divisa in modelli numerici, servizi meteo e riferimento, con
  interruttori `role="switch"`. Nell'accesso il pulsante resta spento con i
  campi vuoti, l'email viene ripulita dagli spazi e i due errori Supabase
  più frequenti sono tradotti.

- **iOS, «Prossime ore» torna alla curva.** Al posto della striscia di
  colonne c'è di nuovo la curva da trascinare del ridisegno di settembre, sul
  nuovo linguaggio: stili di testo di sistema, colori adattivi e il glifo
  dell'ora toccata accanto al numero. La curva mostra la forma della giornata,
  che le colonne obbligavano a ricostruire a mente.
- **iOS, «Sole e luna».** La tessera «Tramonto» diventa una card a tutta
  larghezza: alba, tramonto e ore di luce a sinistra; sorgere e tramonto della
  luna, fase e illuminazione a destra. Al suo posto nella griglia c'è la
  visibilità.

### Aggiunto

- **Web, sezione Località**: ricerca, posizione attuale e i luoghi salvati,
  con azioni sempre visibili (imposta come casa, rimuovi). Prima i luoghi
  stavano solo nel menu della ricerca, con una «x» che compariva al
  passaggio del mouse, quindi su telefono non compariva mai.

- **iOS, dettaglio della qualità dell'aria.** Toccando la tessera si apre un
  foglio con l'indice, la frase di sintesi e un inquinante per riga (PM2.5,
  PM10, NO₂, O₃, CO, SO₂): nome per esteso, origine tipica, valore e barra
  verso la soglia OMS 2021. Le soglie stanno in un registro solo
  (`AirPollutant`), che ora legge anche `WeatherDescriptionEngine`.

## [1.2.0] — 2026-11-28 (build 3)

### Cambiato

- **iOS, nuova icona dell'app.** Tre dischi caldi sovrapposti, come più fonti
  che convergono, che dove si incontrano si fondono nel nucleo di un sole, con
  una corona di raggi su un cielo blu. Sostituisce il sole corallo su fondo
  crema del ridisegno di settembre, che il revamp aveva tolto dal resto
  dell'app. Il formato è quello a dimensione unica, con le varianti scura e
  tinta per le schermate Home di iOS 18+. Il sorgente e lo script di
  generazione sono in `frontend-ios/AppIcon/`.
- **Dipendenze:** aggiornati i lockfile di radice, backend e web (29 PR di
  Dependabot), fra cui Next 16.1.6 → 16.4.6, axios 1.13 → 1.20 e
  fast-xml-parser 5.5 → 5.12.
- **iOS, revamp completo della UI sul linguaggio nativo.** Dal design approvato
  nel canvas «Smart Meteo iOS — Revamp».
  - **Navigazione:** la dashboard unica, con quattro sezioni collassabili e la
    barra laterale, diventa una `TabView` di sistema con quattro tab: Oggi,
    Settimana, Per te, Località. Su iOS 26 la barra è il vetro di sistema e si
    rimpicciolisce scorrendo.
  - **Colori:** fondo e superfici passano ai colori semantici di sistema, quindi
    chiaro e scuro arrivano senza altro lavoro. L'app non forza più la modalità
    chiara: nelle Impostazioni c'è la nuova voce «Aspetto» (Automatico, Chiaro,
    Scuro). La condizione meteo non tinge più l'intera pagina: vive nei glifi
    multicolori e nell'accento (tab bar, link, grafici).
  - **Tipografia:** SF Pro con gli stili di testo di sistema, quindi Dynamic
    Type sulle schermate nuove. Il serif New York esce.
  - **Oggi:** la condizione senza card in cima, poi le allerte, il nowcast al
    minuto (solo quando c'è pioggia in vista), la striscia delle prossime ore
    con alba e tramonto, sei tessere (vento, umidità, UV, aria, pressione,
    tramonto) e la concordanza delle fonti. Il nome della località è un menu
    del titolo: salva, imposta come casa, cambia località.
  - **Settimana:** oggi è la prima riga. Un giorno si apre sulle sue fasce
    orarie, i millimetri e le raffiche. Le barre usano **la scala della
    settimana** invece di −5…40 °C: a novembre la scala fissa schiacciava sette
    giorni in un quarto della barra.
  - **Per te:** le schede in colonna, **ordinate per rilevanza** con gli stessi
    punteggi del web (`ForYouRelevance`, porting di `lib/dashboard.ts`).
    L'ordine scelto dall'utente resta come spareggio. Le schede accese ma senza
    niente da dire sono nominate in fondo.
  - **Località:** posizione attuale, preferiti (casa in cima, scorrimento per
    togliere o impostare casa) e ricerca nel campo nativo. Sostituisce il
    foglio di ricerca e la schermata dei preferiti.
  - **Impostazioni:** un elenco raggruppato solo, dall'ingranaggio di «Oggi»:
    account, unità, schede, avvisi personali, fonti, aspetto, notifiche,
    versione.
  - **Allerte e accesso:** restyling sullo stesso linguaggio.
  - **Varianti della testata:** «Foglio» e «Tessere» escono, la hero è una sola.

### Corretto

- **iOS: la build falliva con «Type 'HeroText' has no member 'wind'».**
  Spostando gli helper della testata era stata tolta la funzione usata dal
  dettaglio orario.
- **iOS: «Posizione attuale» dopo una ricerca.** `currentLocation` è la
  località visualizzata, non il GPS: il nuovo `AppState.useDeviceLocation()`
  torna alla posizione vera del dispositivo.
- **iOS, dettaglio orario: le barre uscivano dal grafico** sulla metrica
  «Percepita». `BarMark(x:y:)` ancora la colonna a **zero**, non al fondo
  dell'asse, e Swift Charts non ritaglia i segni all'area del grafico: la
  percepita è l'unica metrica a barre il cui dominio non parte da zero — una
  giornata fra 18 e 24 gradi su un asse da 0 sarebbe una fila di barre quasi
  identiche — quindi le colonne partivano da 0 °C, circa duecento punti sotto
  il bordo inferiore, e venivano disegnate sopra le tessere di riepilogo e la
  nota in fondo alla scheda. Ora la barra parte dal fondo del dominio, come ha
  sempre fatto l'SVG del web (`baselineY`), i valori fuori scala vengono
  limitati al dominio invece di uscire dal riquadro, e l'area del grafico è
  ritagliata come rete di sicurezza.
- **iOS: il minimo dell'asse seguiva l'unità solo al primo disegno.** Le
  sezioni sono `static let`, inizializzate una volta per processo: il minimo
  garantito di millimetri, vento e UV restava congelato nell'unità in vigore al
  primo accesso al dettaglio orario, mentre le etichette di fascia si
  convertivano a ogni disegno. Chi passava ai nodi si ritrovava un asse alto
  50 **nodi** con le barre schiacciate in fondo e le fasce alla quota
  sbagliata. Ora il minimo si valuta a ogni disegno.

### Aggiunto

- `MetricScaleTests` su iOS: geometria delle barre (fondo dell'asse, valori
  fuori scala, dominio della percepita) e minimo dell'asse che segue l'unità.

## [1.1.0] — 2026-09-17 (build 2)

Primo rilascio con un meccanismo di versioning: la versione dichiarata era
ferma a `1.0 (1)` da centoquattordici commit, cioè dall'inizio del progetto, e
copriva tutto quello che è elencato qui sotto.

### Aggiunto

- **Versioning unificato**: `version.json` in radice come sorgente di verità,
  `scripts/version.mjs` che la riversa su tre `package.json`, sul progetto
  Xcode e su due moduli TypeScript generati, e `npm run version:check` a
  guardia del disallineamento (gira nelle suite di backend e web).
- `GET /api/version` e i campi `version` / `build` su `GET /api/health`: dopo
  un rilascio si può distinguere il deploy andato a buon fine dalla funzione
  precedente ancora in caldo.
- La versione dell'app in fondo alla dashboard web.
- `AppInfo` su iOS (`Core/Config/AppInfo.swift`): versione e build lette dal
  bundle, da un punto solo invece che da due proprietà statiche di una
  schermata di impostazioni.

### Modificato

- La risposta di `GET /` distingue `api` (il contratto degli endpoint, `v1`)
  da `version` (la build che sta rispondendo): erano lo stesso campo.

### Contenuto del rilascio

Il lavoro accumulato sotto `1.0 (1)`, in ordine cronologico inverso:

- Dashboard web riorganizzata in un blocco a colpo d'occhio più quattro
  sezioni (Oggi, Settimana, Per te, Fonti), con la sezione aperta nell'hash
  dell'URL e le schede «Per te» ordinate per rilevanza invece che per ordine
  nel JSX.
- «Ieri» tolto dalla settimana su iOS, web e widget: quattro consumatori di
  `daily` sbagliavano in quattro modi diversi, compreso l'hero della dashboard
  che mostrava i valori del giorno prima nei numeri più grandi dello schermo.
- Unità di misura funzionanti su iOS (°C/°F, km/h · m/s · mph · nodi, mm/in),
  con le soglie di classificazione lasciate nelle unità canoniche.
- Ridisegno iOS: dashboard, schermate secondarie, accesso e impostazioni su un
  unico linguaggio, con le sette schede contestuali attivabili in «Per te».
- Parità iOS sulle funzioni prima solo web: fonti e indice di consenso,
  pollini, banda d'incertezza dell'ensemble, fotovoltaico, cielo, mare e
  indici per le attività.
- Allerte personali a soglia (backend + iOS), sette metriche con orizzonte
  scelto dall'utente.
- Nuovi blocchi della previsione: rischio temporali, quota neve e gelate,
  giardino e suolo, resa fotovoltaica, qualità del tramonto e osservazione
  del cielo, stato del mare, indici per le attività, nowcast minuto per minuto.
- Accuratezza delle fonti misurata sulle **osservazioni** invece che sul
  consenso, con MAE su finestra mobile di 30 giorni.
- Open-Meteo interrogato un modello alla volta: ICON-D2, ICON-EU, ECMWF IFS,
  Météo-France e GFS entrano nell'aggregazione come fonti indipendenti.

## [1.0.0] — build 1

Versione iniziale, mai incrementata: previsione aggregata da nove fonti,
dashboard web, app iOS nativa e allerte meteo.

[Non rilasciato]: https://github.com/Liago/smart-meteo/compare/v1.6.0...HEAD
[1.6.0]: https://github.com/Liago/smart-meteo/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Liago/smart-meteo/releases/tag/v1.5.0
[1.2.0]: https://github.com/Liago/smart-meteo/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Liago/smart-meteo/releases/tag/v1.1.0
