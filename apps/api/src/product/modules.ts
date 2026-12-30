import type { ModuleMetadata } from '@nestjs/common'

import { FinanceModule } from '../core/finance/finance.module.js'
import { NumismaticsModule } from '../core/numismatics/numismatics.module.js'

type Imports = NonNullable<ModuleMetadata['imports']>

export const productWebImports: Imports = [FinanceModule, NumismaticsModule]

/** Create worker-only dynamic imports here, once per worker or combined root. */
export function productWorkerImports(): Imports {
  return [
    import('../core/numismatics/photos-worker.module.js').then(({ PhotosWorkerModule }) => ({
      module: PhotosWorkerModule,
    })),
    import('../core/finance/finance-attachments-worker.module.js').then(
      ({ FinanceAttachmentsWorkerModule }) => ({ module: FinanceAttachmentsWorkerModule })
    ),
  ]
}
