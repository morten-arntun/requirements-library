import Dexie, { type EntityTable } from 'dexie'
import type {
  Category,
  Library,
  Package,
  PackageVersion,
  Relation,
  Requirement,
  RequirementVersion,
} from '../../core/models'

export const DEFAULT_DB_NAME = 'reqlib'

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
] as const

export function openReqLibDb(name: string = DEFAULT_DB_NAME): ReqLibDb {
  const db = new Dexie(name) as ReqLibDb
  db.version(1).stores({
    library: 'id',
    categories: 'id, parentId',
    requirements: 'id, code, primarySubjectAreaId',
    requirementVersions: 'id, requirementId, [requirementId+versionNumber]',
    packages: 'id, code',
    packageVersions: 'id, packageId, [packageId+versionNumber]',
    relations: 'id, sourceRequirementId, targetRequirementId',
    meta: 'key',
  })
  return db
}
