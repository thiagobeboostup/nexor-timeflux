import { ReactNode, ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

interface NeonButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'outline' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: ReactNode;
}

export function NeonButton({ 
  children, 
  variant = 'primary', 
  size = 'md',
  isLoading = false,
  icon,
  className,
  disabled,
  ...props 
}: NeonButtonProps) {
  const variants = {
    primary: 'cyber-btn',
    outline: 'cyber-btn-outline',
    danger: 'cyber-btn-danger'
  };

  const sizes = {
    sm: 'px-4 py-2 text-sm',
    md: 'px-6 py-3',
    lg: 'px-8 py-4 text-lg'
  };

  return (
    <button
      className={cn(
        variants[variant],
        sizes[size],
        'flex items-center justify-center gap-2',
        (disabled || isLoading) && 'opacity-50 cursor-not-allowed',
        className
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : icon}
      {children}
    </button>
  );
}
