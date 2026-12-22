import { Toaster as Sonner } from 'sonner'
import { useAppSelector } from '@/app/hooks'
import { useResolvedTheme } from '@/hooks/use-theme'

type ToasterProps = React.ComponentProps<typeof Sonner>

function Toaster(props: ToasterProps) {
  const theme = useResolvedTheme()
  const language = useAppSelector((s) => s.ui.language)
  return (
    <Sonner
      theme={theme}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      position={language === 'ar' ? 'bottom-left' : 'bottom-right'}
      richColors
      closeButton
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'group toast !rounded-xl !border-border !bg-popover !text-popover-foreground !shadow-elevated !font-sans',
          description: '!text-muted-foreground',
          actionButton: '!bg-primary !text-primary-foreground',
          cancelButton: '!bg-muted !text-muted-foreground',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
