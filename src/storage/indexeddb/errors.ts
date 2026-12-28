export type ImmutableCollection = 'requirementVersions' | 'packageVersions' | 'projectBaselines'

const WHAT: Record<ImmutableCollection, string> = {
  requirementVersions: 'published requirement version',
  packageVersions: 'published package version',
  projectBaselines: 'published project baseline',
}

/** Thrown by applyChanges when a change would modify or delete an immutable record. Nothing is written. */
export class ImmutableRecordError extends Error {
  readonly collection: ImmutableCollection
  readonly id: string
  readonly operation: 'update' | 'delete'

  constructor(collection: ImmutableCollection, id: string, operation: 'update' | 'delete') {
    super(`Cannot ${operation} ${WHAT[collection]} ${id}: it is immutable`)
    this.name = 'ImmutableRecordError'
    this.collection = collection
    this.id = id
    this.operation = operation
  }
}
