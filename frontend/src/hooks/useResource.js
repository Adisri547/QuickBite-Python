import { useCallback, useEffect, useRef, useState } from 'react'
import { get, message } from '../services/api'

export function useResource(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const [request, setRequest] = useState({ revision: 0, background: false })
  const reload = useCallback((options) => {
    setRequest((previous) => ({ revision: previous.revision + 1, background: options?.background === true }))
  }, [])
  const lastPath = useRef()
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const silent = request.background && lastPath.current === path
    lastPath.current = path
    if (!silent) setState((old) => ({ ...old, loading: true, error: '' }))
    get(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ data, error: '', loading: false })
    }).catch((error) => {
      if (controller.signal.aborted) return
      setState((old) => silent && old.data !== null ? old : { data: null, error: message(error), loading: false })
    })
    return () => controller.abort()
  }, [path, request])
  return { ...state, reload }
}
