import { useEffect, useRef, useState } from 'react'
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react'

export const PORTFOLIO_QR_LOCAL_WARNING = 'Set VITE_PORTFOLIO_URL to your deployed or network URL so the QR works on phones.'

export function resolvePortfolioUrl(value, baseUrlOverride) {
  const configuredBase = baseUrlOverride?.trim() || import.meta.env.VITE_PORTFOLIO_URL?.trim() || window.location.origin
  const baseUrl = new URL(configuredBase)
  if (!['http:', 'https:'].includes(baseUrl.protocol)) {
    throw new Error('VITE_PORTFOLIO_URL must use HTTP or HTTPS.')
  }
  const targetUrl = new URL(value || '/', baseUrl)
  targetUrl.protocol = baseUrl.protocol
  targetUrl.host = baseUrl.host
  return targetUrl.toString()
}

function isLocalUrl(value) {
  try {
    return /localhost|127\.0\.0\.1/i.test(value)
      || ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'].includes(new URL(value).hostname)
  } catch {
    return false
  }
}

export default function PortfolioQR({
  value,
  filename = 'portfolio',
  onQrDataUrl,
  onResolvedUrl,
  onRetry,
  showShare = false,
  downloadLabel = 'Download QR',
  copyLabel = 'Copy Link',
  shareLabel = 'Share Portfolio',
  resourceLabel = 'portfolio',
  sectionLabel = 'Portfolio QR code',
  codeLabel = 'Scannable public portfolio QR code',
  baseUrlOverride,
}) {
  const canvasRef = useRef(null)
  const highResolutionRef = useRef(null)
  const [url, setUrl] = useState('')
  const [urlError, setUrlError] = useState('')
  const [canvasUnavailable, setCanvasUnavailable] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    try {
      const resolvedUrl = resolvePortfolioUrl(value, baseUrlOverride)
      setUrl(resolvedUrl)
      setUrlError('')
      onResolvedUrl?.(resolvedUrl)
    } catch (error) {
      setUrl('')
      setUrlError(`Could not create the ${resourceLabel} link: ${error.message}`)
      onQrDataUrl?.('')
    }
  }, [value, onQrDataUrl, onResolvedUrl, resourceLabel, baseUrlOverride])

  const isLocal = url ? isLocalUrl(url) : false

  useEffect(() => {
    if (!url || isLocal || canvasUnavailable) {
      onQrDataUrl?.('')
      return
    }
    const canvas = canvasRef.current
    if (!canvas) return
    try {
      onQrDataUrl?.(canvas.toDataURL('image/png'))
      setActionError('')
    } catch (error) {
      setCanvasUnavailable(true)
      setActionError(`Could not prepare the QR image: ${error.message}`)
      onQrDataUrl?.('')
    }
  }, [url, isLocal, canvasUnavailable, onQrDataUrl])

  const download = () => {
    const canvas = highResolutionRef.current || canvasRef.current
    if (!canvas || isLocal || urlError) return
    try {
      const anchor = document.createElement('a')
      anchor.href = canvas.toDataURL('image/png')
      anchor.download = `${filename}-qr.png`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setActionError('')
    } catch (error) {
      setActionError(`Could not download the QR image: ${error.message}`)
    }
  }

  const copy = async (successMessage = `${resourceLabel[0].toUpperCase()}${resourceLabel.slice(1)} link copied.`) => {
    if (!url || isLocal || urlError) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
      } else {
        const input = document.createElement('textarea')
        input.value = url
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        input.select()
        if (!document.execCommand('copy')) throw new Error('Clipboard access is unavailable')
        input.remove()
      }
      setActionError('')
      setActionMessage(successMessage)
    } catch (error) {
      setActionMessage('')
      setActionError(`Could not copy the ${resourceLabel} link: ${error.message}`)
    }
  }

  const share = async () => {
    if (!url || isLocal || urlError) return
    if (!navigator.share) {
      await copy('Sharing is unavailable here; the portfolio link was copied instead.')
      return
    }
    try {
      await navigator.share({
        title: 'Student portfolio',
        text: 'View this public student portfolio.',
        url,
      })
      setActionError('')
      setActionMessage('Portfolio link shared.')
    } catch (error) {
      if (error.name !== 'AbortError') {
        setActionMessage('')
        setActionError(`Could not share the portfolio link: ${error.message}`)
      }
    }
  }

  return <section className="portfolio-qr-card" aria-label={sectionLabel}>
    {urlError ? <p className="notice error" role="alert">{urlError}</p> : null}
    {isLocal ? <p className="notice error" role="alert">{PORTFOLIO_QR_LOCAL_WARNING}</p> : null}
    {url && !isLocal && !urlError ? <div className="portfolio-qr-card__image">
      {canvasUnavailable
        ? <QRCodeSVG value={url} size={220} level="H" includeMargin aria-label={codeLabel} />
        : <QRCodeCanvas ref={canvasRef} value={url} size={220} level="H" includeMargin aria-label={codeLabel} />}
      {canvasUnavailable ? null : <QRCodeCanvas ref={highResolutionRef} value={url} size={1000} level="H" includeMargin style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} />}
    </div> : null}
    {url && !urlError ? <p className="portfolio-qr-card__url">{url}</p> : null}
    <div className="portfolio-qr-card__actions">
      <button className="button button-outline small" type="button" disabled={!url || isLocal || Boolean(urlError)} onClick={download}>{downloadLabel}</button>
      <button className="button button-outline small" type="button" disabled={!url || isLocal || Boolean(urlError)} onClick={() => copy()}>{copyLabel}</button>
      {showShare ? <button className="button button-outline small" type="button" disabled={!url || isLocal || Boolean(urlError)} onClick={share}>{shareLabel}</button> : null}
    </div>
    {actionMessage ? <p className="notice" role="status">{actionMessage}</p> : null}
    {actionError ? <p className="notice error" role="alert">{actionError}</p> : null}
    {onRetry && (urlError || canvasUnavailable) ? <button className="button button-outline small" type="button" onClick={onRetry}>Retry QR generation</button> : null}
  </section>
}
