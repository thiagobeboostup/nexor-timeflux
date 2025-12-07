import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface NeonCardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
  glow?: 'soft' | 'normal' | 'intense';
}

export function NeonCard({ children, className, hover = false, glow = 'soft' }: NeonCardProps) {
  const glowStyles = {
    soft: 'neon-glow-soft',
    normal: 'neon-glow',
    intense: 'neon-glow-intense'
  };

  return (
    <div className={cn(
      hover ? 'cyber-card-hover' : 'cyber-card',
      glowStyles[glow],
      className
    )}>
      {children}
    </div>
  );
}
