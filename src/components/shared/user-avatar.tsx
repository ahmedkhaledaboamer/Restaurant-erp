import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn, hashHue, initials } from '@/lib/utils'

const sizes = {
  xs: 'size-6 text-[10px]',
  sm: 'size-8 text-[11px]',
  md: 'size-9 text-xs',
  lg: 'size-12 text-sm',
  xl: 'size-20 text-xl',
  '2xl': 'size-24 text-2xl',
}

interface UserAvatarProps {
  name: string
  src?: string | null
  size?: keyof typeof sizes
  className?: string
  /** Show online/status ring */
  status?: 'active' | 'inactive'
}

/** Avatar with a deterministic gradient fallback built from the user's name. */
export function UserAvatar({ name, src, size = 'md', className, status }: UserAvatarProps) {
  const hue = hashHue(name)
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <Avatar className={cn(sizes[size])}>
        {src && <AvatarImage src={src} alt={name} />}
        <AvatarFallback
          className="font-semibold text-white"
          style={{
            backgroundImage: `linear-gradient(135deg, hsl(${hue} 70% 58%), hsl(${(hue + 40) % 360} 65% 45%))`,
          }}
        >
          {initials(name)}
        </AvatarFallback>
      </Avatar>
      {status && (
        <span
          className={cn(
            'absolute bottom-0 end-0 size-2.5 rounded-full ring-2 ring-card',
            status === 'active' ? 'bg-success' : 'bg-muted-foreground/50',
          )}
          aria-hidden
        />
      )}
    </span>
  )
}
