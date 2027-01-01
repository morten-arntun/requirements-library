# requirements-library

## 0.6.0

### Minor Changes

- 30eb9e5: Kravpakker som er utkast kan nå inneholde krav som er utkast. «Hent krav fra andre» uten historikk tar derfor med kravene i pakkene. En pakke kan bare publiseres når alle kravene i den er godkjent.
- ea24f4a: Tydeligere eksport: «Sikkerhetskopi – alt, for deg selv» og «Del med andre», filnavn med organisasjon, bibliotek, type og tidspunkt, og et nytt spørsmål i Hjelp om forskjellen på sikkerhetskopi og delingsfil.
- 28dbe53: Filformat 1.6. Krav hentet med «Hent krav fra andre» får «Opprinnelse» (bibliotek, organisasjon, kode og versjon i kilden, og importdato), vist på kravet og i Gjennomgang. «Del med andre» tar aldri med utkast, og tar bare med prosjekter når du krysser av for «Ta med prosjekter». Filer i 1.5 migreres automatisk.
- 30eb9e5: Ny import: «Gjenopprett mitt bibliotek» og «Hent krav fra andre». Delingsfiler og andres sikkerhetskopier kan ikke gjenopprette. Hent krav fra andre med sjekkbokser per kravpakke og fagområde, bare publiserte versjoner, valg mellom «Med historikk» og «Bare siste versjon, som utkast», kobling til egne fagområder, og opprett eget bibliotek hvis du ikke har et.
- 1240ec4: Import og eksport bruker bare JSON-filer. «Eksporter per fagområde (ZIP)» er fjernet, og ZIP-filer og enkeltfiler fra den eksporten kan ikke lenger importeres. Bruk en sikkerhetskopi eller delingsfil; datarepoer må bytte til én JSON-fil.

### Patch Changes

- c309939: Hjelp: nytt spørsmål om historikk og synk med Git via koblet bibliotekfil, med egen guide i docs/git-sync.md.

## 0.5.0

### Minor Changes

- ad25ee7: Hjelp-fane under Innstillinger med ti vanlige spørsmål og svar.
- 719d4ff: Kom i gang-kort på den tomme bibliotekssiden: start med egne krav, prøv demomodus eller importer fil/URL. Demoknappen starter nå Demomodus (med banner og «Avslutt demomodus») også i PR-bygg og utviklingsserver.
- 59a0a7c: Organisasjon/utgiver på biblioteket og Ansvarlig enhet på kravpakkeversjoner. Filformat 1.5; eldre filer oppgraderes automatisk ved import.

### Patch Changes

- d408725: Kom i gang-kortet lenker til Hjelp. Fanene under Innstillinger kan åpnes direkte via adressen, f.eks. #/settings?tab=help.
- 62e5a69: Lisens: MIT.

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
