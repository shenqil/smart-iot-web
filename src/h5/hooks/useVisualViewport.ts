import { useEffect } from 'react'

const KEYBOARD_GAP = 120

/** 布局视口和视觉视口的偏差。上滑收起浏览器工具栏后，多出来的高度在这里。 */
export function visualInsets(
  vv: { offsetTop: number; height: number; scale: number },
  innerHeight: number,
  typing: boolean,
) {
  if (vv.scale !== 1) return { top: 0, bottom: 0, keyboard: 0 }
  const top = Math.max(0, Math.round(vv.offsetTop))
  const rawBottom = Math.max(0, Math.round(innerHeight - vv.offsetTop - vv.height))
  // 软键盘不抬固定底栏。Safari 不缩小布局视口，改由页面高度让出这块区域。
  if (typing && rawBottom > KEYBOARD_GAP) return { top: 0, bottom: 0, keyboard: rawBottom }
  return { top, bottom: rawBottom, keyboard: 0 }
}

/** 输入框被视觉视口挡住时，滚动容器需要补上的距离。正数向下滚，负数向上滚。 */
export function focusScrollDelta(
  rect: { top: number; bottom: number },
  visibleTop: number,
  visibleBottom: number,
  margin = 12,
) {
  const coveredBelow = rect.bottom - (visibleBottom - margin)
  if (coveredBelow > 0) return coveredBelow
  const coveredAbove = visibleTop + margin - rect.top
  if (coveredAbove > 0) return -coveredAbove
  return 0
}

function typingInField() {
  const active = document.activeElement
  return (
    active instanceof HTMLElement &&
    (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)
  )
}

function scrollableAncestor(el: HTMLElement) {
  let node = el.parentElement
  while (node && node !== document.body && node !== document.documentElement) {
    const overflowY = getComputedStyle(node).overflowY
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
      return node
    }
    node = node.parentElement
  }
  return null
}

function revealFocusedField(vv: VisualViewport) {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || !typingInField()) return
  const scroller = scrollableAncestor(active)
  if (!scroller) return
  const delta = focusScrollDelta(active.getBoundingClientRect(), vv.offsetTop, vv.offsetTop + vv.height)
  if (delta !== 0) scroller.scrollTop += delta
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
    let lastKeyboard = ''
    const apply = () => {
      frame = 0
      const next = visualInsets(vv, window.innerHeight, typingInField())
      const top = `${next.top}px`
      const bottom = `${next.bottom}px`
      const keyboard = `${next.keyboard}px`
      if (top !== lastTop) {
        lastTop = top
        root.style.setProperty('--vv-top', top)
      }
      if (bottom !== lastBottom) {
        lastBottom = bottom
        root.style.setProperty('--vv-bottom', bottom)
      }
      if (keyboard !== lastKeyboard) {
        lastKeyboard = keyboard
        root.style.setProperty('--keyboard-inset', keyboard)
      }
      if (next.keyboard > 0) revealFocusedField(vv)
    }
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(apply)
    }
    apply()
    vv.addEventListener('resize', schedule)
    vv.addEventListener('scroll', schedule)
    window.addEventListener('resize', schedule)
    document.addEventListener('focusin', schedule)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      vv.removeEventListener('resize', schedule)
      vv.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('focusin', schedule)
      root.style.removeProperty('--vv-top')
      root.style.removeProperty('--vv-bottom')
      root.style.removeProperty('--keyboard-inset')
    }
  }, [])
}
