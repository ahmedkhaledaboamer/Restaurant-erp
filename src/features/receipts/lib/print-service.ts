/**
 * Printing for receipts, kitchen tickets (KOT) and shift reports.
 *
 * Today it renders the document into a hidden `#print-root` and calls `window.print()`
 * (the browser's print dialog, with an 80 mm page). A native printer bridge (ESC/POS over USB,
 * a cloud print API…) can replace `print()` here without touching any screen.
 */
import type { ReactElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

export type PaperSize = '80mm' | 'a4'

export interface PrintJob {
  content: ReactElement
  paper?: PaperSize
}

const ROOT_ID = 'print-root'
const STYLE_ID = 'print-service-style'

const css = (paper: PaperSize) => `
#${ROOT_ID} { display: none; }
@media print {
  @page { size: ${paper === '80mm' ? '80mm auto' : 'A4'}; margin: ${paper === '80mm' ? '0' : '12mm'}; }
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body > *:not(#${ROOT_ID}) { display: none !important; }
  #${ROOT_ID} { display: block !important; color: #000; }
  #${ROOT_ID} .print-break { break-after: page; page-break-after: always; }
}`

function mount(paper: PaperSize) {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!style) {
    style = document.createElement('style')
    style.id = STYLE_ID
    document.head.appendChild(style)
  }
  style.textContent = css(paper)
  document.getElementById(ROOT_ID)?.remove()
  const host = document.createElement('div')
  host.id = ROOT_ID
  host.dataset.paper = paper
  document.body.appendChild(host)
  return host
}

async function imagesReady(host: HTMLElement) {
  const images = [...host.querySelectorAll('img')]
  await Promise.all(images.map((img) => img.decode().catch(() => undefined)))
}

let printing = false

export const printService = {
  /** Prints a document; resolves once the print dialog has been handed the page. */
  async print({ content, paper = '80mm' }: PrintJob) {
    if (printing) return
    printing = true
    const host = mount(paper)
    const root = createRoot(host)
    try {
      flushSync(() => root.render(content))
      await imagesReady(host)
      await new Promise((r) => requestAnimationFrame(() => r(undefined)))
      window.print()
    } finally {
      // Browsers block on print(); clean up on the next tick either way
      setTimeout(() => {
        root.unmount()
        host.remove()
        printing = false
      }, 0)
    }
  },
}
