import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { BackHandler, StyleSheet, View } from 'react-native'

type Overlay = { show: (node: ReactNode, onDismiss: () => void) => void; hide: () => void }

const OverlayContext = createContext<Overlay | null>(null)

/**
 * Renders one floating layer (a menu) above every screen, in the app's own window: an Android
 * Modal opens a dialog window that drops the status bar's icon colour.
 */
export function OverlayProvider({ children }: { children: ReactNode }) {
  const [layer, setLayer] = useState<{ node: ReactNode; onDismiss: () => void } | null>(null)
  const show = useCallback((node: ReactNode, onDismiss: () => void) => setLayer({ node, onDismiss }), [])
  const hide = useCallback(() => setLayer(null), [])
  const value = useMemo(() => ({ show, hide }), [show, hide])

  const onDismiss = layer?.onDismiss
  useEffect(() => {
    if (!onDismiss) return
    // System Back closes the layer before it leaves the screen.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss()
      return true
    })
    return () => subscription.remove()
  }, [onDismiss])

  return (
    <OverlayContext.Provider value={value}>
      {children}
      {layer ? <View style={StyleSheet.absoluteFill}>{layer.node}</View> : null}
    </OverlayContext.Provider>
  )
}

export function useOverlay(): Overlay {
  const value = useContext(OverlayContext)
  if (!value) throw new Error('useOverlay must be used inside OverlayProvider')
  return value
}
