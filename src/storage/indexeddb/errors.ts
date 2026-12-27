/** Thrown by applyChanges when a change would modify or delete an immutable record. Nothing is written. */
export class ImmutableRecordError extends Error {
  readonly collection: 'requirementVersions' | 'packageVersions'
  readonly id: string
  readonly operation: 'update' | 'delete'

  constructor(collection: 'requirementVersions' | 'packageVersions', id: string, operation: 'update' | 'delete') {
    const what = collection === 'requirementVersions' ? 'published requirement version' : 'locked package version'
    super(`Cannot ${operation} ${what} ${id}: it is immutable`)
    this.name = 'ImmutableRecordError'
    this.collection = collection
    this.id = id
    this.operation = operation
  }
}
