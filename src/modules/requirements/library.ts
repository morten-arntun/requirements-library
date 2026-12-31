/** Library settings, subject areas and categories. Pure: every function returns a ChangeSet. */
import type { Category, Library, LibraryData } from '../../core/models'
import { sequenceFloor } from './derived'
import { context, fail, failMany, type OpContext, type OpResult } from './types'
import { checkMultiLine, checkSingleLine, normaliseMultiLine } from './text'

export const LIBRARY_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/
export const SUBJECT_PREFIX_PATTERN = /^[A-Z0-9]{1,10}$/

export interface LibraryInput {
  name: string
  prefix: string
  /** Optional organisation or publisher (1.5). Empty removes it. */
  organization?: string
  description?: string
}

function checkLibraryInput(input: LibraryInput) {
  const issues = [...checkSingleLine(input.name, '/library/name', 'req.error.nameRequired')]
  if (input.organization?.trim()) issues.push(...checkSingleLine(input.organization, '/library/organization', 'req.error.nameRequired'))
  if (!LIBRARY_PREFIX_PATTERN.test(input.prefix.trim())) issues.push(...fail('req.error.libraryPrefixInvalid', '/library/prefix').issues)
  return issues
}

/** First run: create the library object. */
export function createLibrary(input: LibraryInput, ctx: OpContext = context()): OpResult<{ library: Library }> {
  const issues = checkLibraryInput(input)
  if (issues.length) return failMany(issues)
  const library: Library = {
    id: ctx.newId(),
    name: input.name.trim(),
    prefix: input.prefix.trim(),
    ...(input.organization?.trim() ? { organization: input.organization.trim() } : {}),
    ...(input.description?.trim() ? { description: normaliseMultiLine(input.description) } : {}),
    createdAt: ctx.now,
    lastChange: ctx.now,
  }
  return { ok: true, changes: { library }, library }
}

/** Rename or change the prefix. A new prefix only affects codes assigned later. */
export function updateLibrary(data: LibraryData, input: LibraryInput, ctx: OpContext = context()): OpResult {
  const issues = checkLibraryInput(input)
  if (issues.length) return failMany(issues)
  const { description: _d, organization: _o, ...rest } = data.library
  const library: Library = {
    ...rest,
    name: input.name.trim(),
    prefix: input.prefix.trim(),
    // Keep the organisation when a caller does not pass the field.
    ...((input.organization ?? _o)?.trim() ? { organization: (input.organization ?? _o)!.trim() } : {}),
    ...(input.description?.trim() ? { description: normaliseMultiLine(input.description) } : {}),
    lastChange: ctx.now,
  }
  return { ok: true, changes: { library } }
}

export interface SubjectAreaInput {
  name: string
  subjectPrefix: string
  description?: string
}

function checkSubjectArea(data: LibraryData, input: SubjectAreaInput, selfId?: string) {
  const issues = [...checkSingleLine(input.name, '/categories/name', 'req.error.nameRequired')]
  if (input.description?.trim()) issues.push(...checkMultiLine(input.description, '/categories/description', 'req.error.textRequired'))
  const prefix = input.subjectPrefix.trim()
  if (!SUBJECT_PREFIX_PATTERN.test(prefix)) issues.push(...fail('req.error.subjectPrefixInvalid', '/categories/subjectPrefix').issues)
  else if (data.categories.some((c) => c.id !== selfId && c.subjectPrefix === prefix))
    issues.push(...fail('req.error.subjectPrefixTaken', '/categories/subjectPrefix', { prefix }).issues)
  return issues
}

/** New subject area (top-level category) with its own code sequence starting at 1. */
export function createSubjectArea(data: LibraryData, input: SubjectAreaInput, ctx: OpContext = context()): OpResult<{ category: Category }> {
  const issues = checkSubjectArea(data, input)
  if (issues.length) return failMany(issues)
  const subjectPrefix = input.subjectPrefix.trim()
  const category: Category = {
    id: ctx.newId(),
    name: input.name.trim(),
    subjectPrefix,
    // 1 for a fresh prefix; higher if codes with this prefix already exist (never reuse codes).
    nextSequenceNumber: sequenceFloor(data, data.library.prefix, subjectPrefix),
    ...(input.description?.trim() ? { description: normaliseMultiLine(input.description) } : {}),
    lastChange: ctx.now,
  }
  return { ok: true, changes: { upsert: { categories: [category] } }, category }
}

/** Rename a subject area or change its prefix. Existing codes never change. */
export function updateSubjectArea(data: LibraryData, id: string, input: SubjectAreaInput, ctx: OpContext = context()): OpResult {
  const area = data.categories.find((c) => c.id === id && c.parentId === undefined)
  if (!area) return fail('req.error.notFound')
  const issues = checkSubjectArea(data, input, id)
  if (issues.length) return failMany(issues)
  const subjectPrefix = input.subjectPrefix.trim()
  const { description: _d, ...rest } = area
  const category: Category = {
    ...rest,
    name: input.name.trim(),
    subjectPrefix,
    nextSequenceNumber: Math.max(area.nextSequenceNumber ?? 1, sequenceFloor(data, data.library.prefix, subjectPrefix)),
    ...(input.description?.trim() ? { description: normaliseMultiLine(input.description) } : {}),
    lastChange: ctx.now,
  }
  return { ok: true, changes: { upsert: { categories: [category] } } }
}

export interface CategoryInput {
  name: string
  parentId: string
  description?: string
}

/** New subcategory under a subject area or another category. */
export function createCategory(data: LibraryData, input: CategoryInput, ctx: OpContext = context()): OpResult<{ category: Category }> {
  const issues = checkSingleLine(input.name, '/categories/name', 'req.error.nameRequired')
  if (issues.length) return failMany(issues)
  if (!data.categories.some((c) => c.id === input.parentId)) return fail('req.error.notFound', '/categories/parentId')
  const category: Category = {
    id: ctx.newId(),
    name: input.name.trim(),
    parentId: input.parentId,
    ...(input.description?.trim() ? { description: normaliseMultiLine(input.description) } : {}),
    lastChange: ctx.now,
  }
  return { ok: true, changes: { upsert: { categories: [category] } }, category }
}

export function renameCategory(data: LibraryData, id: string, name: string, ctx: OpContext = context()): OpResult {
  const cat = data.categories.find((c) => c.id === id && c.parentId !== undefined)
  if (!cat) return fail('req.error.notFound')
  const issues = checkSingleLine(name, '/categories/name', 'req.error.nameRequired')
  if (issues.length) return failMany(issues)
  return { ok: true, changes: { upsert: { categories: [{ ...cat, name: name.trim(), lastChange: ctx.now }] } } }
}

/** Number of requirements that use a category (as primary subject area or extra category). */
export function categoryUsage(data: LibraryData, id: string): number {
  return data.requirements.filter((r) => r.primarySubjectAreaId === id || r.categoryIds?.includes(id)).length
}

/**
 * Delete a subject area or category. Only allowed when it has no subcategories
 * and no requirement uses it. A subject area that has assigned codes is kept,
 * so its sequence number is never lost.
 */
export function deleteCategory(data: LibraryData, id: string): OpResult {
  const cat = data.categories.find((c) => c.id === id)
  if (!cat) return fail('req.error.notFound')
  if (data.categories.some((c) => c.parentId === id)) return fail('req.error.categoryHasChildren')
  if (categoryUsage(data, id) > 0) return fail('req.error.categoryInUse')
  if (cat.parentId === undefined && (cat.nextSequenceNumber ?? 1) > 1) return fail('req.error.subjectAreaHasCodes')
  return { ok: true, changes: { delete: { categories: [id] } } }
}
