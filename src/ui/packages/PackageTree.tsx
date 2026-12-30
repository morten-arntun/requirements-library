import { RequirementContent } from '../requirements/Display'
import type { LibraryData, PackageNode, PackageVersion } from '../../core/models'
import { MAX_SECTION_DEPTH } from '../../core/validation/validateReferences'
import {
  isPrefix,
  moveNode,
  moveNodeTo,
  removeNode,
  resolveReference,
  samePath,
  sectionHeight,
  sectionTargets,
  updateReference,
  type CommandResult,
  type NodePath,
} from '../../modules/packages'
import { Badge, Button, cx, ObligationBadge } from '../components'
import { useI18n } from '../i18n/I18nContext'
import { routeHref } from '../routing'
import { slugFor } from '../slugs'

export interface TreeActions {
  run: (result: CommandResult<unknown>) => Promise<boolean>
  addRequirement: (parent: NodePath, name: string) => void
  addSection: (parent: NodePath, name: string) => void
  renameSection: (path: NodePath, title: string) => void
  removeSection: (path: NodePath, title: string) => void
}

interface Ctx {
  data: LibraryData
  pv: PackageVersion
  editable: boolean
  actions: TreeActions
}

const pathKey = (p: NodePath) => p.join('.')

export function PackageTree({ data, pv, editable, actions }: Ctx) {
  const { t } = useI18n()
  if (pv.items.length === 0)
    return (
      <p className="rounded border border-dashed border-neutral-300 bg-neutral-50 px-3 py-4 text-sm text-neutral-700">
        {editable ? t('pkg.tree.emptyDraft') : t('pkg.tree.empty')}
      </p>
    )
  return <NodeList ctx={{ data, pv, editable, actions }} items={pv.items} base={[]} depth={1} />
}

function NodeList({ ctx, items, base, depth }: { ctx: Ctx; items: PackageNode[]; base: NodePath; depth: number }) {
  return (
    <ol className="flex flex-col gap-2">
      {items.map((node, i) => {
        const path = [...base, i]
        return (
          <li key={pathKey(path) + (node.kind === 'requirement' ? node.requirementVersionId : node.title)}>
            {node.kind === 'section' ? (
              <SectionNode ctx={ctx} node={node} path={path} depth={depth} siblings={items.length} />
            ) : (
              <RequirementNode ctx={ctx} versionId={node.requirementVersionId} path={path} siblings={items.length} />
            )}
          </li>
        )
      })}
    </ol>
  )
}

function SectionNode({
  ctx,
  node,
  path,
  depth,
  siblings,
}: {
  ctx: Ctx
  node: Extract<PackageNode, { kind: 'section' }>
  path: NodePath
  depth: number
  siblings: number
}) {
  const { t } = useI18n()
  const Heading = (['h3', 'h4', 'h5'] as const)[Math.min(depth, 3) - 1]
  return (
    <section className={cx('rounded border border-neutral-200', depth === 1 ? 'bg-white' : 'bg-neutral-50')}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-2 py-2 sm:px-3">
        <Heading className="min-w-0 text-sm font-semibold break-words text-neutral-900">{node.title}</Heading>
        {ctx.editable && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" aria-label={t('pkg.aria.addRequirementTo', { name: node.title })} onClick={() => ctx.actions.addRequirement(path, node.title)}>
              + {t('pkg.action.addRequirement')}
            </Button>
            {depth < MAX_SECTION_DEPTH && (
              <Button size="sm" aria-label={t('pkg.aria.addSubsectionTo', { name: node.title })} onClick={() => ctx.actions.addSection(path, node.title)}>
                + {t('pkg.action.addSubsection')}
              </Button>
            )}
            <Button size="sm" variant="ghost" aria-label={t('pkg.aria.rename', { name: node.title })} onClick={() => ctx.actions.renameSection(path, node.title)}>
              {t('pkg.action.rename')}
            </Button>
            <NodeControls ctx={ctx} path={path} node={node} name={node.title} siblings={siblings} />
          </div>
        )}
      </div>
      <div className="px-2 py-2 sm:px-3">
        {node.children.length === 0 ? (
          <p className="text-sm text-neutral-700">{ctx.editable ? t('pkg.tree.emptyDraft') : t('pkg.tree.empty')}</p>
        ) : (
          <NodeList ctx={ctx} items={node.children} base={path} depth={depth + 1} />
        )}
      </div>
    </section>
  )
}

function RequirementNode({ ctx, versionId, path, siblings }: { ctx: Ctx; versionId: string; path: NodePath; siblings: number }) {
  const { t } = useI18n()
  const r = resolveReference(ctx.data, versionId)
  const name = r.code ?? r.title ?? versionId
  if (!r.version)
    return (
      <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{t('pkg.ref.broken', { id: versionId })}</div>
    )
  return (
    <div
      className={cx(
        'flex flex-wrap items-start justify-between gap-x-3 gap-y-2 rounded border bg-white px-2 py-2 sm:px-3',
        r.newerVersion ? 'border-amber-300' : 'border-neutral-200',
      )}
      data-testid="pkg-ref"
    >
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {r.requirement && r.code ? (
            <a
              href={routeHref(slugFor(ctx.data, { view: 'requirement', id: r.requirement.id }))}
              className="font-mono text-xs font-medium text-accent-700 underline underline-offset-2"
            >
              {r.code}
            </a>
          ) : (
            <span className="font-mono text-xs text-neutral-700">{t('pkg.ref.noCode')}</span>
          )}
          <span className="text-xs text-neutral-700">{t('pkg.versionShort', { n: r.versionNumber })}</span>
          {r.obligation && <ObligationBadge obligation={r.obligation} />}
          {r.verificationMethod && <span className="text-xs">{t('req.field.verificationMethod')}: {t(`verification.${r.verificationMethod}`)}</span>}
          {r.withdrawn && <Badge tone="danger">{t('status.withdrawn')}</Badge>}
          {r.newerVersion && <Badge tone="warning">⚠ {t('pkg.outdated.badge', { n: r.newerVersion.versionNumber })}</Badge>}
        </p>
        <p className="mt-0.5 text-sm break-words text-neutral-900">{r.title}</p>
        <div className="mt-1"><RequirementContent version={r.version} /></div>
      </div>
      {ctx.editable && (
        <div className="flex flex-wrap items-center gap-1.5">
          {r.newerVersion && (
            <Button
              size="sm"
              aria-label={t('pkg.aria.update', { name, n: r.newerVersion.versionNumber })}
              onClick={() => void ctx.actions.run(updateReference(ctx.data, ctx.pv.id, path))}
            >
              {t('pkg.action.update')}
            </Button>
          )}
          <NodeControls ctx={ctx} path={path} name={name} siblings={siblings} />
        </div>
      )}
    </div>
  )
}

function NodeControls({ ctx, path, node, name, siblings }: { ctx: Ctx; path: NodePath; node?: PackageNode; name: string; siblings: number }) {
  const { t } = useI18n()
  const index = path[path.length - 1]
  const parent = path.slice(0, -1)
  const height = node ? sectionHeight(node) : 0
  const targets = sectionTargets(ctx.pv).filter(
    (s) => !samePath(s.path, parent) && !isPrefix(path, s.path) && s.depth + height <= MAX_SECTION_DEPTH,
  )
  return (
    <span className="flex items-center gap-0.5">
      <Button size="sm" variant="ghost" disabled={index === 0} aria-label={t('pkg.aria.moveUp', { name })} title={t('pkg.action.moveUp')} onClick={() => void ctx.actions.run(moveNode(ctx.data, ctx.pv.id, path, 'up'))}>
        <span aria-hidden="true" className="text-sm">↑</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={index === siblings - 1}
        aria-label={t('pkg.aria.moveDown', { name })}
        title={t('pkg.action.moveDown')}
        onClick={() => void ctx.actions.run(moveNode(ctx.data, ctx.pv.id, path, 'down'))}
      >
        <span aria-hidden="true" className="text-sm">↓</span>
      </Button>
      {targets.length > 0 && (
        <select
          aria-label={t('pkg.moveTo.label', { name })}
          className="h-7 w-32 rounded border border-neutral-400 bg-white px-1.5 text-xs text-neutral-900"
          value=""
          onChange={(e) => {
            const target = targets[Number(e.target.value)]
            if (target) void ctx.actions.run(moveNodeTo(ctx.data, ctx.pv.id, path, target.path))
          }}
        >
          <option value="">{t('pkg.moveTo.placeholder')}</option>
          {targets.map((s, i) => (
            <option key={pathKey(s.path)} value={i}>
              {s.depth === 0 ? t('pkg.moveTo.top') : `${'– '.repeat(s.depth - 1)}${s.title}`}
            </option>
          ))}
        </select>
      )}
      <Button
        size="sm"
        variant="ghost"
        className="text-red-700 hover:bg-red-50"
        aria-label={t('pkg.aria.remove', { name })}
        title={t('pkg.action.remove')}
        onClick={() => {
          if (node?.kind === 'section' && node.children.length > 0) ctx.actions.removeSection(path, node.title)
          else void ctx.actions.run(removeNode(ctx.data, ctx.pv.id, path))
        }}
      >
        <span aria-hidden="true">✕</span>
      </Button>
    </span>
  )
}
