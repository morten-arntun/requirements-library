import pkg from '../../../package.json' with { type: 'json' }
export type * from './generated'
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
} from './generated'

export type FileType = 'backup' | 'sharing' | 'subject' | 'package' | 'project' | 'manifest'
export type RedactableField = 'author.name' | 'sourceReference' | 'drafts' | 'projects'

/** Exchange file header (inspired by ReqIF REQ-IF-HEADER). */
export interface DocumentHeader {
  fileType: FileType
  createdAt: string
  generator: { name: string; version: string }
  libraryId: string
  title: string
  comment?: string
  redacted: boolean
  redactedFields?: RedactableField[]
  /** Project files only (required there): the app never edits the file. */
  readOnly?: true
  /** Project files only (required there): `sha256:<hex>` of the canonical document without contentHash. */
  contentHash?: string
}

/** All objects of one library. This is the in-memory and storage shape. */
export interface LibraryData {
  library: Library
  categories: Category[]
  requirements: Requirement[]
  requirementVersions: RequirementVersion[]
  packages: Package[]
  packageVersions: PackageVersion[]
  relations: Relation[]
  projects: Project[]
  projectBaselines: ProjectBaseline[]
}

/** Complete backup or sharing export (schemas/document.schema.json). */
export interface LibraryDocument extends LibraryData {
  schemaVersion: typeof SCHEMA_VERSION
  header: DocumentHeader
}

/**
 * Read-only project file (fileType "project"): one project, the exported baseline
 * (optionally earlier ones) and only the library data they reference. No relations.
 */
export interface ProjectDocument extends Omit<LibraryData, 'relations'> {
  schemaVersion: '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | typeof SCHEMA_VERSION
  header: DocumentHeader & { fileType: 'project'; readOnly: true; contentHash: string }
}

/** Current file format version. Older versions are migrated explicitly on import (src/import-export/migrate.ts). */
export const SCHEMA_VERSION = '1.6' as const
// Single source: package.json. Bump it with `npm version <x.y.z> --no-git-tag-version`.
export const GENERATOR = { name: 'requirements-library', version: pkg.version } as const

/** Collections of LibraryData (everything except the library root object), in a fixed order. */
export const LIBRARY_COLLECTIONS = [
  'categories',
  'requirements',
  'requirementVersions',
  'packages',
  'packageVersions',
  'relations',
  'projects',
  'projectBaselines',
] as const satisfies readonly (keyof LibraryData)[]

/** Empty collections for a new library. */
export function emptyCollections(): Omit<LibraryData, 'library'> {
  return {
    categories: [],
    requirements: [],
    requirementVersions: [],
    packages: [],
    packageVersions: [],
    relations: [],
    projects: [],
    projectBaselines: [],
  }
}
