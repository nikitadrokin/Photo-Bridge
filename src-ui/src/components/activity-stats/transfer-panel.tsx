import { useMemo } from 'react';
import { IconCircleCheck, IconStack2, IconCircleX } from '@tabler/icons-react';
import { buildAlertRows } from '@/lib/activity-format';
import { usePixel } from '@/hooks/use-pixel';
import { cn } from '@/lib/utils';
import StatsPanel from '@/components/activity-stats/panel';
import StatCard from '@/components/activity-stats/card';

/**
 * Progress, stat cards, and warning/error banners for the transfer page.
 * Reads from usePixel() internally — no props needed.
 */
const TransferStatsPanel: React.FC = () => {
  const { activityEvents, isRunning, activeOperation } = usePixel();

  const lastTransferBytes = useMemo(() => {
    for (let i = activityEvents.length - 1; i >= 0; i--) {
      const event = activityEvents[i];
      if (event.kind === 'push_bytes' || event.kind === 'pull_bytes') {
        return event;
      }
    }
    return null;
  }, [activityEvents]);

  const pushedVsPulledLabel =
    lastTransferBytes?.kind === 'pull_bytes' ? 'Pulled' : 'Pushed';

  const lastProgress = useMemo(() => {
    for (let i = activityEvents.length - 1; i >= 0; i--) {
      const event = activityEvents[i];
      if (event.kind === 'progress') return event;
    }
    return null;
  }, [activityEvents]);

  const alertRows = useMemo(
    () => buildAlertRows(activityEvents),
    [activityEvents],
  );

  const stats = useMemo(() => {
    let success = 0;
    let failed = 0;
    let lastCompletedFiles = 0;
    let lastTotalFiles = 0;

    for (const event of activityEvents) {
      if (event.kind === 'progress') {
        lastCompletedFiles = event.done;
        lastTotalFiles = event.total;
      } else if (event.kind === 'success') {
        success++;
      } else if (event.kind === 'error') {
        failed++;
      } else if (event.kind === 'push_bytes' || event.kind === 'pull_bytes') {
        lastCompletedFiles = event.completedFiles;
        lastTotalFiles = event.totalFiles;
      }
    }

    if (lastTotalFiles > 0) {
      return {
        success: lastCompletedFiles,
        failed,
        total: lastTotalFiles,
      };
    }

    return { success, failed, total: null };
  }, [activityEvents]);

  const hasProgressFromFiles = lastProgress != null && lastProgress.total > 0;
  const hasProgressFromBytes =
    lastTransferBytes != null && lastTransferBytes.totalFiles > 0;
  const progressDone = hasProgressFromFiles
    ? lastProgress.done
    : hasProgressFromBytes
      ? (lastTransferBytes?.completedFiles ?? 0)
      : 0;
  const progressTotal = hasProgressFromFiles
    ? lastProgress.total
    : hasProgressFromBytes
      ? (lastTransferBytes?.totalFiles ?? 0)
      : 0;

  const fileTotalBytes = lastTransferBytes?.fileTotalBytes;
  const inFlightFraction =
    lastTransferBytes != null &&
    fileTotalBytes != null &&
    fileTotalBytes > 0 &&
    lastTransferBytes.completedFiles === progressDone
      ? Math.min(1, lastTransferBytes.bytesTransferred / fileTotalBytes)
      : 0;
  const progressRatio =
    progressTotal > 0
      ? Math.min(1, (progressDone + inFlightFraction) / progressTotal)
      : 0;

  const subtitle =
    activeOperation === 'push'
      ? 'Pushing to Pixel'
      : activeOperation === 'pull'
        ? 'Pulling from Pixel'
        : 'Transfer Progress';

  const totalDisplay =
    stats.total != null
      ? String(stats.total)
      : isRunning
        ? '—'
        : String(stats.success + stats.failed);

  const idle =
    !isRunning &&
    stats.success === 0 &&
    stats.failed === 0 &&
    (stats.total == null || stats.total === 0);

  return (
    <StatsPanel
      subtitle={subtitle}
      progress={
        progressTotal > 0
          ? {
              done: progressDone,
              total: progressTotal,
              ratio: progressRatio,
            }
          : null
      }
      alertRows={alertRows}
    >
      <StatCard
        label="Total"
        value={totalDisplay}
        icon={<IconStack2 size={13} />}
        valueClassName={idle ? 'text-muted-foreground/70' : undefined}
      />
      <StatCard
        label={pushedVsPulledLabel}
        value={String(stats.success)}
        icon={
          <IconCircleCheck
            size={13}
            className={cn(
              idle
                ? 'text-muted-foreground'
                : 'text-emerald-600 dark:text-emerald-400',
            )}
          />
        }
        valueClassName={idle ? 'text-muted-foreground/70' : undefined}
      />
      <StatCard
        label="Failed"
        value={String(stats.failed)}
        icon={
          <IconCircleX
            size={13}
            className={cn(
              stats.failed > 0 ? 'text-destructive' : 'text-muted-foreground',
            )}
          />
        }
        valueClassName={cn(
          stats.failed > 0
            ? 'text-destructive'
            : 'text-muted-foreground/70',
        )}
      />
    </StatsPanel>
  );
};

export default TransferStatsPanel;
