import 'client-only'

const channelName = 'amcore-browser-session'
const changed = 'changed'

export function notifyBrowserSessionChanged() {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(channelName)
  channel.postMessage(changed)
  channel.close()
}

export function observeBrowserSessionChanged(onChange: () => void) {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  const channel = new BroadcastChannel(channelName)
  channel.onmessage = ({ data }) => {
    if (data === changed) onChange()
  }
  return () => channel.close()
}
