import { cn } from '@/lib/utils';

interface NeonLoaderProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function NeonLoader({ size = 'md', className }: NeonLoaderProps) {
  const sizes = {
    sm: 'w-6 h-6',
    md: 'w-10 h-10',
    lg: 'w-16 h-16'
  };

  return (
    <div className={cn('flex items-center justify-center', className)}>
      <div className={cn(
        'relative rounded-full animate-spin',
        sizes[size]
      )}>
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary border-r-primary neon-glow" />
        <div className="absolute inset-1 rounded-full border border-primary/20" />
      </div>
    </div>
  );
}

export function NeonPageLoader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <NeonLoader size="lg" />
      <p className="text-muted-foreground text-sm animate-pulse">Cargando...</p>
    </div>
  );
}
