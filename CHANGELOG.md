# requirements-library

## 0.4.0

### Minor Changes

- cb24977: Kan driftes selv med Docker: eget image med Caddy, samme sikkerhetsregler som på GitHub Pages, og publisering til GHCR ved hver utgivelse.
- 4c3c506: Koblet bibliotekfil: biblioteket kan lagres i og synkroniseres med en fil på disk.
- 3344d7d: Ny fane «Personvern og lagring» i Innstillinger: hva som lagres lokalt og hvorfor, ingen telemetri, nettverksbruk (med råd om å bare importere fra URL-er du stoler på), når data forlater PC-en, informasjonskapsler og samtykke, og hvordan dataene slettes.

## 0.3.0

### Minor Changes

- 14cd107: Første versjon med versjonsnummer etter 0.2.0. Samler alt som er lagt til siden 0.2.0 (se `docs/changelog.md`, rader merket «Unreleased» til og med 2026-12-31): kravpakker med publiserte versjoner, prosjekter med grunnlag og endringsgjennomgang, tabeller og SVG-figurer i krav, utskrift og Word-eksport av kravpakker, eksport per fagområde (ZIP), «Gjennomgang» for utkast, søk og mulige duplikater, gjenoppretting av ulagrede utkast, kopiering av kravpakker og flere krav om gangen, sti-navigasjon, demomodus, bredere layout og mørk modus. Filformatet er 1.4 med automatisk oppgradering fra eldre filer.
- 253c404: Import fra URL (for sikkerhetskopier og for krav og kravpakker), med råd om å bare bruke kilder du stoler på. Ny importtype «Krav og kravpakker»: importer krav og kravpakker fra en annen fil eller et annet bibliotek, enten som de er eller med aktive krav som nye utkast til gjennomgang.
- 0d4e949: «Slett biblioteket» under Innstillinger › Bibliotek, bekreftet med bibliotekprefikset. «Last inn demobibliotek» finnes nå også i produksjon på startsiden når biblioteket er tomt, og starter «Demomodus». Demoverktøyene i Innstillinger («Tilbakestill forhåndsvisning», «Last inn demobibliotek», demomodus-panelet) er fjernet.

### Patch Changes

- 7fec178: Toppfeltet viser «Sist lagret» og «Sist eksportert» med sekunder, viser biblioteknavnet under «Kravbibliotek», og har ikke lenger «Endringer siden eksport» (det store varselbanneret dekker det).
- d8097b5: Lokale PR-bygg viser tittelen på PR-en i forhåndsvisningsbanneret og «Endringsinfo» med beskrivelse, changesets, commits og endringslogg. Produksjon er uendret.
- 84b652d: Prosjektsiden sender deg ikke lenger tilbake til prosjektet når du har gått videre til et krav eller en annen side.
