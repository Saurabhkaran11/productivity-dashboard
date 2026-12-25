import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

const ConfirmContext = createContext(null)

/** Provides `confirm({ title, body, action })`, which resolves to true or false. */
export function ConfirmProvider({ children }) {
  const dialogRef = useRef(null)
  const [request, setRequest] = useState(null)

  const confirm = useCallback((options) => new Promise((resolve) => {
    setRequest({ ...options, resolve })
  }), [])

  useEffect(() => {
    if (request && !dialogRef.current.open) dialogRef.current.showModal()
  }, [request])

  function close(answer) {
    request?.resolve(answer)
    setRequest(null)
    dialogRef.current.close()
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        ref={dialogRef}
        className="confirm"
        aria-labelledby="confirm-title"
        onCancel={(event) => { event.preventDefault(); close(false) }}
      >
        {request && (
          <>
            <h2 id="confirm-title">{request.title}</h2>
            {request.body && <p>{request.body}</p>}
            <div className="confirm-actions">
              <button type="button" className="btn btn-outline" onClick={() => close(false)}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={() => close(true)}>{request.action}</button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmContext.Provider>
  )
}

export const useConfirm = () => useContext(ConfirmContext)
