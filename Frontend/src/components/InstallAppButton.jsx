import React, { useEffect, useState } from 'react'

const InstallAppButton = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [showIOSHelp, setShowIOSHelp] = useState(false)

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    if (standalone) {
      setIsInstalled(true)
      return
    }

    const ua = window.navigator.userAgent.toLowerCase()
    const iosDevice = /iphone|ipad|ipod/.test(ua) && !window.MSStream
    setIsIOS(iosDevice)

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault()
      setDeferredPrompt(event)
    }

    const handleAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
      setShowIOSHelp(false)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setIsInstalled(true)
      }
      setDeferredPrompt(null)
      return
    }

    if (isIOS) {
      setShowIOSHelp((prev) => !prev)
    }
  }

  if (isInstalled || (!deferredPrompt && !isIOS)) {
    return null
  }

  return (
    <div className='mt-3'>
      <button
        type='button'
        onClick={handleInstallClick}
        className='flex items-center justify-center gap-2 w-full py-2.5 rounded border dm-border dm-text-primary dm-bg-card font-medium text-sm hover:opacity-90'
      >
        <i className='ri-download-2-line text-base' />
        <span>Install RideMate App</span>
      </button>

      {showIOSHelp && (
        <div className='mt-2 p-3 rounded border dm-border dm-bg-surface-2 text-xs dm-text-secondary flex items-start justify-between gap-2'>
          <span>
            Tap <i className='ri-share-box-line mx-0.5' /> <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
          </span>
          <button
            type='button'
            aria-label='Close install instructions'
            onClick={() => setShowIOSHelp(false)}
            className='dm-text-muted hover:opacity-80 shrink-0'
          >
            <i className='ri-close-line text-base' />
          </button>
        </div>
      )}
    </div>
  )
}

export default InstallAppButton
