import { PackageDocument } from '../packages/PackageDocument'
import { useLibrary } from '../storage/LibraryContext'
import { canonicalize, resolveSlug } from '../slugs'
import { PackageDetail } from '../packages/PackageDetail'
import { PackageList } from '../packages/PackageList'

/** #/packages lists packages; #/package/<id> shows one package. */
export function PackagesView({ id, document }: { id?: string; document?: number }) {
  const { data } = useLibrary()
  const item = id ? resolveSlug(data?.packages, id) : undefined
  if (data && item) canonicalize(data, { view: 'packages', id: item.id, document })
  const realId = item?.id ?? id
  if (realId && document) return <PackageDocument key={realId + document} id={realId} versionNumber={document} />
  return realId ? <PackageDetail key={realId} id={realId} /> : <PackageList />
}
