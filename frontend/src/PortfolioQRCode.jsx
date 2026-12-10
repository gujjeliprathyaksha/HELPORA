import { useEffect, useId, useRef, useState } from 'react'
import PortfolioQR, { resolvePortfolioUrl } from './components/PortfolioQR.jsx'

export default function PortfolioQRCode({
  url,
  filename,
  compact = false,
  triggerLabel = 'View QR Code',
}) {
  const dialogId = useId()
  const triggerRef = useRef(null)
  const [visible, setVisible] = useState(false)
  const [qrCode, setQrCode] = useState('')
  const [activeUrl, setActiveUrl] = useState(url)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!visible) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setVisible(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [visible])

  const open = () => {
    setError('')
    setNotice('')
    setQrCode('')
    try {
      if (!url) throw new Error('Public portfolio URL is unavailable')
      setActiveUrl(resolvePortfolioUrl(url))
      setVisible(true)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const copyPortfolioLink = async (successMessage = 'Portfolio link copied to clipboard.') => {
    if (!activeUrl) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeUrl)
      } else {
        const input = document.createElement('textarea')
        input.value = activeUrl
        input.setAttribute('readonly', '')
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        input.select()
        const copied = document.execCommand('copy')
        input.remove()
        if (!copied) throw new Error('Clipboard access is unavailable in this browser')
      }
      setError('')
      setNotice(successMessage)
    } catch (requestError) {
      setError(`Could not copy the portfolio link: ${requestError.message}`)
    }
  }

  const sharePortfolio = async () => {
    if (!activeUrl) return
    if (!navigator.share) {
      await copyPortfolioLink('Sharing is unavailable here; the portfolio link was copied instead.')
      return
    }
    try {
      const shareData = {
        title: 'Student portfolio',
        text: 'View this public student portfolio.',
        url: activeUrl,
      }
      if (qrCode) {
        const blob = await (await fetch(qrCode)).blob()
        const file = new File([blob], `${filename || 'portfolio'}-qr.png`, { type: 'image/png' })
        if (navigator.canShare?.({ files: [file] })) shareData.files = [file]
      }
      await navigator.share(shareData)
      setError('')
      setNotice('Portfolio link shared.')
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setError(`Could not share the portfolio link: ${requestError.message}`)
      }
    }
  }

  const downloadPdf = async () => {
    if (!qrCode || !activeUrl) return
    try {
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
      const qrSize = 100
      pdf.setFontSize(18)
      pdf.text('Student Portfolio QR Code', 105, 26, { align: 'center' })
      pdf.addImage(qrCode, 'PNG', (210 - qrSize) / 2, 42, qrSize, qrSize)
      pdf.setFontSize(10)
      pdf.text('Scan to view this approved public portfolio', 105, 153, { align: 'center' })
      pdf.text(pdf.splitTextToSize(activeUrl, 170), 20, 164)
      pdf.save(`${filename}-qr.pdf`)
    } catch (requestError) {
      setError(`Could not create the PDF: ${requestError.message}`)
    }
  }

  const close = () => {
    setVisible(false)
    triggerRef.current?.focus()
  }

  return <div className={`portfolio-qr-widget${compact ? ' portfolio-qr-widget--compact' : ''}`}>
    <button ref={triggerRef} className="button button-outline small" type="button" onClick={open}>
      {triggerLabel}
    </button>
    {error && !visible ? <p className="notice error" role="alert">{error}</p> : null}
    {visible ? <div className="portfolio-qr-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close()
    }}>
      <section className="portfolio-qr-modal" role="dialog" aria-modal="true" aria-labelledby={`${dialogId}-title`}>
        <div className="portfolio-qr-modal__header">
          <div>
            <p className="eyebrow">PUBLIC PORTFOLIO</p>
            <h2 id={`${dialogId}-title`}>Student QR Code</h2>
          </div>
          <button className="portfolio-qr-modal__close" type="button" aria-label="Close QR code dialog" autoFocus onClick={close}>×</button>
        </div>
        <PortfolioQR
          value={activeUrl}
          filename={filename}
          onQrDataUrl={setQrCode}
          onResolvedUrl={setActiveUrl}
        />
        <div className="portfolio-qr-modal__actions">
          <button className="button button-outline small" type="button" disabled={!activeUrl} onClick={sharePortfolio}>Share Portfolio</button>
          <button className="button button-outline small" type="button" disabled={!qrCode} onClick={downloadPdf}>Download as PDF</button>
        </div>
        {notice ? <p className="notice" role="status">{notice}</p> : null}
        {error && qrCode ? <p className="notice error" role="alert">{error}</p> : null}
      </section>
    </div> : null}
  </div>
}
