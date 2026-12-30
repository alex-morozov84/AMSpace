import type { OpenAPIObject } from '@nestjs/swagger'

import type { ProductOperation } from '../openapi-inventory'

export const productOperations: readonly ProductOperation[] = [
  {
    key: 'get /organizations/{orgId}/portal',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'post /organizations/{orgId}/portal/invitations',
    security: [{ bearer: [] }],
    status: '202',
    kind: 'json',
  },
  {
    key: 'patch /organizations/{orgId}/portal/members/{userId}',
    security: [{ bearer: [] }],
    status: '204',
    kind: 'none',
  },
  { key: 'get /numismatics/filters', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'post /numismatics/gallery', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /numismatics/coins/{id}', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /numismatics', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'put /numismatics', security: [{ bearer: [] }], status: '200', kind: 'json' },
  {
    key: 'put /numismatics/uploads/{batchId}/{id}',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  { key: 'get /numismatics/photos/{id}', security: [{ bearer: [] }], status: '200', kind: 'json' },
  {
    key: 'get /numismatics/photos/{id}/{variant}',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'binary',
  },
  {
    key: 'get /finance/balances/comparison',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'get /finance/balances/directory',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'put /finance/balances/directory',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  { key: 'get /finance/balances', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'put /finance/balances/account', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'put /finance/balances/group', security: [{ bearer: [] }], status: '200', kind: 'json' },
  {
    key: 'put /finance/balances/snapshot',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'post /finance/catalog/rename/preview',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  { key: 'put /finance/catalog/rename', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /finance/sources', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'post /finance/sources', security: [{ bearer: [] }], status: '201', kind: 'json' },
  { key: 'get /finance/sources/{id}', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'patch /finance/sources/{id}', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /finance/tags', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'patch /finance/tags/{id}', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'delete /finance/tags/{id}', security: [{ bearer: [] }], status: '204', kind: 'none' },
  { key: 'get /finance/catalog', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /finance/catalog/entries', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /finance/catalog/recent', security: [{ bearer: [] }], status: '200', kind: 'json' },
  {
    key: 'get /finance/catalog/deduction-links',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'put /finance/catalog/deduction-links',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  { key: 'get /finance/catalog/groups', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'put /finance/catalog/groups', security: [{ bearer: [] }], status: '200', kind: 'json' },
  {
    key: 'delete /finance/catalog/groups',
    security: [{ bearer: [] }],
    status: '204',
    kind: 'none',
  },
  { key: 'post /finance/catalog/entries', security: [{ bearer: [] }], status: '204', kind: 'none' },
  {
    key: 'patch /finance/catalog/entries',
    security: [{ bearer: [] }],
    status: '204',
    kind: 'none',
  },
  { key: 'put /finance/catalog/links', security: [{ bearer: [] }], status: '204', kind: 'none' },
  { key: 'put /finance/catalog/favorite', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'get /finance/trips', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'put /finance/trips', security: [{ bearer: [] }], status: '200', kind: 'json' },
  {
    key: 'get /finance/operations/{operationId}/attachments',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'put /finance/operations/{operationId}/attachments/{attachmentId}',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'get /finance/operations/{operationId}/attachments/{attachmentId}',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'binary',
  },
  {
    key: 'delete /finance/operations/{operationId}/attachments/{attachmentId}',
    security: [{ bearer: [] }],
    status: '204',
    kind: 'none',
  },
  {
    key: 'get /finance/operations/filter-options',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'get /finance/operations/income-report',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'get /finance/operations/income-report/operations',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'get /finance/operations/monthly-report',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'get /finance/operations/totals',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  { key: 'get /finance/operations', security: [{ bearer: [] }], status: '200', kind: 'json' },
  { key: 'post /finance/operations', security: [{ bearer: [] }], status: '201', kind: 'json' },
  {
    key: 'patch /finance/operations/{id}',
    security: [{ bearer: [] }],
    status: '200',
    kind: 'json',
  },
  {
    key: 'delete /finance/operations/{id}',
    security: [{ bearer: [] }],
    status: '204',
    kind: 'none',
  },
  { key: 'get /portal/access', security: [{ bearer: [] }], status: '200', kind: 'json' },
]
export const productUploads: readonly string[] = [
  'put /numismatics/uploads/{batchId}/{id}',
  'put /finance/operations/{operationId}/attachments/{attachmentId}',
]
export const productChecks: readonly { title: string; verify(document: OpenAPIObject): void }[] = [
  {
    title: 'documents AMSpace invitation conflicts and missing members',
    verify(document) {
      expect(
        document.paths['/organizations/{orgId}/portal/invitations']?.post?.responses
      ).toHaveProperty('409')
      expect(
        document.paths['/organizations/{orgId}/portal/members/{userId}']?.patch?.responses
      ).toHaveProperty('404')
    },
  },
  {
    title: 'documents source identifiers and catalog merge conflicts',
    verify(document) {
      const route = document.paths['/finance/sources/{id}']
      for (const operation of [route?.get, route?.patch]) {
        expect(operation?.parameters).toContainEqual(
          expect.objectContaining({
            in: 'path',
            name: 'id',
            required: true,
            schema: expect.objectContaining({ format: 'uuid' }),
          })
        )
      }
      expect(
        document.paths['/finance/catalog/rename/preview']?.post?.responses?.['409']
      ).toBeDefined()
    },
  },
  {
    title: 'documents the conflict response when saving an unavailable catalog favorite',
    verify(document) {
      expect(document.paths['/finance/catalog/favorite']?.put?.responses?.['409']).toBeDefined()
    },
  },
  {
    title: 'documents the income report scope and catalog link conflicts',
    verify(document) {
      const report = document.paths['/finance/operations/income-report']
      expect(report?.get?.parameters).toContainEqual(
        expect.objectContaining({ name: 'accountScope', required: true, in: 'query' })
      )
      expect(
        document.paths['/finance/operations/income-report/operations']?.get?.parameters
      ).toContainEqual(expect.objectContaining({ name: 'month', required: true, in: 'query' }))
      const details = document.paths['/finance/operations/income-report/operations']?.get
      for (const operation of [report?.get, details]) {
        expect(operation?.description).toContain('Use excludedCategoryIds only with groupIds.')
        for (const name of ['groupIds', 'categoryIds', 'excludedCategoryIds']) {
          expect(operation?.parameters).toContainEqual(
            expect.objectContaining({
              name,
              required: false,
              in: 'query',
              schema: expect.objectContaining({ maxLength: 4095 }),
            })
          )
        }
      }
      expect(report?.get?.description).toContain('allocationByGroup')
      expect(document.paths['/finance/catalog/entries']?.get?.parameters).toContainEqual(
        expect.objectContaining({
          name: 'archived',
          schema: expect.objectContaining({ enum: ['true', 'all'] }),
        })
      )
      expect(
        document.paths['/finance/catalog/deduction-links']?.put?.responses?.['409']
      ).toBeDefined()
      expect(document.paths['/finance/catalog/groups']?.delete?.responses?.['409']).toBeDefined()
    },
  },
  {
    title:
      'documents the optional category group kind without changing the default for old clients',
    verify(document) {
      const groups = document.paths['/finance/catalog/groups']
      for (const operation of [groups?.get, groups?.delete]) {
        expect(operation?.parameters).toContainEqual(
          expect.objectContaining({
            in: 'query',
            name: 'kind',
            required: false,
            schema: expect.objectContaining({ enum: ['expense', 'income'] }),
          })
        )
      }
    },
  },
  {
    title: 'documents opt-in tags on finance operation rows',
    verify(document) {
      expect(document.paths['/finance/balances/comparison']?.get?.parameters).toContainEqual(
        expect.objectContaining({ in: 'query', name: 'intervals', required: false })
      )
      for (const suffix of ['', '/totals', '/monthly-report']) {
        expect(document.paths['/finance/operations' + suffix]?.get?.parameters).toContainEqual(
          expect.objectContaining({ in: 'query', name: 'reconciliation', required: false })
        )
      }
      const operation = document.paths['/finance/operations']?.get
      expect(operation?.parameters).toContainEqual(
        expect.objectContaining({
          in: 'query',
          name: 'includeTags',
          required: false,
          schema: expect.objectContaining({ enum: ['true'] }),
        })
      )
    },
  },
  {
    title: 'documents only the supported preview variants on the private attachment download',
    verify(document) {
      const operation =
        document.paths['/finance/operations/{operationId}/attachments/{attachmentId}']?.get
      expect(operation?.parameters).toContainEqual(
        expect.objectContaining({
          in: 'query',
          name: 'variant',
          required: false,
          schema: expect.objectContaining({ enum: ['small', 'medium'] }),
        })
      )
    },
  },
]
