import dynamic from 'next/dynamic'

import { CatalogSkeleton } from './catalog-loading'

export const CatalogPrototype = dynamic(
  () => import('./catalog-prototype').then((module) => module.CatalogPrototype),
  { loading: CatalogSkeleton }
)
