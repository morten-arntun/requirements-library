/**
 * Demo library for «Demomodus» (production, own storage namespace), PR previews and the dev server.
 * Built at runtime with the app's own domain operations, so it always matches the current data
 * model of the build that loads it. Most content is made up; a few requirements are short
 * quotations from public guidelines by Statsbygg (PA 5601, PA 5602) and Bergen kommune
 * («Automatisering og SD-anlegg»), with the source in `sourceReference`. Projects are fictional.
 */
import { applyChangeSet } from '../core/changeset'
import { emptyCollections, type Author, type LibraryData } from '../core/models'
import { SVG_POLICY_VERSION } from '../core/svg/policy'
import { createPackage, createPackageRevision, editDraft as editPackage, publishPackageVersion } from '../modules/packages'
import { addDeviation, createProject, publishBaseline, startReview, takeIntoUse } from '../modules/projects'
import { createLibrary, createRequirement, createRevision, createSubjectArea, editDraft, publish, withdraw, type DraftContent } from '../modules/requirements'
import { context, type OpContext } from '../modules/requirements/types'

export const DEMO_PREFIX = 'DEMO'
export const DEMO_AUTHOR: Author = { name: 'Demo Testesen', title: 'Fiktiv rådgiver byggautomasjon' }

type Changes = Parameters<typeof applyChangeSet>[1]

/** Readable IDs and fixed timestamps for requirement data (packages and projects get their own IDs). */
function sequence(start = Date.UTC(2026, 10, 2, 8, 0)) {
  let n = 0
  let t = start
  return {
    id: () => `de300000-0000-4000-8000-${(++n).toString(16).padStart(12, '0')}`,
    now: () => new Date((t += 60_000)).toISOString().replace('.000Z', 'Z'),
  }
}

const FIGURE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" width="320" height="120">
<rect x="10" y="40" width="80" height="40" fill="#e8f0fe" stroke="#1a56db"/><text x="50" y="65" font-size="12" text-anchor="middle">Kontroller</text>
<line x1="90" y1="60" x2="220" y2="60" stroke="#333" stroke-dasharray="4 3"/>
<rect x="220" y="40" width="90" height="40" fill="#fef3c7" stroke="#b45309"/><text x="265" y="65" font-size="12" text-anchor="middle">Brannsentral</text>
</svg>`

export function buildDemoLibrary(): LibraryData {
  const seq = sequence()
  const ctx = (): OpContext => context({ now: seq.now(), author: DEMO_AUTHOR, newId: seq.id })
  let data = { library: undefined, ...emptyCollections() } as unknown as LibraryData
  const run = <R extends { ok: true; changes: Changes } | { ok: false; issues: { code: string }[] }>(r: R): Extract<R, { ok: true }> => {
    if (!r.ok) throw new Error('Demo library failed: ' + (r as { issues: { code: string }[] }).issues.map((i) => i.code).join(', '))
    data = applyChangeSet(data, (r as { changes: Changes }).changes)
    return r as Extract<R, { ok: true }>
  }

  run(
    createLibrary(
      {
        name: 'Demobibliotek',
        prefix: DEMO_PREFIX,
        description: 'Demodata for å prøve programmet. Fiktive krav og noen korte sitater fra Statsbygg og Bergen kommune med kildehenvisning. Ikke bruk i reelle prosjekter.',
      },
      ctx(),
    ),
  )
  const sd = run(createSubjectArea(data, { name: 'Byggautomasjon', subjectPrefix: 'SD' }, ctx())).category.id
  const ak = run(createSubjectArea(data, { name: 'Adgangskontroll', subjectPrefix: 'AK' }, ctx())).category.id
  const ot = run(createSubjectArea(data, { name: 'OT-sikkerhet', subjectPrefix: 'OT' }, ctx())).category.id

  const add = (area: string, content: DraftContent) => run(createRequirement(data, { ...content, primarySubjectAreaId: area }, ctx())).requirementId
  const pub = (id: string, comment = 'Første publisering') => run(publish(data, id, comment, ctx()))

  // Published requirements
  const r1 = add(sd, {
    title: 'Unik BACnet-enhetsinstans',
    text: 'Hver BACnet-enhet skal ha et unikt enhetsinstansnummer innenfor anlegget.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: 'Fiktiv kilde, kap. 4.1',
  })
  pub(r1)
  const tableId = seq.id()
  const r2 = add(sd, {
    title: 'Grenseverdier for romtemperatur',
    obligation: 'shall',
    verificationMethod: 'test',
    text: 'Romtemperaturen skal holdes innenfor grenseverdiene i tabellen.',
    contentBlocks: [
      {
        id: tableId,
        type: 'table',
        title: 'Grenseverdier',
        role: 'normative',
        captionMode: 'auto',
        headings: ['Romtype', 'Min. °C', 'Maks. °C', 'Merknad'],
        rows: [
          ['Kontor', '20,0', '24,0', ''],
          ['Møterom', '20,0', '23,5', 'Ved full belegg'],
          ['Teknisk rom', '15,0', '30,0', '001.360.01'],
        ],
      },
    ],
  })
  pub(r2)
  const r3 = add(sd, {
    title: 'Tidssynkronisering',
    text: 'Alle kontrollere skal synkronisere klokken mot en felles NTP-tjener.',
    obligation: 'shall',
    verificationMethod: 'demonstration',
  })
  pub(r3)
  // Revision 2 of r3
  run(createRevision(data, r3, ctx()))
  run(
    editDraft(
      data,
      r3,
      {
        title: 'Tidssynkronisering',
        text: 'Alle kontrollere skal synkronisere klokken mot to felles NTP-tjenere.\nAvvik over 2 sekunder skal gi alarm.',
        obligation: 'shall',
        verificationMethod: 'demonstration',
      },
      ctx(),
    ),
  )
  pub(r3, 'Krav om redundant NTP og alarm ved avvik')

  const figureId = seq.id()
  const r4 = add(ak, {
    title: 'Dørstyring ved brannalarm',
    obligation: 'shall',
    verificationMethod: 'test',
    text: 'Ved brannalarm skal dører i rømningsvei låses opp automatisk, se figuren.',
    contentBlocks: [
      {
        id: figureId,
        type: 'illustration',
        format: 'svg',
        title: 'Signalvei',
        role: 'informative',
        captionMode: 'auto',
        altText: 'Kontroller koblet til brannsentral med stiplet signallinje',
        content: FIGURE,
        sanitizationVersion: SVG_POLICY_VERSION,
      },
    ],
  })
  pub(r4)
  const r5 = add(ak, {
    title: 'Logging av adgang',
    text: 'Alle adgangsforsøk bør logges med tidspunkt, kort-ID og dør.',
    obligation: 'should',
    verificationMethod: 'document_review',
  })
  pub(r5)
  const r6 = add(ot, {
    title: 'Segmentering av styringsnett',
    text: 'Styringsnettet skal være segmentert fra kontornettet med brannmur.',
    obligation: 'shall',
    verificationMethod: 'inspection',
  })
  pub(r6)
  const r7 = add(ot, { title: 'Standardpassord', text: 'Standardpassord skal endres før idriftsettelse.', obligation: 'shall', verificationMethod: 'inspection' })
  pub(r7)
  run(withdraw(data, r7, 'Erstattet av felles passordpolicy', ctx()))

  // Drafts that have never been published
  add(ot, {
    title: 'Fjerntilgang med MFA',
    text: 'Fjerntilgang til styringsnettet skal kreve flerfaktorautentisering.',
    obligation: 'shall',
    verificationMethod: 'demonstration',
    sourceReference: 'Utkast fra import',
  })
  add(sd, { title: 'Trendlogging', text: 'Alle analoge målinger bør trendlogges med minst 15 minutters intervall.', obligation: 'should' })
  // Draft revision of a published requirement
  run(createRevision(data, r5, ctx()))

  // Package with sections, published
  const now = () => seq.now()
  const versionOf = (id: string) =>
    data.requirementVersions.filter((v) => v.requirementId === id && v.status === 'published').sort((a, b) => b.versionNumber - a.versionNumber)[0].id
  const pkg = run(createPackage(data, { code: 'DEMO-PAKKE', name: 'Demopakke byggautomasjon', description: 'Fiktiv kravpakke' }, DEMO_AUTHOR, now()))
  run(editPackage(data, pkg.versionId, { type: 'addSection', parent: [], title: 'Byggautomasjon' }, now()))
  run(editPackage(data, pkg.versionId, { type: 'addSection', parent: [], title: 'Sikkerhet' }, now()))
  for (const id of [r1, r2, r3]) run(editPackage(data, pkg.versionId, { type: 'addRequirement', parent: [0], requirementVersionId: versionOf(id) }, now()))
  for (const id of [r4, r6]) run(editPackage(data, pkg.versionId, { type: 'addRequirement', parent: [1], requirementVersionId: versionOf(id) }, now()))
  run(publishPackageVersion(data, pkg.versionId, 'Første versjon av demopakken', DEMO_AUTHOR, now()))

  // Requirements quoted from public guidelines (short quotations, source in sourceReference)
  const PA5602 = 'Statsbygg PA 5602 SD-anlegg'
  const PA5601 = 'Statsbygg PA 5601 Bygningsautomasjonssystem (BAS)'
  const BK = 'Bergen kommune, Automatisering og SD-anlegg'
  const sb1 = add(sd, {
    title: 'BTL-sertifisert programvare',
    text: 'Software for SD-anlegg skal være BTL-sertifisert.',
    obligation: 'shall',
    verificationMethod: 'document_review',
    sourceReference: `${PA5602}, 1.3.2 a)`,
  })
  const sb2 = add(sd, {
    title: 'Logikk i undersentraler',
    text: 'Logikk og funksjoner skal ligge i undersentraler, øvrige løsninger skal avklares med prosjektet.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: `${PA5602}, 1.3.2 b)`,
  })
  const sb3 = add(sd, {
    title: 'Ett BAS for all automatikk',
    text: 'Det skal prosjekteres med ett BAS slik at all automatikk integreres og presenteres i ett SD-anlegg.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: `${PA5602}, 1.3.2 c)`,
  })
  const sb4 = add(sd, {
    title: 'Én pålogging',
    text: 'Det skal være kun én pålogging for tilgang til alle funksjoner.',
    obligation: 'shall',
    verificationMethod: 'demonstration',
    sourceReference: `${PA5602}, 1.3.2 d)`,
  })
  const sb5 = add(sd, {
    title: 'Ett klikk til SD-bilder',
    text: 'Alle funksjoner skal være tilgjengelig og alle SD-bilder skal åpnes ved å klikke kun én gang på en knapp/lenke.',
    obligation: 'shall',
    verificationMethod: 'demonstration',
    sourceReference: `${PA5602}, 1.3.2 m)`,
  })
  const sb6 = add(sd, {
    title: 'Brukergrensesnitt i HTML5',
    text: 'Brukergrensesnitt skal være basert på HTML5.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: PA5602,
  })
  const sb7 = add(sd, {
    title: 'Åpne grensesnitt til data',
    text: 'All data som lagres i database for SD-anlegg skal være tilgjengelig for Statsbygg via åpne grensesnitt for fremtidig tilgang for database for Toppsystem.',
    obligation: 'shall',
    verificationMethod: 'document_review',
    sourceReference: `${PA5602}, 1.3.2 q)`,
  })
  const sb8 = add(sd, {
    title: 'Ett BAS på hele eiendommen',
    text: 'Det skal prosjekteres med ett BAS på hele eiendommen slik at all automatikk integreres og presenteres i ett Toppsystem.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: PA5601,
  })
  const sb9 = add(sd, {
    title: 'Komplette tavler',
    text: 'Tavlene skal være komplette med undersentraler, sikringsautomater, effektbrytere og startutrustning for anlegget.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: PA5601,
  })
  const bk1 = add(sd, {
    title: 'Topologibilde i SD-anlegget',
    text: 'Alle bygg skal ha et topologibilde i SD-anlegget. Dette skal vise alle undersentraler/kontrollere med tilhørende komponenter som kommuniserer via bus eller ikke-tradisjonell IO.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: `${BK}, 562`,
  })
  const bk2 = add(ot, {
    title: 'Kommunens switcher',
    text: 'Nettverksoppsett for byggautomasjon: Bergen kommunes switcher skal benyttes.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: `${BK}, 560`,
  })
  const bk3 = add(ot, {
    title: 'Betjening uten leverandørens sky',
    text: 'Toppsystem for SD-anlegg skal kunne betjenes over kommunens tekniske nett (vlan50), uten at det er nødvendig å gå gjennom leverandørens skyløsninger.',
    obligation: 'shall',
    verificationMethod: 'demonstration',
    sourceReference: `${BK}, 562`,
  })
  const bk4 = add(sd, {
    title: 'Lagring av logger',
    text: 'Server for SD-anlegg skal ha kapasitet til å lagre alle logger beskrevet i dette dokumentet med høyt detaljnivå i minst ett år, og timesverdier i minst 3 år.',
    obligation: 'shall',
    verificationMethod: 'document_review',
    sourceReference: `${BK}, 562`,
  })
  const bk5 = add(sd, {
    title: 'Samtidige brukere',
    text: 'Anlegget skal kunne betjenes av minst 10 samtidige brukere.',
    obligation: 'shall',
    verificationMethod: 'test',
    sourceReference: BK,
  })
  const bk6 = add(sd, {
    title: 'Webgrensesnitt for mobile enheter',
    text: 'Webgrensesnittet skal være tilpasset bruk av mobile enheter som nettbrett og smarttelefoner.',
    obligation: 'shall',
    verificationMethod: 'demonstration',
    sourceReference: BK,
  })
  // Made-up requirements for the other packages
  const ak3 = add(ak, {
    title: 'Nødåpning',
    text: 'Alle elektronisk låste dører i rømningsvei skal ha grønn nødåpner ved døren.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: 'Fiktiv kilde',
  })
  const ak4 = add(ak, {
    title: 'Integrasjon mot SD-anlegg',
    text: 'Status for dører med alarm bør vises i SD-anlegget.',
    obligation: 'should',
    verificationMethod: 'demonstration',
    sourceReference: 'Fiktiv kilde',
  })
  const ot3 = add(ot, {
    title: 'Personlige brukerkontoer',
    text: 'Alle brukere av SD-anlegget skal ha personlige kontoer; felles kontoer skal ikke brukes.',
    obligation: 'shall',
    verificationMethod: 'inspection',
    sourceReference: 'Fiktiv kilde',
  })
  const ot4 = add(ot, {
    title: 'Sikkerhetsoppdateringer',
    text: 'Leverandøren skal dokumentere hvordan sikkerhetsoppdateringer for kontrollere og SD-anlegg leveres i driftsperioden.',
    obligation: 'shall',
    verificationMethod: 'document_review',
    sourceReference: 'Fiktiv kilde',
  })
  for (const id of [sb1, sb2, sb3, sb4, sb5, sb6, sb7, sb8, sb9, bk1, bk2, bk3, bk4, bk5, bk6, ak3, ak4, ot3, ot4]) pub(id)

  /** Package with sections [title, requirement ids][], published as version 1. */
  const makePackage = (code: string, name: string, description: string, sections: [string, string[]][], comment = 'Første versjon') => {
    const p = run(createPackage(data, { code, name, description }, DEMO_AUTHOR, now()))
    sections.forEach(([title, ids], i) => {
      run(editPackage(data, p.versionId, { type: 'addSection', parent: [], title }, now()))
      for (const id of ids) run(editPackage(data, p.versionId, { type: 'addRequirement', parent: [i], requirementVersionId: versionOf(id) }, now()))
    })
    run(publishPackageVersion(data, p.versionId, comment, DEMO_AUTHOR, now()))
    return p.packageId
  }
  const pStatsbygg = makePackage('DEMO-SD-STATSBYGG', 'SD-anlegg etter Statsbygg', 'Utvalg av krav fra PA 5601 og PA 5602', [
    ['Generelt', [sb3, sb8, sb2]],
    ['Brukergrensesnitt', [sb4, sb5, sb6]],
    ['Data og integrasjon', [sb1, sb7]],
  ])
  const pBergen = makePackage('DEMO-SD-BERGEN', 'SD-anlegg Bergen kommune', 'Utvalg av krav fra «Automatisering og SD-anlegg»', [
    ['SD-anlegg', [bk1, bk4, bk5, bk6]],
    ['Nettverk', [bk2, bk3]],
  ])
  const pOt = makePackage('DEMO-OT', 'OT-sikkerhet og nettverk', 'Fiktiv pakke for sikkerhet i styringsnett', [
    ['Nettverk', [r6]],
    ['Tilgang', [ot3, ot4]],
  ])
  const pAk = makePackage('DEMO-AK', 'Adgangskontroll', 'Fiktiv pakke for adgangskontroll', [
    ['Dørstyring', [r4, ak3]],
    ['Integrasjon og logging', [r5, ak4]],
  ])

  // Three projects with different packages
  const p1 = run(createProject(data, { code: 'DEMO-P-001', name: 'Fiktivt skolebygg', description: 'Nybygg med byggautomasjon og adgangskontroll.' }, now()))
  run(takeIntoUse(data, p1.projectId, [pkg.packageId, pAk], 'Tatt i bruk i forprosjekt', DEMO_AUTHOR, now()))

  const p2 = run(createProject(data, { code: 'DEMO-P-002', name: 'Fiktivt statlig kontorbygg', description: 'Rehabilitering etter Statsbyggs krav.' }, now()))
  run(takeIntoUse(data, p2.projectId, [pStatsbygg, pOt], 'Grunnlag for konkurranse', DEMO_AUTHOR, now()))

  const p3 = run(createProject(data, { code: 'DEMO-P-003', name: 'Fiktiv kommunal barnehage', description: 'Nybygg etter Bergen kommunes krav.' }, now()))
  run(takeIntoUse(data, p3.projectId, [pBergen, pAk, pOt], 'Tatt i bruk i skisseprosjekt', DEMO_AUTHOR, now()))
  // Baseline 2 of DEMO-P-003 with a project-specific deviation
  const review = run(startReview(data, p3.projectId, DEMO_AUTHOR, now(), { allowEmpty: true }))
  run(addDeviation(data, review.baselineId, bk5, 'Barnehagen har få brukere: minst 3 samtidige brukere er nok.', 'Avklart med byggherre i møte', DEMO_AUTHOR, now()))
  run(publishBaseline(data, review.baselineId, 'Avvik for antall samtidige brukere', DEMO_AUTHOR, now()))

  // Library changes after the projects, so DEMO-P-002 has open changes: a revision and a new package version
  run(createRevision(data, sb5, ctx()))
  run(
    editDraft(
      data,
      sb5,
      {
        title: 'Ett klikk til SD-bilder',
        text: 'Alle funksjoner skal være tilgjengelig og alle SD-bilder skal åpnes ved å klikke kun én gang på en knapp/lenke.\nNavigasjonen skal være lik i alle bygg.',
        obligation: 'shall',
        verificationMethod: 'demonstration',
        sourceReference: `${PA5602}, 1.3.2 m) – med fiktivt tillegg`,
      },
      ctx(),
    ),
  )
  pub(sb5, 'Fiktivt tillegg om lik navigasjon')
  const rev = run(createPackageRevision(data, pStatsbygg, DEMO_AUTHOR, now()))
  run(editPackage(data, rev.versionId, { type: 'addRequirement', parent: [2], requirementVersionId: versionOf(sb9) }, now()))
  run(publishPackageVersion(data, rev.versionId, 'Lagt til krav om komplette tavler', DEMO_AUTHOR, now()))
  return data
}

/** True for a library created from this demo (used to warn on import into production). */
export const isDemoLibrary = (data: Pick<LibraryData, 'library'> | undefined) => data?.library?.prefix === DEMO_PREFIX
