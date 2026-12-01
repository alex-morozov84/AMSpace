import { useEffect, useRef } from 'react'

import type { Attachment, Operation } from './model'

import 'client-only'

export function useAttachmentUrls(rows: Operation[], editing: boolean) {
  const owned = useRef(new Set<string>())

  useEffect(() => {
    if (editing) return
    const saved = new Set(rows.flatMap((row) => row.files.map((file) => file.url)))
    for (const url of owned.current) {
      if (saved.has(url)) continue
      URL.revokeObjectURL(url)
      owned.current.delete(url)
    }
  }, [editing, rows])

  useEffect(() => {
    const urls = owned.current
    return () => {
      for (const url of urls) URL.revokeObjectURL(url)
      urls.clear()
    }
  }, [])

  function create(file: File): Attachment {
    const url = URL.createObjectURL(file)
    owned.current.add(url)
    return { name: file.name, type: file.type, size: file.size, url }
  }

  function discard(url: string) {
    if (owned.current.delete(url)) URL.revokeObjectURL(url)
  }

  return { create, discard }
}
