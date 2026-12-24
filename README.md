# TripSteps

Dansk rejseplanlægger og installerbar webapp (PWA), version 29.

## Start lokalt

Kør `python3 -m http.server 8000` i projektets rod og åbn [localhost:8000](http://localhost:8000/). Serveren indlæser `index.html`. Den statiske visning kræver intet byggetrin. Deling via link og QR-kode kræver serveren nedenfor. Brug HTTPS ved hosting for at understøtte offlinefunktioner.

En ny bruger starter uden rejser. [Åbn New York-eksemplet lokalt](http://localhost:8000/?rejse=new-york-2026) for at tilføje eller åbne testrejsen.

## Projektet

- `index.html`, `app.mjs` og `styles.css` indeholder startside, brugerflade og design.
- `domain.mjs` håndterer rejser, dage, steder, rejsepunkter og lokal lagring.
- `new-york.mjs` og `tests/seed.mjs` indeholder den medfølgende rejseplan.
- `sw.js` og `manifest.webmanifest` håndterer offlinefiler og installation.
- `vendor/pdfjs/` indeholder PDF.js med tilhørende skrifttyper, tegnkort og licenser.
- `tests/` indeholder automatiske tests. Kør `node --test tests/*.test.mjs` med Node.js 24.

Rejser gemmes lokalt i browseren for hver webadresse. Brug eksport og import under Indstillinger for at flytte en backup. Import erstatter eksisterende lokale rejser efter bekræftelse. Onlinesøgninger og ekstern navigation kræver netadgang.

## Deling af rejser i version 29

Vælg **Del rejse** for at oprette et link eller en QR-kode til en kopi af én rejse. Billeder og noter kan fravælges. Modtageren kan tilføje kopien uden at erstatte andre rejser. Der er ingen løbende synkronisering.

Linket gælder i syv dage. Under **Indstillinger → Aktive links** kan du deaktivere det på den enhed, hvor du oprettede det. Allerede importerede kopier bevares. Nøglen til den krypterede kopi ligger i linkets fragment. Behandl derfor hele linket som fortroligt.

### Byg og test serveren

```sh
node --test tests/*.test.mjs
bash scripts/build.sh
node scripts/validate-artifact.mjs
```

- `worker/index.js` håndterer deling og serverer klienten. Bygget samles i `dist/server/index.js` med de tilladte klientfiler fra roden og `vendor/`.
- Serveren kræver en Cloudflare R2-binding ved navn `BUCKET` og er beregnet til at køre bag den eksisterende private adgangskontrol. Udløb kontrolleres ved læsning. Gamle objekter ryddes op ved læsning eller oprettelse.
- `share-config.mjs` angiver adressen til delingslinks. Den skal svare til den installation, der betjener `/api/trips`. GitHub Pages alene kan ikke køre denne server.
- `tests/sharing.test.mjs` tester deling med simuleret lager. Projektets testrejse ligger fortsat i kildekoden.
