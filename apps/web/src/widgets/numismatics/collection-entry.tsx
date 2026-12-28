'use client'

import dynamic from 'next/dynamic'

import { Loading } from './loading'

export const Collection = dynamic(
  () => import('./collection').then((module) => module.Collection),
  {
    ssr: false,
    loading: Loading,
  }
)
