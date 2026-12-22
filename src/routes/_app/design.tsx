import { createFileRoute } from '@tanstack/react-router'
import { DesignPage } from '@/features/design-system/components/design-page'

/** Living style guide — available to every signed-in user. */
export const Route = createFileRoute('/_app/design')({
  component: DesignPage,
})
