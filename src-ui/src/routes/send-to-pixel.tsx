import { Link, createFileRoute } from '@tanstack/react-router';
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCircleCheck,
  IconCircleDashed,
  IconCircleX,
  IconFolder,
  IconLoader2,
  IconRefresh,
  IconSend,
  IconX,
} from '@tabler/icons-react';
import { open } from '@tauri-apps/plugin-dialog';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { EventV1 } from '@cli-protocol';
import ConversionStatsPanel from '@/components/activity-stats/conversion-panel';
import TransferStatsPanel from '@/components/activity-stats/transfer-panel';
import { AdbPushCommandBar } from '@/components/adb-push-command-bar';
import { ConnectionStatus } from '@/components/connection-status';
import { DeviceInfoCard } from '@/components/device-info-card';
import SelectFiles from '@/components/select-files';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import SplitColumn from '@/components/ui/split-column';
import { useDragDrop } from '@/hooks/use-drag-drop';
import { usePixel } from '@/hooks/use-pixel';
import { formatAdbPushCommand } from '@/lib/adb-push-command';
import { ALL_EXTENSIONS, PIXEL_CAMERA_DIR } from '@/lib/constants';
import { findDirectoryPath } from '@/lib/path';
import { formatBytes } from '@/lib/storage-size';
import type { PushSpaceCheckResult } from '@/lib/types';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/send-to-pixel')({
  staticData: {
    pageTitle: 'Send to Pixel',
    pageDescription:
      'Drop a folder to make it Pixel-ready in place, then push it to the camera roll.',
  },
  component: SendToPixelPage,
});

/** Where the unified preprocess → push flow currently stands. */
type FlowPhase =
  | { readonly step: 'idle' }
  | { readonly step: 'preprocessing' }
  /** Copy process exited; waiting to read its session summary. */
  | { readonly step: 'preprocessed'; readonly exitCode: number }
  | { readonly step: 'preprocess-failed'; readonly detail: string }
  | { readonly step: 'checking-space' }
  | { readonly step: 'confirm-space'; readonly check: PushSpaceCheckResult }
  | { readonly step: 'pushing' }
  | { readonly step: 'push-failed'; readonly detail: string | null }
  | { readonly step: 'done' };

/** Counts from the preprocess session's final event. */
interface PreprocessSummary {
  readonly total: number;
  readonly updated: number;
  readonly skipped: number;
  readonly failed: number;
}

type StepStatus = 'pending' | 'running' | 'done' | 'failed';

interface FlowStep {
  readonly title: string;
  readonly description: string;
  readonly status: StepStatus;
}

const IDLE: FlowPhase = { step: 'idle' };

function basenameOf(p: string): string {
  return p.split('/').pop() ?? p;
}

/** Last `session` end event for the in-place copy run, if it was emitted. */
function findCopySessionEnd(events: ReadonlyArray<EventV1>): PreprocessSummary | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (
      event.kind === 'session' &&
      event.phase === 'end' &&
      event.command === 'copy'
    ) {
      return {
        total: event.total ?? 0,
        updated: event.processed ?? 0,
        skipped: event.skipped ?? 0,
        failed: event.failed ?? 0,
      };
    }
  }
  return null;
}

/** Last structured error detail emitted by the CLI, if any. */
function findLastErrorDetail(events: ReadonlyArray<EventV1>): string | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (event.kind === 'error') {
      return event.detail ?? event.code;
    }
  }
  return null;
}

function describeSpaceCheck(check: PushSpaceCheckResult): string {
  if (check.status === 'insufficient') {
    return `This folder is about ${formatBytes(check.needBytes)}, but the Pixel only has ${check.freeLabel} free (including a safety margin). Pushing may fail or fill the device.`;
  }
  if (check.status === 'unknown') {
    const sizePart =
      check.needBytes != null
        ? ` Payload is about ${formatBytes(check.needBytes)}.`
        : '';
    return `${check.reason}${sizePart} You can still push, but the app could not confirm the transfer will fit.`;
  }
  return '';
}

function preprocessStatus(phase: FlowPhase): StepStatus {
  switch (phase.step) {
    case 'idle':
      return 'pending';
    case 'preprocessing':
    case 'preprocessed':
      return 'running';
    case 'preprocess-failed':
      return 'failed';
    default:
      return 'done';
  }
}

function spaceStatus(phase: FlowPhase): StepStatus {
  switch (phase.step) {
    case 'checking-space':
    case 'confirm-space':
      return 'running';
    case 'pushing':
    case 'push-failed':
    case 'done':
      return 'done';
    default:
      return 'pending';
  }
}

function pushStatus(phase: FlowPhase): StepStatus {
  switch (phase.step) {
    case 'pushing':
      return 'running';
    case 'push-failed':
      return 'failed';
    case 'done':
      return 'done';
    default:
      return 'pending';
  }
}

function StepIcon({ status }: { readonly status: StepStatus }) {
  switch (status) {
    case 'running':
      return <IconLoader2 className="size-4 shrink-0 animate-spin text-primary" />;
    case 'done':
      return (
        <IconCircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      );
    case 'failed':
      return <IconCircleX className="size-4 shrink-0 text-destructive" />;
    case 'pending':
      return <IconCircleDashed className="size-4 shrink-0 text-muted-foreground" />;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function SendToPixelPage() {
  const pixel = usePixel();
  const [folder, setFolder] = useState<string | null>(null);
  const [phase, setPhase] = useState<FlowPhase>(IDLE);
  const [summary, setSummary] = useState<PreprocessSummary | null>(null);

  const isBusy =
    pixel.isRunning ||
    phase.step === 'preprocessing' ||
    phase.step === 'preprocessed' ||
    phase.step === 'checking-space' ||
    phase.step === 'pushing';

  useEffect(() => {
    if (pixel.isConnected && !pixel.isRunning) {
      void pixel.refreshDeviceInfo();
    }
    // Only re-probe when connection flips on.
  }, [pixel.isConnected]);

  const startPush = useCallback(
    async (path: string) => {
      setPhase({ step: 'pushing' });
      await pixel.pushPaths([path], {
        onFinish: (code) => {
          setPhase(
            code === 0 ? { step: 'done' } : { step: 'push-failed', detail: null },
          );
        },
      });
    },
    [pixel],
  );

  const checkSpaceThenPush = useCallback(
    async (path: string) => {
      if (!pixel.isConnected) {
        setPhase({
          step: 'push-failed',
          detail: 'The Pixel is not connected. Reconnect it and retry the push.',
        });
        return;
      }
      setPhase({ step: 'checking-space' });
      try {
        const check = await pixel.checkPushSpace([path]);
        if (check.status === 'ok') {
          await startPush(path);
          return;
        }
        setPhase({ step: 'confirm-space', check });
      } catch (error) {
        setPhase({
          step: 'push-failed',
          detail: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [pixel, startPush],
  );

  const startFlow = useCallback(
    (path: string) => {
      if (pixel.isRunning) return;
      if (!pixel.isConnected) {
        toast.error('Connect your Pixel before sending a folder.');
        return;
      }
      pixel.clearLogs();
      setFolder(path);
      setSummary(null);
      setPhase({ step: 'preprocessing' });
      void pixel.copy([path], {
        writeMode: 'overwrite',
        onFinish: (exitCode) => setPhase({ step: 'preprocessed', exitCode }),
      });
    },
    [pixel],
  );

  // Copy exits 0 even when individual files fail, so gate the push on the
  // session summary rather than the exit code alone.
  useEffect(() => {
    if (phase.step !== 'preprocessed' || folder === null) return;

    const result = findCopySessionEnd(pixel.activityEvents);
    setSummary(result);

    if (phase.exitCode !== 0 || result === null) {
      setPhase({
        step: 'preprocess-failed',
        detail:
          findLastErrorDetail(pixel.activityEvents) ??
          `Preprocessing exited with code ${phase.exitCode}.`,
      });
      return;
    }

    if (result.failed > 0) {
      setPhase({
        step: 'preprocess-failed',
        detail: `${result.failed} of ${result.total} file${result.total === 1 ? '' : 's'} could not be updated.`,
      });
      return;
    }

    void checkSpaceThenPush(folder);
  }, [phase, folder, pixel.activityEvents, checkSpaceThenPush]);

  const selectFolder = useCallback(async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Select Folder to Send to Pixel',
    });
    if (selected && typeof selected === 'string') {
      startFlow(selected);
    }
  }, [startFlow]);

  const { isDragging } = useDragDrop({
    extensions: ALL_EXTENSIONS,
    onDrop: (paths) => {
      void (async () => {
        if (isBusy) return;
        const directory = await findDirectoryPath(paths);
        if (!directory) {
          toast.error('Drop a folder to send to your Pixel.');
          return;
        }
        startFlow(directory);
      })();
    },
  });

  const reset = useCallback(() => {
    pixel.clearLogs();
    setFolder(null);
    setSummary(null);
    setPhase(IDLE);
  }, [pixel]);

  if (folder === null) {
    return (
      <div className="flex grow flex-col gap-4">
        {!pixel.isConnected ? (
          <ConnectionStatus
            isConnected={pixel.isConnected}
            isConnectionCheckPending={pixel.isConnectionCheckPending}
            disableRefresh={pixel.isRunning}
            onRefresh={() => {
              void pixel.checkConnection({ interactive: true });
            }}
          />
        ) : null}
        <SelectFiles
          icon={<IconSend size={32} className="text-primary" />}
          title="Drop a folder to send"
          description="Videos are renamed to .mp4 in place, then the folder is pushed to your Pixel's camera roll."
          isDragging={isDragging}
          onClickFolder={() => void selectFolder()}
          disabled={pixel.isRunning || !pixel.isConnected}
        />
      </div>
    );
  }

  const summaryLabel =
    summary !== null
      ? `${summary.updated} updated · ${summary.skipped} unchanged · ${summary.failed} failed`
      : 'Rename videos to .mp4; leave photos as they are';

  const steps: ReadonlyArray<FlowStep> = [
    {
      title: 'Preprocess in place',
      description: summaryLabel,
      status: preprocessStatus(phase),
    },
    {
      title: 'Check free space',
      description: 'Make sure the folder fits on the device',
      status: spaceStatus(phase),
    },
    {
      title: 'Push to Pixel',
      description: `Upload to ${PIXEL_CAMERA_DIR}`,
      status: pushStatus(phase),
    },
  ];

  const showTransferStats =
    phase.step === 'pushing' ||
    phase.step === 'push-failed' ||
    phase.step === 'done';

  return (
    <SplitColumn>
      <AlertDialog
        open={phase.step === 'confirm-space'}
        onOpenChange={(isOpen) => {
          if (isOpen) return;
          setPhase((prev) =>
            prev.step === 'confirm-space'
              ? {
                  step: 'push-failed',
                  detail: 'Push cancelled. Free up space on the Pixel and retry.',
                }
              : prev,
          );
        }}
      >
        <AlertDialogContent size="default">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {phase.step === 'confirm-space' &&
              phase.check.status === 'insufficient'
                ? 'Not enough free space'
                : 'Could not verify free space'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {phase.step === 'confirm-space'
                ? describeSpaceCheck(phase.check)
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                void startPush(folder);
              }}
            >
              Push anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <IconFolder size={16} className="text-primary" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{basenameOf(folder)}</p>
              <p className="truncate text-xs text-muted-foreground">{folder}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={reset}
            disabled={isBusy}
            className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-destructive"
            aria-label="Clear folder"
          >
            <IconX size={16} />
          </Button>
        </div>

        <ol className="flex flex-col gap-3">
          {steps.map((item) => (
            <li key={item.title} className="flex items-start gap-3">
              <span className="flex h-5 items-center">
                <StepIcon status={item.status} />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span
                  className={cn(
                    'text-sm font-medium leading-tight',
                    item.status === 'pending' && 'text-muted-foreground',
                  )}
                >
                  {item.title}
                </span>
                <span className="text-xs text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </li>
          ))}
        </ol>

        {phase.step === 'preprocess-failed' ? (
          <Alert variant="destructive">
            <IconAlertTriangle className="size-4" />
            <AlertTitle>Preprocessing had problems</AlertTitle>
            <AlertDescription>
              {phase.detail} Nothing was pushed.
            </AlertDescription>
            <AlertAction>
              <Button
                variant="secondary"
                size="sm"
                disabled={pixel.isRunning || !pixel.isConnected}
                onClick={() => {
                  void checkSpaceThenPush(folder);
                }}
              >
                Push anyway
              </Button>
            </AlertAction>
          </Alert>
        ) : null}

        {phase.step === 'push-failed' ? (
          <div className="flex flex-col gap-2">
            <Alert variant="destructive">
              <IconAlertTriangle className="size-4" />
              <AlertTitle>Push did not finish</AlertTitle>
              <AlertDescription>
                {phase.detail ??
                  (pixel.transferInterrupted
                    ? 'The Pixel disconnected mid-transfer. The last file may be incomplete on the device.'
                    : 'The transfer failed. Check the details below and retry.')}
              </AlertDescription>
              <AlertAction>
                <Button
                  variant="secondary"
                  size="sm"
                  className="gap-2"
                  disabled={pixel.isRunning || !pixel.isConnected}
                  onClick={() => {
                    void checkSpaceThenPush(folder);
                  }}
                >
                  <IconRefresh className="size-3.5" />
                  Retry push
                </Button>
              </AlertAction>
            </Alert>
            {phase.detail === null ? (
              <AdbPushCommandBar command={formatAdbPushCommand([folder])} />
            ) : null}
          </div>
        ) : null}

        {showTransferStats ? <TransferStatsPanel /> : <ConversionStatsPanel />}

        {phase.step === 'done' ? (
          <div className="flex flex-wrap items-center gap-4">
            <Button
              type="button"
              className="gap-2"
              onClick={() => void selectFolder()}
            >
              <IconSend size={16} />
              Send another folder
            </Button>
            <Link
              to="/manage-device"
              className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            >
              Browse files on device
              <IconArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-col gap-4">
        {!pixel.isConnected ? (
          <ConnectionStatus
            isConnected={pixel.isConnected}
            isConnectionCheckPending={pixel.isConnectionCheckPending}
            disableRefresh={pixel.isRunning}
            onRefresh={() => {
              void pixel.checkConnection({ interactive: true });
            }}
          />
        ) : null}
        <DeviceInfoCard
          info={pixel.deviceInfo}
          disabled={!pixel.isConnected || isBusy}
          onRefresh={() => {
            void pixel.refreshDeviceInfo();
          }}
        />
      </div>
    </SplitColumn>
  );
}
