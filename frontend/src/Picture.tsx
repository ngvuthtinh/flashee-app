import { useState, type ReactNode } from 'react'

interface PictureProps {
  src: string | null | undefined
  alt: string
  className?: string
  fallback: ReactNode // shown when there is no image or the file does not load
}

export default function Picture({ src, alt, className, fallback }: PictureProps) {
  // Remember which URL failed, so switching to another image tries again.
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return <>{fallback}</>
  return <img src={src} alt={alt} loading="lazy" className={className} onError={() => setFailed(src)} />
}
