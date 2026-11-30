/* global document, navigator, MessageChannel, setTimeout, clearTimeout, URL, FormData, crypto, window */
const form = document.querySelector('form')
const status = document.querySelector('[role=status]')
const alert = document.querySelector('[role=alert]')
const entries = document.querySelector('ol')
const data = document.querySelector('main').dataset
const urls = new Set()

async function worker(command, args = {}) {
  const registration = await navigator.serviceWorker.ready
  if (!registration.active) throw new Error('not-ready')
  const channel = new MessageChannel()
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 8000)
      channel.port1.onmessage = ({ data: result }) => {
        clearTimeout(timer)
        if (result.ok) resolve(result.value)
        else reject(new Error(result.code))
      }
      registration.active.postMessage({ scope: 'finance-offline', command, args }, [channel.port2])
    })
  } finally {
    channel.port1.close()
  }
}

function display(label, value) {
  const row = document.createElement('li')
  row.textContent = label
  if (value) row.append(value)
  entries.append(row)
}

function clearFiles() {
  for (const url of urls) URL.revokeObjectURL(url)
  urls.clear()
}

async function refresh() {
  entries.replaceChildren()
  clearFiles()
  try {
    const saved = await worker('list')
    form.hidden = false
    for (const entry of saved) {
      const assets = document.createElement('ul')
      for (const { file } of entry.files) {
        const url = URL.createObjectURL(file)
        urls.add(url)
        const link = document.createElement('a')
        link.href = url
        link.download = file.name
        link.textContent = file.name
        const item = document.createElement('li')
        item.append(link)
        assets.append(item)
      }
      const amount = new Intl.NumberFormat(document.documentElement.lang, {
        style: 'currency',
        currency: 'RUB',
      }).format(entry.amount / 100)
      display(amount + ' / ' + (entry.kind === 'income' ? data.income : data.expense), assets)
    }
  } catch {
    form.hidden = true
    alert.textContent = data.notTrusted
  }
}

function currentMinute() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Moscow',
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(new Date())
    .replace(' ', 'T')
}

function amountMinor(value) {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) return 0
  const [whole, fraction = ''] = value.split(/[.,]/)
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(amount) ? amount : 0
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const submit = event.submitter
  if (!submit || form.getAttribute('aria-busy') === 'true') return
  const fields = new FormData(form)
  const amount = amountMinor(String(fields.get('amount') ?? '').trim())
  alert.textContent = ''
  status.textContent = ''
  if (amount <= 0) {
    alert.textContent = data.invalidAmount
    return
  }
  const input = form.elements.namedItem('files')
  const selected = Array.from(input.files)
  if (selected.length > 5 || selected.some((file) => file.size > 10 * 1024 * 1024)) {
    alert.textContent = data.invalidFiles
    return
  }
  const category = String(fields.get('category') ?? '').trim()
  const operation = {
    id: crypto.randomUUID(),
    kind: submit.value,
    at: currentMinute(),
    amount,
    category: category ? { value: category, mode: 'review' } : undefined,
    note: String(fields.get('note') ?? '').trim(),
    files: selected.map((file) => ({ id: crypto.randomUUID(), file })),
  }
  form.setAttribute('aria-busy', 'true')
  try {
    await worker('enqueue', { operation })
    form.reset()
    status.textContent = data.saved
    await refresh()
  } catch {
    alert.textContent = data.failed
  } finally {
    form.removeAttribute('aria-busy')
  }
})

navigator.serviceWorker.addEventListener('message', ({ data: message }) => {
  if (message?.scope === 'finance-offline-owner-changed') void refresh()
})
window.addEventListener('pagehide', clearFiles)
void refresh()
