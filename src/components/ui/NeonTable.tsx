import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => ReactNode;
  className?: string;
}

interface NeonTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  emptyMessage?: string;
  isLoading?: boolean;
}

export function NeonTable<T>({ 
  columns, 
  data, 
  keyExtractor,
  emptyMessage = 'No hay datos disponibles',
  isLoading = false
}: NeonTableProps<T>) {
  return (
    <div className="overflow-x-auto scrollbar-cyber">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            {columns.map((col) => (
              <th 
                key={col.key}
                className={cn(
                  'text-left py-3 px-4 text-sm font-medium text-muted-foreground',
                  col.className
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr 
              key={keyExtractor(item)} 
              className="border-b border-border/50 hover:bg-secondary/50 transition-colors"
            >
              {columns.map((col) => (
                <td key={col.key} className={cn('py-3 px-4 text-sm text-foreground', col.className)}>
                  {col.render ? col.render(item) : (item as Record<string, unknown>)[col.key] as ReactNode}
                </td>
              ))}
            </tr>
          ))}
          {data.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-muted-foreground">
                {isLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="pulse-dot" />
                    <span>Cargando...</span>
                  </div>
                ) : emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
