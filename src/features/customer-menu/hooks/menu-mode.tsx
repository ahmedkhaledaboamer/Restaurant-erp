import { Link, useNavigate } from '@tanstack/react-router'
import { createContext, type ReactNode, useCallback, useContext } from 'react'

/** Which menu we are on: the online menu, or a table's dine-in menu (from its QR code). */
const MenuModeContext = createContext<{ tableToken?: string }>({})

export function MenuModeProvider({
  tableToken,
  children,
}: {
  tableToken?: string
  children: ReactNode
}) {
  return <MenuModeContext.Provider value={{ tableToken }}>{children}</MenuModeContext.Provider>
}

export const useMenuMode = () => useContext(MenuModeContext)

/** Opens an item's details (as a child route, so it has its own shareable URL). */
export function useOpenItem() {
  const { tableToken } = useMenuMode()
  const navigate = useNavigate()
  return useCallback(
    (itemId: string) =>
      tableToken
        ? navigate({
            to: '/t/$tableToken/item/$itemId',
            params: { tableToken, itemId },
            resetScroll: false,
          })
        : navigate({ to: '/menu/item/$itemId', params: { itemId }, resetScroll: false }),
    [navigate, tableToken],
  )
}

interface ItemLinkProps {
  itemId: string
  className?: string
  children?: ReactNode
  'aria-label'?: string
  tabIndex?: number
}

export function ItemLink({ itemId, ...props }: ItemLinkProps) {
  const { tableToken } = useMenuMode()
  return tableToken ? (
    <Link
      to="/t/$tableToken/item/$itemId"
      params={{ tableToken, itemId }}
      resetScroll={false}
      {...props}
    />
  ) : (
    <Link to="/menu/item/$itemId" params={{ itemId }} resetScroll={false} {...props} />
  )
}
