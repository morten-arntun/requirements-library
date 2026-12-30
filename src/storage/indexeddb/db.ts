import { storageNamespace } from '../../core/environment'
import Dexie, { type EntityTable, type Transaction } from 'dexie'
import type {
  Category,
  Library,
  Package,
  PackageVersion,
  Project,
  ProjectBaseline,
  Relation,
  Requirement,
  RequirementVersion,
} from '../../core/models'
import { migratePackageVersion } from '../../import-export/migrate'

export const DEFAULT_DB_NAME = storageNamespace()

/** Single row in the meta table holding the storage status. */
export interface MetaRow {
  key: 'status'
  lastSavedAt?: string
  lastExportedAt?: string
  changedSinceExport: boolean
}

export type ReqLibDb = Dexie & {
  library: EntityTable<Library, 'id'>
  categories: EntityTable<Category, 'id'>
  requirements: EntityTable<Requirement, 'id'>
  requirementVersions: EntityTable<RequirementVersion, 'id'>
  packages: EntityTable<Package, 'id'>
  packageVersions: EntityTable<PackageVersion, 'id'>
  relations: EntityTable<Relation, 'id'>
  projects: EntityTable<Project, 'id'>
  projectBaselines: EntityTable<ProjectBaseline, 'id'>
  meta: EntityTable<MetaRow, 'key'>
}

/** Data tables (everything except meta), in a fixed order. */
export const DATA_TABLES = [
  'library',
  'categories',
  'requirements',
  'requirementVersions',
  'packages',
  'packageVersions',
  'relations',
  'projects',
  'projectBaselines',
] as const

/** Store layout of file format 1.0 (Dexie version 1). Kept so existing stores can be upgraded. */
export const STORES_V1 = {
  library: 'id',
  categories: 'id, parentId',
  requirements: 'id, code, primarySubjectAreaId',
  requirementVersions: 'id, requirementId, [requirementId+versionNumber]',
  packages: 'id, code',
  packageVersions: 'id, packageId, [packageId+versionNumber]',
  relations: 'id, sourceRequirementId, targetRequirementId',
  meta: 'key',
}

/** Store layout of file format 1.1 (Dexie version 2): adds projects and project baselines. */
export const STORES_V2 = {
  ...STORES_V1,
  projects: 'id, code',
  projectBaselines: 'id, projectId, [projectId+versionNumber]',
}

/**
 * Explicit migration of a stored 1.0 library to 1.1: package versions `locked` become
 * `published` (`lockedAt` becomes `publishedAt`). The new project tables start empty.
 */
export async function upgradeToV2(tx: Transaction): Promise<void> {
  await tx
    .table('packageVersions')
    .toCollection()
    .modify((pv: Record<string, unknown>, ref: { value: unknown }) => {
      ref.value = migratePackageVersion(pv)
    })
}

export function openReqLibDb(name: string = DEFAULT_DB_NAME): ReqLibDb {
  const db = new Dexie(name) as ReqLibDb
  db.version(1).stores(STORES_V1)
  db.version(2).stores(STORES_V2).upgrade(upgradeToV2)
  return db
}
