import { cloneElement, forwardRef, useRef } from 'react'
import { Transition } from 'react-transition-group'

let lastPointerOrigin = null
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
        lastPointerOrigin = { x: e.clientX, y: e.clientY }
      }
    },
    { capture: true, passive: true },
  )
}

function getCollapsedTransform(origin) {
  if (!origin || typeof window === 'undefined') {
    return 'translate3d(0, 20px, 0) scale(0.92)'
  }
  const vw = window.innerWidth || 1280
  const vh = window.innerHeight || 800
  const dx = Math.round(origin.x - vw / 2)
  const dy = Math.round(origin.y - vh / 2)
  return `translate3d(${dx}px, ${dy}px, 0) scale(0.24, 0.14)`
}

/**
 * Transition phóng ra từ vị trí vừa click và thu gọn ngược về vị trí đó khi đóng,
 * áp dụng đồng bộ cho toàn bộ MUI Dialog qua theme.
 */
const OriginZoomTransition = forwardRef(function OriginZoomTransition(props, ref) {
  const {
    children,
    in: inProp,
    onEnter,
    onEntering,
    onEntered,
    onExit,
    onExiting,
    onExited,
    timeout = { enter: 360, exit: 260 },
    ...other
  } = props

  const nodeRef = useRef(null)
  const originRef = useRef(null)

  const getPaper = () => {
    const root = nodeRef.current
    if (!root) return null
    return root.querySelector?.('.MuiDialog-paper') || root
  }

  const setRef = (node) => {
    nodeRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
    const childRef = children?.props?.ref
    if (typeof childRef === 'function') childRef(node)
    else if (childRef) childRef.current = node
  }

  const handleEnter = (isAppearing) => {
    originRef.current = lastPointerOrigin
    const paper = getPaper()
    if (paper) {
      paper.style.animation = 'none'
      paper.style.transition = 'none'
      paper.style.transformOrigin = 'center center'
      paper.style.transform = getCollapsedTransform(originRef.current)
      paper.style.opacity = '0'
      paper.style.willChange = 'transform, opacity'
      void paper.offsetHeight
    }
    if (onEnter) onEnter(nodeRef.current, isAppearing)
  }

  const handleEntering = (isAppearing) => {
    const paper = getPaper()
    if (paper) {
      const dur = typeof timeout === 'number' ? timeout : (timeout?.enter ?? 380)
      paper.style.transition = `transform ${dur}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${Math.round(dur * 0.72)}ms ease-out`
      paper.style.transform = 'translate3d(0, 0, 0) scale(1)'
      paper.style.opacity = '1'
    }
    if (onEntering) onEntering(nodeRef.current, isAppearing)
  }

  const handleEntered = (isAppearing) => {
    const paper = getPaper()
    if (paper) {
      paper.style.willChange = 'auto'
    }
    if (onEntered) onEntered(nodeRef.current, isAppearing)
  }

  const handleExit = () => {
    const paper = getPaper()
    if (paper) {
      const dur = typeof timeout === 'number' ? timeout : (timeout?.exit ?? 280)
      paper.style.animation = 'none'
      paper.style.willChange = 'transform, opacity'
      paper.style.transform = 'translate3d(0, 0, 0) scale(1)'
      paper.style.opacity = '1'
      void paper.offsetHeight
      paper.style.transition = `transform ${dur}ms cubic-bezier(0.4, 0, 1, 1), opacity ${Math.round(dur * 0.85)}ms ease-in`
      paper.style.transform = getCollapsedTransform(originRef.current)
      paper.style.opacity = '0'
    }
    if (onExit) onExit(nodeRef.current)
  }

  const handleExiting = () => {
    if (onExiting) onExiting(nodeRef.current)
  }

  const handleExited = () => {
    const paper = getPaper()
    if (paper) {
      paper.style.transition = ''
      paper.style.transform = ''
      paper.style.opacity = ''
      paper.style.willChange = ''
    }
    if (onExited) onExited(nodeRef.current)
  }

  return (
    <Transition
      appear
      in={inProp}
      nodeRef={nodeRef}
      timeout={timeout}
      onEnter={handleEnter}
      onEntering={handleEntering}
      onEntered={handleEntered}
      onExit={handleExit}
      onExiting={handleExiting}
      onExited={handleExited}
      {...other}
    >
      {(state, childProps) =>
        cloneElement(children, {
          ref: setRef,
          style: {
            visibility: state === 'exited' && !inProp ? 'hidden' : undefined,
            ...children.props.style,
          },
          ...childProps,
        })
      }
    </Transition>
  )
})

export default OriginZoomTransition
