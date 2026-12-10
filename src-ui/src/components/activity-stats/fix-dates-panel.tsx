import { useMemo } from 'react';
import {
  IconCircleCheck,
  IconCircleMinus,
  IconStack2,
  IconCircleX,
} from '@tabler/icons-react';
import { buildAlertRows, deriveActivityStats } from '@/lib/activity-format';
import { cn } from '@/lib/utils';
import { usePixel } from '@/hooks/use-pixel';
import StatsPanel from './panel';
import StatCard from './card';

/**
 * Progress and outcome strip for the Fix Dates page.
 * Same StatRow UI as convert/transfer; labels tuned for date repair.
 */
const FixDatesStatsPanel: React.FC = () => {
  const { activityEvents, isRunning, activeOperation } = usePixel();
  const fixRunning = isRunning && activeOperation === 'fix-dates';

  const fixEvents = useMemo(() => {
    let start = -1;
    for (let i = activityEvents.length - 1; i >= 0; i -= 1) {
      const event = activityEvents[i];
      if (
        event.kind === 'session' &&
        event.phase === 'start' &&
        event.command === 'fix-dates'
      ) {
        start = i;
        break;
      }
    }
    if (start < 0) return [];
    return activityEvents.slice(start);
  }, [activityEvents]);

  const stats = useMemo(() => deriveActivityStats(fixEvents), [fixEvents]);

  const lastProgress = useMemo(() => {
    for (let i = fixEvents.length - 1; i >= 0; i -= 1) {
      const event = fixEvents[i];
      if (event.kind === 'progress') return event;
    }
    return null;
  }, [fixEvents]);

  const alertRows = useMemo(() => buildAlertRows(fixEvents), [fixEvents]);

  const hasSession = fixEvents.some(
    (event) => event.kind === 'session' && event.phase === 'start',
  );
  const showStats =
    hasSession ||
    fixRunning ||
    stats.added + stats.skipped + stats.failed > 0;

  if (
    !showStats &&
    alertRows.length === 0 &&
    !lastProgress &&
    !stats.subtitle
  ) {
    return null;
  }

  const totalDisplay =
    stats.total != null
      ? String(stats.total)
      : fixRunning
        ? '—'
        : '0';

  const subtitle =
    stats.subtitle ?? (fixRunning ? 'Scanning media…' : 'Fix Dates');

  // Only show a numeric progress fraction once the CLI has reported a real total.
  // A fake 0/1 placeholder made 10-file folders look like a single-item job.
  const progress =
    lastProgress ??
    (fixRunning && stats.total != null
      ? { done: 0, total: stats.total }
      : null);

  return (
    <StatsPanel
      subtitle={subtitle}
      progress={progress}
      alertRows={alertRows}
    >
      {showStats ? (
        <>
          <StatCard
            label="Total"
            value={totalDisplay}
            icon={<IconStack2 size={13} />}
          />
          <StatCard
            label="Fixed"
            value={String(stats.added)}
            icon={
              <IconCircleCheck
                size={13}
                className="text-emerald-600 dark:text-emerald-400"
              />
            }
          />
          <StatCard
            label="Skipped"
            value={String(stats.skipped)}
            icon={
              <IconCircleMinus size={13} className="text-muted-foreground" />
            }
          />
          <StatCard
            label="Failed"
            value={String(stats.failed)}
            icon={<IconCircleX size={13} className="text-destructive" />}
            valueClassName={cn(
              stats.failed > 0 ? 'text-destructive' : 'text-muted-foreground',
            )}
          />
        </>
      ) : null}
    </StatsPanel>
  );
};

export default FixDatesStatsPanel;
