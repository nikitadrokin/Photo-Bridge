import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  /** Uppercase metric label shown above the value. */
  label: string;
  /** Primary metric value (prefer tabular strings). */
  value: string;
  /** Small leading icon for the label row. */
  icon: React.ReactNode;
  className?: string;
  /** Optional color/weight overrides for the value. */
  valueClassName?: string;
}

interface StatRowProps {
  children: ReactNode;
  className?: string;
}

/**
 * Soft well that groups StatCard cells into one divided metrics strip.
 */
export function StatRow({ children, className }: StatRowProps) {
  return (
    <div
      className={cn(
        'grid auto-cols-fr grid-flow-col overflow-hidden rounded-xl border border-border/70 bg-muted/30 divide-x divide-border/70',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * One metric cell inside a StatRow. Relies on the row for chrome and dividers.
 */
const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon,
  className,
  valueClassName,
}) => (
  <div className={cn('min-w-0 px-3.5 py-2.5', className)}>
    <div className="mb-1.5 flex items-center gap-1.5 text-muted-foreground">
      <span className="shrink-0 opacity-80">{icon}</span>
      <span className="truncate text-[10px] font-medium uppercase tracking-[0.08em]">
        {label}
      </span>
    </div>
    <p
      className={cn(
        'text-lg font-semibold leading-none tracking-tight tabular-nums text-foreground',
        valueClassName,
      )}
    >
      {value}
    </p>
  </div>
);

export default StatCard;
