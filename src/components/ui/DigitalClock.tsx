import { useState, useEffect } from 'react';

interface DigitalClockProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showDate?: boolean;
}

export function DigitalClock({ size = 'lg', showDate = false }: DigitalClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hours = time.getHours().toString().padStart(2, '0');
  const minutes = time.getMinutes().toString().padStart(2, '0');
  const seconds = time.getSeconds().toString().padStart(2, '0');

  const sizeClasses = {
    sm: 'text-2xl',
    md: 'text-4xl',
    lg: 'text-6xl',
    xl: 'text-8xl',
  };

  const formatDate = () => {
    const options: Intl.DateTimeFormatOptions = { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    };
    return time.toLocaleDateString('es-ES', options);
  };

  return (
    <div className="text-center">
      <div className={`digital-clock ${sizeClasses[size]} animate-glow`}>
        <span>{hours}</span>
        <span className="animate-pulse">:</span>
        <span>{minutes}</span>
        <span className="animate-pulse">:</span>
        <span>{seconds}</span>
      </div>
      {showDate && (
        <p className="text-muted-foreground mt-2 capitalize">
          {formatDate()}
        </p>
      )}
    </div>
  );
}
