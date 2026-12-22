/**
 * Route `staticData` used by the staff shell. `chrome: 'focus'` hides the sidebar and top bar
 * for full-screen work surfaces (POS, KDS, waiter mode) that bring their own header.
 */
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    chrome?: 'focus'
  }
}

export {}
