// Hands control back to the event loop so progress can paint and the page
// stays responsive during long loops.
//
// This is a MessageChannel and not setTimeout on purpose: browsers slow
// timers in background tabs to one a second or worse, which would turn a
// 100 page export into minutes if the user switches tabs while it runs.
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })
}
