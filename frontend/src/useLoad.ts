import { useCallback, useEffect, useState, type DependencyList } from 'react'
import { ApiError, errorMessage } from './api'

type LoadState<T> = {
  data: T | null
  error: string | null
  /** HTTP status of the failure (404 → "not found" screens); 0 = network. */
  errorStatus: number | null
  loading: boolean
}

/**
 * Loads data on mount (and when `deps` change) and exposes loading / error / reload.
 * Enough for Sprint 1; switch to a query library if caching or sharing between pages is needed.
 */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList = []) {
  const [state, setState] = useState<LoadState<T>>({
    data: null,
    error: null,
    errorStatus: null,
    loading: true,
  })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    load().then(
      (data) => active && setState({ data, error: null, errorStatus: null, loading: false }),
      (err: unknown) =>
        active &&
        setState({
          data: null,
          error: errorMessage(err),
          errorStatus: err instanceof ApiError ? err.status : null,
          loading: false,
        }),
    )
    return () => {
      active = false
    }
    // `load` is a new function each render; `deps` says when to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null, errorStatus: null }))
    setVersion((v) => v + 1)
  }, [])

  return { ...state, reload }
}
