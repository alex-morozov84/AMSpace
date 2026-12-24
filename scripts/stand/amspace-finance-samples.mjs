import { financePreviewApi } from './amspace-finance-api.mjs'

// Fixed IDs and the recorded first launch time keep retried operation payloads identical.
const examples = [
  ['Продукты', 'Магазин у дома', 'Питание', 124000, 'Продукты на неделю'],
  ['Кафе', 'Кафе «Маяк»', 'Питание', 42000, 'Обед в кафе'],
  ['Транспорт', 'Метро', 'В дороге', 18000, 'Проезд'],
  ['Такси', 'Городское такси', 'В дороге', 65000, 'Поездка домой'],
  ['Бытовые покупки', 'Магазин для дома', 'Дом', 79000, 'Лампа'],
  ['Аптека', null, null, 35000, 'Покупка в аптеке'],
  ['Подработка', null, null, 1600000, 'Оплата за макет', 'income'],
]

const sampleId = (index) => 'f8939273-daca-4222-94f8-' + String(index).padStart(12, '0')

export async function writeFinanceSamples(api, occurredAt) {
  const groups = new Map()
  for (const [
    index,
    [category, merchant, group, amountMinor, description, kind = 'expense'],
  ] of examples.entries()) {
    if (group && !groups.has(group)) {
      const id = sampleId(100 + index)
      await api('catalog/groups', 'PUT', { id, name: group })
      groups.set(group, id)
    }
    await api('operations', 'POST', {
      id: sampleId(index),
      kind,
      occurredAt,
      amountMinor,
      currency: 'RUB',
      category,
      merchant,
      description,
      note: null,
      needsReview: false,
      catalogCategory: true,
      ...(merchant && { catalogMerchant: true, attachMerchant: true }),
    })
  }
  const categories = await api('catalog/entries?kind=expense')
  const places = await api('catalog/entries?kind=merchant')
  const income = await api('catalog/entries?kind=income')
  for (const [category, merchant, group] of examples) {
    const entry = [...categories.items, ...income.items].find((item) => item.name === category)
    if (!entry) throw new Error('Sample operation missing from finance catalog: ' + category)
    if (!group) continue
    const place = places.items.find((item) => item.name === merchant)
    if (!place) throw new Error('Missing sample payment place: ' + merchant)
    await api('catalog/entries', 'PATCH', {
      id: entry.id,
      groupId: groups.get(group),
      changes: [{ id: place.id, linked: true, favorite: group === 'Питание' }],
    })
  }
}

export async function prepareFinanceSamples(page, response, origin, occurredAt) {
  const api = await financePreviewApi(page, response, origin)
  await writeFinanceSamples(api, occurredAt)
}
