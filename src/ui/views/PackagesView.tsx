import { PackageDetail } from '../packages/PackageDetail'
import { PackageList } from '../packages/PackageList'

/** #/packages lists packages; #/package/<id> shows one package. */
export function PackagesView({ id }: { id?: string }) {
  return id ? <PackageDetail key={id} id={id} /> : <PackageList />
}
