import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface NeonClockProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showDate?: boolean;
  showSeconds?: boolean;
  className?: string;
}

export function NeonClock({ size = 'lg', showDate = false, showSeconds = true, className }: NeonClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const sizes = {
    sm: 'text-2xl',
    md: 'text-4xl',
    lg: 'text-5xl',
    xl: 'text-6xl md:text-7xl'
  };

  const formatTime = () => {
    const hours = time.getHours().toString().padStart(2, '0');
    const minutes = time.getMinutes().toString().padStart(2, '0');
    const seconds = time.getSeconds().toString().padStart(2, '0');
    
    return showSeconds ? `${hours}:${minutes}:${seconds}` : `${hours}:${minutes}`;
  };

  const formatDate = () => {
    return time.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  };

  return (
    <div className={cn('text-center', className)}>
      <div className={cn('digital-clock', sizes[size])}>
        {formatTime()}
      </div>
      {showDate && (
        <p className="text-muted-foreground text-sm md:text-base mt-2 capitalize">
          {formatDate()}
        </p>
      )}
    </div>
  );
}
