export type * from './generated'
import type {
  Category,
  Library,
  Package,
  PackageVersion,
  Relation,
  Requirement,
  RequirementVersion,
} from './generated'

export type FileType = 'backup' | 'sharing' | 'subject' | 'package' | 'manifest'
export type RedactableField = 'author.name' | 'sourceReference'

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
}

/** Complete backup or sharing export (schemas/document.schema.json). */
export interface LibraryDocument extends LibraryData {
  schemaVersion: '1.0'
  header: DocumentHeader
}

export const SCHEMA_VERSION = '1.0' as const
export const GENERATOR = { name: 'requirements-library', version: '0.1.0' } as const
