import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { AppState } from 'react-native'

/** The time, refreshed whenever the screen is shown again: tabs stay mounted for days. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now())
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') setNow(Date.now())
      })
      return () => subscription.remove()
    }, []),
  )
  return now
}
