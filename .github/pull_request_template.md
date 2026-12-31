## Hva og hvorfor

<!-- Kort: hva endres, og hvorfor. Avgjørelser tatt i PR-en. -->

## Sjekkliste

- [ ] Én sak per PR, uavhengig av andre åpne PR-er
- [ ] Changeset lagt til (`npx changeset`): major / minor / patch, eller `npx changeset --empty` for kun docs/tester/CI
- [ ] Tester lagt til eller oppdatert; CI er grønn
- [ ] Docs oppdatert (`docs/`, `AGENTS.md` ved endret arbeidsflyt)
- [ ] UI-tekst på både engelsk og norsk (`src/i18n/sections/*.en.ts` og `*.nb-NO.ts`)
- [ ] Skjermbilde for synlige UI-endringer
- [ ] Testet lokalt: `npm run pr:try -- <n>`
