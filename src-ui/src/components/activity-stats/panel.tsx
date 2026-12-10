import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { ActivityRow } from '@/lib/activity-format';
import { StatRow } from '@/components/activity-stats/card';

interface StatsPanelProps {
  subtitle?: string | null;
  progress?: {
    done: number;
    total: number;
    /** 0–1 fill for the bar; defaults to done/total when omitted. */
    ratio?: number;
  } | null;
  alertRows?: ActivityRow[];
  children?: ReactNode;
}

/**
 * Shared layout shell for activity/transfer stat panels.
 * Renders a subtitle header, optional progress bar / alerts, and a soft
 * StatRow for whatever StatCard children you pass in.
 */
const StatsPanel: React.FC<StatsPanelProps> = ({
  subtitle,
  progress,
  alertRows = [],
  children,
}) => {
  const hasProgress = progress != null && progress.total > 0;
  const hasAlerts = alertRows.length > 0;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted-foreground">
          {subtitle ?? 'Progress'}
        </p>
        {hasProgress ? (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {progress.done}/{progress.total}
          </span>
        ) : null}
      </div>

      {hasProgress ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-[width] duration-300 ease-out"
            style={{
              width: `${Math.min(
                100,
                Math.round(
                  (progress.ratio ?? progress.done / progress.total) * 100,
                ),
              )}%`,
            }}
          />
        </div>
      ) : null}

      {hasAlerts ? (
        <div className="max-h-36 space-y-2 overflow-y-auto overscroll-y-none pr-1">
          {alertRows.map((row) => (
            <div
              key={row.key}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-xs leading-snug',
                row.tone === 'error' &&
                  'border-destructive/30 bg-destructive/5 text-destructive',
                row.tone === 'warn' &&
                  'border-amber-500/25 bg-amber-500/5 text-amber-700 dark:text-amber-400',
              )}
            >
              {row.text}
            </div>
          ))}
        </div>
      ) : null}

      {children ? <StatRow>{children}</StatRow> : null}
    </div>
  );
};

export default StatsPanel;
