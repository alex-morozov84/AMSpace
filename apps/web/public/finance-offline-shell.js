/* global document, navigator, MessageChannel, setTimeout, clearTimeout, crypto, window, fetch, createImageBitmap */
const main = document.querySelector('main')
const quickEntry = main.querySelector('.quick-entry')
const menu = main.querySelector('.menu')
const dialog = main.querySelector('dialog')
const form = dialog.querySelector('form')
const amountInput = form.elements.namedItem('amount')
const picker = form.elements.namedItem('files')
const files = form.querySelector('.files')
const alert = form.querySelector('[role=alert]')
const notice = main.querySelector('.notice')
const toast = main.querySelector('[role=status]')
const data = main.dataset
const attachments = new Map()
const mimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
let kind
let draftId
let toastTimer
let reconnecting = false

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

async function addThumbnail(row, file) {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return
  const bitmap = await createImageBitmap(file).catch(() => undefined)
  if (!bitmap) return
  try {
    if (!row.isConnected) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 88
    canvas.setAttribute('aria-hidden', 'true')
    const context = canvas.getContext('2d')
    if (!context) return
    const side = Math.min(bitmap.width, bitmap.height)
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height
    )
    row.prepend(canvas)
  } finally {
    bitmap.close()
  }
}

function addFile(file) {
  const id = crypto.randomUUID()
  const row = document.createElement('li')
  const name = document.createElement('span')
  name.textContent = file.name
  name.title = file.name
  const remove = document.createElement('button')
  remove.className = 'icon'
  remove.type = 'button'
  remove.textContent = '×'
  remove.setAttribute('aria-label', data.remove + ' ' + file.name)
  remove.addEventListener('click', () => {
    attachments.delete(id)
    row.remove()
    alert.textContent = ''
    picker.focus()
  })
  row.append(name, remove)
  files.append(row)
  attachments.set(id, file)
  void addThumbnail(row, file)
}

picker.addEventListener('change', () => {
  const selected = Array.from(picker.files)
  picker.value = ''
  alert.textContent = ''
  for (const file of selected) {
    if (attachments.size >= 5 || file.size > 10 * 1024 * 1024 || !mimeTypes.has(file.type)) {
      alert.textContent = data.invalidFiles
      continue
    }
    addFile(file)
  }
})

function clearDraft() {
  attachments.clear()
  files.replaceChildren()
  form.reset()
  alert.textContent = ''
  amountInput.removeAttribute('aria-invalid')
}

function setSaving(saving) {
  form.setAttribute('aria-busy', String(saving))
  for (const field of form.elements) field.disabled = saving
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (form.getAttribute('aria-busy') === 'true') return
  const amount = amountMinor(amountInput.value.trim())
  alert.textContent = ''
  if (amount <= 0) {
    amountInput.setAttribute('aria-invalid', 'true')
    alert.textContent = data.invalidAmount
    amountInput.focus()
    return
  }
  amountInput.removeAttribute('aria-invalid')
  const operation = {
    id: draftId,
    kind,
    at: currentMinute(),
    amount,
    note: '',
    files: Array.from(attachments, ([id, file]) => ({ id, file })),
  }
  setSaving(true)
  try {
    await worker('enqueue', { operation })
    dialog.close()
    toast.textContent = data.saved
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toast.textContent = ''
    }, 3000)
  } catch {
    alert.textContent = data.failed
  } finally {
    setSaving(false)
  }
})

const kindButtons = [...dialog.querySelectorAll('[data-kind]')]

function chooseKind(value) {
  kind = value
  for (const button of kindButtons) {
    const selected = button.dataset.kind === kind
    button.setAttribute('aria-pressed', String(selected))
    if (selected) dialog.querySelector('h2').textContent = button.textContent
  }
}

function openEditor(value) {
  chooseKind(value)
  draftId = crypto.randomUUID()
  dialog.showModal()
}

for (const button of quickEntry.querySelectorAll('[data-kind]')) {
  button.addEventListener('click', () => openEditor(button.dataset.kind))
}
for (const button of kindButtons) {
  button.addEventListener('click', () => chooseKind(button.dataset.kind))
}
quickEntry.querySelector('.floating-add').addEventListener('click', () => openEditor('expense'))
dialog.querySelector('.close').addEventListener('click', () => dialog.close())
dialog.addEventListener('cancel', (event) => {
  if (form.getAttribute('aria-busy') === 'true') event.preventDefault()
})
dialog.addEventListener('close', () => {
  clearDraft()
  void reconnect()
})

async function refreshAccess() {
  const trusted = await worker('active').catch(() => false)
  quickEntry.hidden = !trusted
  notice.textContent = trusted ? '' : data.notTrusted
  if (!trusted && dialog.open) dialog.close()
}

async function reconnect() {
  if (reconnecting || dialog.open || !navigator.onLine) return
  reconnecting = true
  try {
    // Probe the same protected page without replacing the capture screen with
    // an intermediate login page. Normal navigation still checks the session.
    const response = await fetch(data.financeUrl, { cache: 'no-store', redirect: 'manual' })
    if (response.ok && !dialog.open) window.location.replace(data.financeUrl)
  } catch {
    // Wi-Fi can reconnect before the server becomes reachable.
  } finally {
    reconnecting = false
  }
}

menu.addEventListener('click', (event) => {
  if (!navigator.onLine) event.preventDefault()
})
navigator.serviceWorker.addEventListener('message', ({ data: message }) => {
  if (message?.scope === 'finance-offline-owner-changed') void refreshAccess()
})
window.addEventListener('online', reconnect)
window.addEventListener('pageshow', reconnect)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void reconnect()
})
void refreshAccess()
