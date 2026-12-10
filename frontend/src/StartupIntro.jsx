import { useEffect, useState } from 'react'
import './StartupIntro.css'

const word = 'PORTFOLIO'

export default function StartupIntro() {
  const [visible, setVisible] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (!visible) return undefined
    const timer = window.setTimeout(() => setVisible(false), 3000)
    return () => window.clearTimeout(timer)
  }, [visible])

  if (!visible) return null

  return (
    <div className="startup-intro" role="dialog" aria-label="Portfolio introduction">
      <button className="startup-intro__skip" type="button" onClick={() => setVisible(false)}>Skip intro</button>
      <div className="startup-intro__content">
        <span className="startup-intro__glow" aria-hidden="true" />
        <p className="startup-intro__word" aria-hidden="true">
          {Array.from(word).map((letter, index) => <span className="startup-intro__letter" style={{ '--letter-index': index }} key={`${letter}-${index}`}>{letter}</span>)}
        </p>
        <span className="startup-intro__sr-only">PORTFOLIO</span>
      </div>
    </div>
  )
}
