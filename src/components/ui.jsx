import { useEffect, useId, useRef, useState } from 'react'

// Small dropdown menu: closes on outside click / Escape, returns focus to its
// button, and supports arrow keys between items.
export function Menu({ label, children, items, align = 'right' }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const btnRef = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        setOpen(false)
        btnRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    wrapRef.current?.querySelector('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const onMenuKey = (e) => {
    const els = [...wrapRef.current.querySelectorAll('[role="menuitem"]')]
    const i = els.indexOf(document.activeElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = e.key === 'ArrowDown' ? (i + 1) % els.length : (i - 1 + els.length) % els.length
      els[next]?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div className="menu" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className="icon-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
      >
        {children}
      </button>
      {open && (
        <div role="menu" id={id} className={`menu-pop menu-${align}`} onKeyDown={onMenuKey}>
          {items.filter(Boolean).map((item) =>
            item.href ? (
              <a key={item.label} role="menuitem" href={item.href} className="menu-item" onClick={() => {
                  setOpen(false)
                  item.onSelect?.()
                }}>
                <span>{item.label}</span>
                {item.hint && <kbd>{item.hint}</kbd>}
              </a>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className={`menu-item${item.danger ? ' danger' : ''}`}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
              >
                <span>{item.label}</span>
                {item.hint && <kbd>{item.hint}</kbd>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}

// Native <dialog> as a modal: built-in focus trapping and Escape handling.
export function Modal({ onClose, labelledBy, className = '', children }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const d = ref.current
    if (!d.open) d.showModal()
    // "close" is dispatched asynchronously; ignore a stale one if the dialog
    // has been reopened since (React StrictMode remounts effects in dev).
    const onCloseEvt = () => {
      if (!d.open) closeRef.current()
    }
    d.addEventListener('close', onCloseEvt)
    return () => {
      d.removeEventListener('close', onCloseEvt)
      if (d.open) d.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close()
      }}
    >
      <div className="modal-body">{children}</div>
    </dialog>
  )
}

export function Toast({ toast, onUndo, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined
    const id = setTimeout(onDismiss, toast.undo ? 8000 : 4000)
    return () => clearTimeout(id)
  }, [toast, onDismiss])

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast && (
        <div className={`toast${toast.tone ? ` toast-${toast.tone}` : ''}`} key={toast.id}>
          <span className="toast-msg">{toast.message}</span>
          {toast.undo && (
            <button type="button" className="toast-btn" onClick={onUndo}>
              Undo <kbd>⌘Z</kbd>
            </button>
          )}
          <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={onDismiss}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}
