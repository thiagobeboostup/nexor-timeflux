import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface NeonBadgeProps {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger';
  icon?: ReactNode;
  className?: string;
}

export function NeonBadge({ children, variant = 'primary', icon, className }: NeonBadgeProps) {
  const variants = {
    primary: 'bg-primary/20 text-primary',
    secondary: 'bg-muted text-muted-foreground',
    success: 'bg-primary/20 text-primary',
    warning: 'bg-yellow-500/20 text-yellow-500',
    danger: 'bg-destructive/20 text-destructive'
  };

  return (
    <span className={cn(
      'inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium',
      variants[variant],
      className
    )}>
      {icon}
      {children}
    </span>
  );
}
