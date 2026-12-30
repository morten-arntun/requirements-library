/**
 * Demo library for PR previews and the local dev server only (never production).
 * Built at runtime with the app's own domain operations, so it always matches the
 * current data model of the build that loads it. All content is made up.
 */
import { applyChangeSet } from '../core/changeset'
import { emptyCollections, type Author, type LibraryData } from '../core/models'
import { SVG_POLICY_VERSION } from '../core/svg/policy'
import { createPackage, editDraft as editPackage, publishPackageVersion } from '../modules/packages'
import { createProject, takeIntoUse } from '../modules/projects'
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
    if (!r.ok) throw new Error('Demo library failed: ' + (r as { issues: { code: string }[] }).issues.map(i => i.code).join(', '))
    data = applyChangeSet(data, (r as { changes: Changes }).changes)
    return r as Extract<R, { ok: true }>
  }

  run(createLibrary({ name: 'Demobibliotek (fiktive data)', prefix: DEMO_PREFIX, description: 'Fiktive krav for testing. Ikke bruk i prosjekter.' }, ctx()))
  const sd = run(createSubjectArea(data, { name: 'Byggautomasjon', subjectPrefix: 'SD' }, ctx())).category.id
  const ak = run(createSubjectArea(data, { name: 'Adgangskontroll', subjectPrefix: 'AK' }, ctx())).category.id
  const ot = run(createSubjectArea(data, { name: 'OT-sikkerhet', subjectPrefix: 'OT' }, ctx())).category.id

  const add = (area: string, content: DraftContent) => run(createRequirement(data, { ...content, primarySubjectAreaId: area }, ctx())).requirementId
  const pub = (id: string, comment = 'Første publisering') => run(publish(data, id, comment, ctx()))

  // Published requirements
  const r1 = add(sd, { title: 'Unik BACnet-enhetsinstans', text: 'Hver BACnet-enhet skal ha et unikt enhetsinstansnummer innenfor anlegget.', obligation: 'shall', verificationMethod: 'inspection', sourceReference: 'Fiktiv kilde, kap. 4.1' })
  pub(r1)
  const tableId = seq.id()
  const r2 = add(sd, {
    title: 'Grenseverdier for romtemperatur', obligation: 'shall', verificationMethod: 'test',
    text: 'Romtemperaturen skal holdes innenfor grenseverdiene i tabellen.',
    contentBlocks: [{ id: tableId, type: 'table', title: 'Grenseverdier', role: 'normative', captionMode: 'auto',
      headings: ['Romtype', 'Min. °C', 'Maks. °C', 'Merknad'],
      rows: [['Kontor', '20,0', '24,0', ''], ['Møterom', '20,0', '23,5', 'Ved full belegg'], ['Teknisk rom', '15,0', '30,0', '001.360.01']] }],
  })
  pub(r2)
  const r3 = add(sd, { title: 'Tidssynkronisering', text: 'Alle kontrollere skal synkronisere klokken mot en felles NTP-tjener.', obligation: 'shall', verificationMethod: 'demonstration' })
  pub(r3)
  // Revision 2 of r3
  run(createRevision(data, r3, ctx()))
  run(editDraft(data, r3, { title: 'Tidssynkronisering', text: 'Alle kontrollere skal synkronisere klokken mot to felles NTP-tjenere.\nAvvik over 2 sekunder skal gi alarm.', obligation: 'shall', verificationMethod: 'demonstration' }, ctx()))
  pub(r3, 'Krav om redundant NTP og alarm ved avvik')

  const figureId = seq.id()
  const r4 = add(ak, {
    title: 'Dørstyring ved brannalarm', obligation: 'shall', verificationMethod: 'test',
    text: 'Ved brannalarm skal dører i rømningsvei låses opp automatisk, se figuren.',
    contentBlocks: [{ id: figureId, type: 'illustration', format: 'svg', title: 'Signalvei', role: 'informative', captionMode: 'auto', altText: 'Kontroller koblet til brannsentral med stiplet signallinje', content: FIGURE, sanitizationVersion: SVG_POLICY_VERSION }],
  })
  pub(r4)
  const r5 = add(ak, { title: 'Logging av adgang', text: 'Alle adgangsforsøk bør logges med tidspunkt, kort-ID og dør.', obligation: 'should', verificationMethod: 'document_review' })
  pub(r5)
  const r6 = add(ot, { title: 'Segmentering av styringsnett', text: 'Styringsnettet skal være segmentert fra kontornettet med brannmur.', obligation: 'shall', verificationMethod: 'inspection' })
  pub(r6)
  const r7 = add(ot, { title: 'Standardpassord', text: 'Standardpassord skal endres før idriftsettelse.', obligation: 'shall', verificationMethod: 'inspection' })
  pub(r7)
  run(withdraw(data, r7, 'Erstattet av felles passordpolicy', ctx()))

  // Drafts that have never been published
  add(ot, { title: 'Fjerntilgang med MFA', text: 'Fjerntilgang til styringsnettet skal kreve flerfaktorautentisering.', obligation: 'shall', verificationMethod: 'demonstration', sourceReference: 'Utkast fra import' })
  add(sd, { title: 'Trendlogging', text: 'Alle analoge målinger bør trendlogges med minst 15 minutters intervall.', obligation: 'should' })
  // Draft revision of a published requirement
  run(createRevision(data, r5, ctx()))

  // Package with sections, published
  const now = () => seq.now()
  const versionOf = (id: string) => data.requirementVersions.filter(v => v.requirementId === id && v.status === 'published').sort((a, b) => b.versionNumber - a.versionNumber)[0].id
  const pkg = run(createPackage(data, { code: 'DEMO-PAKKE', name: 'Demopakke byggautomasjon', description: 'Fiktiv kravpakke' }, DEMO_AUTHOR, now()))
  run(editPackage(data, pkg.versionId, { type: 'addSection', parent: [], title: 'Byggautomasjon' }, now()))
  run(editPackage(data, pkg.versionId, { type: 'addSection', parent: [], title: 'Sikkerhet' }, now()))
  for (const id of [r1, r2, r3]) run(editPackage(data, pkg.versionId, { type: 'addRequirement', parent: [0], requirementVersionId: versionOf(id) }, now()))
  for (const id of [r4, r6]) run(editPackage(data, pkg.versionId, { type: 'addRequirement', parent: [1], requirementVersionId: versionOf(id) }, now()))
  run(publishPackageVersion(data, pkg.versionId, 'Første versjon av demopakken', DEMO_AUTHOR, now()))

  // Project that has taken the package into use
  const project = run(createProject(data, { code: 'DEMO-P-001', name: 'Fiktivt skolebygg' }, now()))
  run(takeIntoUse(data, project.projectId, [pkg.packageId], 'Tatt i bruk i forprosjekt', DEMO_AUTHOR, now()))
  return data
}

/** True for a library created from this demo (used to warn on import into production). */
export const isDemoLibrary = (data: Pick<LibraryData, 'library'> | undefined) => data?.library?.prefix === DEMO_PREFIX
