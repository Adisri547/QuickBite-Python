import { useEffect } from 'react'

export function useOrderUpdates(reload) {
  useEffect(() => {
    function refresh() {
      if (!document.hidden) reload({ background: true })
    }
    const timer = setInterval(refresh, 8000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reload])
}
