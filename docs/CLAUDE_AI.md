# Claude in Smart Meteo

## Che cosa fa

| Funzione | Dove (iOS e web) | Accesso |
| --- | --- | --- |
| Racconto della giornata e confronto con la media 1991-2020 | Oggi, scheda «La giornata» | tutti |
| Previsione descrittiva a 48 ore, con la fiducia per fascia | tocco sulla scheda | tutti |
| Spiegazione dell'aria | Oggi › Qualità aria | tutti |
| Allerte in parole semplici, sopra il bollettino | iOS: foglio Allerte. Web: allerta espansa | tutti |
| Dove le fonti concordano o divergono | iOS: Oggi › Fonti dati. Web: Fonti | tutti |
| Domande aperte: previsione, storico dal 1940, consigli su corsa, bucato, orto | iOS: Oggi, fumetto in alto. Web: scheda «La giornata» | con accesso |

## Attivazione

1. Applicare `supabase/migrations/025_ai.sql`. Senza, il contatore non
   risponde e il backend rifiuta le richieste invece di spendere senza limite.
2. Creare una chiave su <https://platform.claude.com> e impostare lì anche un
   limite di spesa mensile.
3. Su Netlify, progetto `smart-meteo`: **Project configuration › Environment
   variables**, aggiungere `ANTHROPIC_API_KEY` come valore segreto, ambito
   Functions, poi rifare il deploy. In locale va in `backend/.env`.

`SUPABASE_SERVICE_ROLE_KEY` deve essere già impostata: tabelle e contatore sono
accessibili solo con quel ruolo.

Netlify ha un proprio AI Gateway che, dove è attivo, imposta da solo
`ANTHROPIC_API_KEY`. Una chiave impostata a mano ha la precedenza. Senza,
le funzioni potrebbero risultare accese e consumare i crediti di Netlify.

| Variabile | Predefinito | |
| --- | --- | --- |
| `CLAUDE_MODEL` | `claude-opus-5-6` | modello |
| `AI_BRIEFING_DAILY_LIMIT` | 60 | testi generati al giorno, in tutto |
| `AI_CHAT_USER_DAILY_LIMIT` | 20 | domande al giorno per utente |
| `AI_CHAT_DAILY_LIMIT` | 100 | domande al giorno, in tutto |

I limiti si azzerano a mezzanotte UTC; zero spegne la funzione. Contano i
tentativi, anche falliti.

## Quanto è attendibile la previsione

Claude non stabilisce probabilità né fiducia: le riceve già calcolate da
`backend/utils/reliability.ts`.

**Probabilità.** I termini seguono la scala della guida WMO sui servizi meteo
pubblici, basata su WMO/TD No. 1422: molto probabile 90-99%, probabile 70-89%,
più probabile che no 55-69%, una possibilità su due 45-54%, meno probabile che
no 30-44%, poco probabile 10-29%, molto poco probabile 1-9%. La scala
dell'IPCC usa soglie diverse («probabile» parte dal 66%): qui vale la prima.
La percentuale di una fascia è la massima fra le sue ore.

**Fiducia.** Parte da «alta» e scende di un livello per ogni dubbio, sempre
dichiarato: banda p10-p90 oltre 3 °C (due livelli oltre 6), pioggia fra 30 e
69%, indice temporali da 50 in su, fonti discordi, oppure accordo solo parziale
oltre le 24 ore. Le soglie sono una scelta di progetto e non vengono da uno
standard: `accuracy_samples` misura solo le condizioni attuali, quindi non si
possono ancora tarare sulla previsione a 24-48 ore.

**Ordine di grandezza.** Il Met Office dichiara corretta entro 2 °C circa il
92% delle massime del giorno dopo e il 73-77% di quelle a cinque giorni. Sono
dati britannici e non descrivono Smart Meteo, quindi non compaiono nell'app.

Fonti, lette attraverso i risultati di ricerca e non nei documenti integrali:
[guida WMO](https://old.wmo.int/extranet/pages/prog/amp/pwsp/documents/PWS_1_CFU.pdf),
[scala IPCC AR6](https://www.ipcc.ch/report/ar6/wg1/downloads/report/IPCC_AR6_WGI_SPM.pdf),
[Met Office, accuratezza](https://www.metoffice.gov.uk/about-us/who-we-are/accuracy).

## Storico

Open-Meteo Archive (ERA5), lo stesso archivio che verifica le fonti: dal 1940,
senza chiave, con qualche giorno di ritardo. È una rianalisi su griglia, non la
misura di una stazione, e Claude lo dice quando la usa. Le medie climatiche si
calcolano una volta per località e data, poi restano in cache.

## Dati inviati ad Anthropic

- **Testi:** solo dati meteo. Né coordinate né nome della località; le allerte
  possono però nominare la zona.
- **Domande:** la conversazione, il nome e le coordinate della località sullo
  schermo. App e web chiedono il consenso prima del primo invio. Il backend non
  salva le conversazioni.

Claude Opus 5.6 richiede che Anthropic conservi i dati per 30 giorni. Prima di
pubblicare vanno aggiornate l'informativa e le etichette sulla privacy
dell'App Store.
