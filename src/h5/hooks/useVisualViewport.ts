import { useEffect } from 'react'

const KEYBOARD_GAP = 120

/** 布局视口和视觉视口的偏差。上滑收起浏览器工具栏后，多出来的高度在这里。 */
export function visualInsets(
  vv: { offsetTop: number; height: number; scale: number },
  innerHeight: number,
  typing: boolean,
) {
  if (vv.scale !== 1) return { top: 0, bottom: 0 }
  const top = Math.max(0, Math.round(vv.offsetTop))
  const rawBottom = Math.max(0, Math.round(innerHeight - vv.offsetTop - vv.height))
  if (typing && rawBottom > KEYBOARD_GAP) return { top: 0, bottom: 0 }
  return { top, bottom: rawBottom }
}

function typingInField() {
  const active = document.activeElement
  return (
    active instanceof HTMLElement &&
    (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)
  )
}

/** 把视觉视口的顶边和底边写成 CSS 变量，供吸顶头和固定底栏使用。 */
export function useVisualViewport() {
  useEffect(() => {
    const vv = window.visualViewport
    const root = document.documentElement
    if (!vv) return
    let frame = 0
    let lastTop = ''
    let lastBottom = ''
    const apply = () => {
      frame = 0
      const next = visualInsets(vv, window.innerHeight, typingInField())
      const top = `${next.top}px`
      const bottom = `${next.bottom}px`
      if (top !== lastTop) {
        lastTop = top
        root.style.setProperty('--vv-top', top)
      }
      if (bottom !== lastBottom) {
        lastBottom = bottom
        root.style.setProperty('--vv-bottom', bottom)
      }
    }
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(apply)
    }
    apply()
    vv.addEventListener('resize', schedule)
    vv.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      vv.removeEventListener('resize', schedule)
      vv.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      root.style.removeProperty('--vv-top')
      root.style.removeProperty('--vv-bottom')
    }
  }, [])
}
