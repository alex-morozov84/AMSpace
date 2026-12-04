import Image from 'next/image'

import { cn } from '@/shared/lib/utils'

export function AMSpaceLogo({
  className,
  decorative = false,
}: {
  className?: string
  decorative?: boolean
}) {
  const alt = decorative ? '' : 'AMSpace'

  return (
    <>
      <Image
        src="/logo-dark.png"
        width={267}
        height={152}
        alt={alt}
        unoptimized
        className={cn('h-9 w-auto dark:hidden', className)}
      />
      <Image
        src="/logo-light.png"
        width={267}
        height={152}
        alt={alt}
        unoptimized
        className={cn('hidden h-9 w-auto dark:block', className)}
      />
    </>
  )
}
