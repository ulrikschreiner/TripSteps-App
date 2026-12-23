# TripSteps

Dansk rejseplanlægger og installerbar webapp (PWA), version 28.

## Start lokalt

Kør `python3 -m http.server 8000` i projektets rod og åbn [localhost:8000](http://localhost:8000/). Serveren indlæser `index.html`. Der er intet byggetrin. Brug HTTPS ved hosting for at understøtte offlinefunktioner.

En ny bruger starter uden rejser. [Åbn New York-eksemplet lokalt](http://localhost:8000/?rejse=new-york-2026) for at tilføje eller åbne testrejsen.

## Projektet

- `index.html`, `app.mjs` og `styles.css` indeholder startside, brugerflade og design.
- `domain.mjs` håndterer rejser, dage, steder, rejsepunkter og lokal lagring.
- `new-york.mjs` og `tests/seed.mjs` indeholder den medfølgende rejseplan.
- `sw.js` og `manifest.webmanifest` håndterer offlinefiler og installation.
- `vendor/pdfjs/` indeholder PDF.js med tilhørende skrifttyper, tegnkort og licenser.
- `tests/` indeholder automatiske tests. Kør `node --test tests/*.test.mjs` med Node.js 24.

Rejser gemmes lokalt i browseren for hver webadresse. Brug eksport og import under Indstillinger for at flytte en backup. Import erstatter eksisterende lokale rejser efter bekræftelse. Onlinesøgninger og ekstern navigation kræver netadgang.
