import { Button } from '@/components/ui/button';
import StatCard, { StatRow } from '@/components/activity-stats/card';
import type { DeviceInfoState } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  IconRefresh,
  IconBox,
  IconBattery2,
  IconDatabase,
  IconLoader2,
} from '@tabler/icons-react';

interface DeviceInfoCardProps {
  readonly info: DeviceInfoState;
  readonly disabled: boolean;
  readonly onRefresh: () => void;
  readonly refreshing?: boolean;
  readonly className?: string;
}

export function DeviceInfoCard({
  info,
  disabled,
  onRefresh,
  refreshing,
  className,
}: DeviceInfoCardProps) {
  const loading = info.status === 'loading';
  const ok = info.status === 'ok';
  const busy = loading || refreshing;

  const batteryLabel =
    ok && info.batteryPct !== undefined ? `${info.batteryPct}%` : undefined;
  const free = ok ? info.storageAvail : undefined;
  const total = ok ? info.storageTotal : undefined;

  const display = (value: string | undefined) =>
    loading ? '–' : (value ?? '–');
  const dim = (value: string | undefined) =>
    loading || !value ? 'text-muted-foreground/45' : undefined;

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">Device</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2.5 text-xs"
          disabled={disabled || !!busy}
          onClick={onRefresh}
        >
          {busy ? (
            <IconLoader2 className="size-3 animate-spin" />
          ) : (
            <IconRefresh className="size-3" />
          )}
          Refresh
        </Button>
      </div>

      <StatRow>
        <StatCard
          icon={<IconBattery2 size={13} />}
          label="Battery"
          value={display(batteryLabel)}
          valueClassName={dim(batteryLabel)}
        />
        <StatCard
          icon={<IconBox size={13} />}
          label="Free"
          value={display(free)}
          valueClassName={dim(free)}
        />
        <StatCard
          icon={<IconDatabase size={13} />}
          label="Total"
          value={display(total)}
          valueClassName={dim(total)}
        />
      </StatRow>
    </div>
  );
}
