// "Item jumps into the cart": the product picture (or a swatch in the variant's colour) flies from the product to the header's cart icon.
// It is a throwaway DOM node on <body>, so it keeps flying even if React re-renders or the page changes.

const SIZE = 96
const DURATION = 750

function centerOf(element: Element) {
  const box = element.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

const isOnScreen = (element: Element) => {
  const { y } = centerOf(element)
  return y > 0 && y < window.innerHeight
}

export async function flyToCart(
  preferred: Element | null,
  fallback: Element | null,
  color: string,
  imageUrl: string | null,
): Promise<void> {
  const target = document.querySelector('[data-cart-target]')
  // On a phone the product block is often scrolled out of view: start from the button instead.
  const origin = preferred && isOnScreen(preferred) ? preferred : fallback
  if (!target || !origin || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const from = centerOf(origin)
  const to = centerOf(target)

  // Two nested nodes so x and y can ease differently, which bends the path into an arc.
  const carrier = document.createElement('div')
  carrier.setAttribute('aria-hidden', 'true')
  Object.assign(carrier.style, {
    position: 'fixed',
    left: `${from.x - SIZE / 2}px`,
    top: `${from.y - SIZE / 2}px`,
    zIndex: '50',
    pointerEvents: 'none',
  })
  const item = document.createElement('div')
  Object.assign(item.style, {
    width: `${SIZE}px`,
    height: `${SIZE}px`,
    borderRadius: '24px',
    backgroundColor: color,
    // If the file does not load, the colour underneath is what flies.
    backgroundImage: imageUrl ? `url(${JSON.stringify(imageUrl)})` : 'none',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    boxShadow: '0 12px 32px rgba(0,0,0,0.22), inset 0 0 0 1px rgba(0,0,0,0.12)',
  })
  carrier.append(item)
  document.body.append(carrier)

  const timing = { duration: DURATION, fill: 'forwards' } as const
  carrier.animate({ translate: ['0px 0px', `${to.x - from.x}px 0px`] }, { ...timing, easing: 'cubic-bezier(0.6, 0, 0.8, 0.6)' })
  item.animate({ translate: ['0px 0px', `0px ${to.y - from.y}px`] }, { ...timing, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' })
  const shrink = item.animate(
    [{ scale: 0.6 }, { scale: 1, offset: 0.2 }, { scale: 0.18, opacity: 0.7 }],
    { ...timing, easing: 'ease-in-out' },
  )

  await shrink.finished.catch(() => undefined)
  carrier.remove()
  target.animate([{ scale: 1 }, { scale: 1.45, offset: 0.4 }, { scale: 1 }], { duration: 380, easing: 'ease-out' })
}
