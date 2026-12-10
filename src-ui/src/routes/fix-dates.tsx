import { createFileRoute } from '@tanstack/react-router';
import { IconClock, IconFolder, IconLoader2, IconX } from '@tabler/icons-react';
import { open } from '@tauri-apps/plugin-dialog';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import FixDatesStatsPanel from '@/components/activity-stats/fix-dates-panel';
import SelectFiles from '@/components/select-files';
import { Button } from '@/components/ui/button';
import { ChoiceCardRadioGroup } from '@/components/ui/choice-card';
import SplitColumn from '@/components/ui/split-column';
import { useDragDrop } from '@/hooks/use-drag-drop';
import { type FixDatesWriteMode, usePixel } from '@/hooks/use-pixel';
import { ALL_EXTENSIONS } from '@/lib/constants';
import { findDirectoryPath, useSelectedDirectory } from '@/lib/path';
import { cn } from '@/lib/utils';
import { useMediaStore } from '@/stores/media-store';

const WRITE_MODE_OPTIONS = [
  {
    value: 'overwrite' as const,
    title: 'Overwrite selected folder',
    description: 'Replace originals in place with repaired date metadata.',
  },
  {
    value: 'copy-directory' as const,
    title: 'Write to sibling folder',
    description: 'Copy files into a _FixedDates folder and write metadata there.',
  },
];

export const Route = createFileRoute('/fix-dates')({
  staticData: {
    pageTitle: 'Fix Dates',
    pageDescription:
      'Repair embedded media dates for a folder without converting files.',
  },
  component: FixDatesPage,
});

function basenameOf(p: string): string {
  const parts = p.split('/');
  return parts[parts.length - 1] ?? p;
}

function FixDatesPage() {
  const { selectedPaths, setSelectedPaths, clearSelection } = useMediaStore();
  const pixel = usePixel();
  const [writeMode, setWriteMode] =
    useState<FixDatesWriteMode>('copy-directory');

  const selectedDirectory = useSelectedDirectory(selectedPaths);
  const isBusy = pixel.isRunning && pixel.activeOperation === 'fix-dates';
  const modeLocked = pixel.isRunning;

  const jobInFocus = useMemo(() => {
    if (isBusy) return true;
    return pixel.activityEvents.some(
      (event) =>
        event.kind === 'session' &&
        event.phase === 'end' &&
        event.command === 'fix-dates',
    );
  }, [isBusy, pixel.activityEvents]);

  const selectFolder = useCallback(async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Select Media Folder',
    });
    if (selected && typeof selected === 'string') {
      setSelectedPaths([selected]);
      pixel.clearLogs();
    }
  }, [pixel, setSelectedPaths]);

  const runFixDates = useCallback(() => {
    if (!selectedDirectory) return;
    void pixel.fixDates([selectedDirectory], { writeMode });
  }, [pixel, selectedDirectory, writeMode]);

  const { isDragging } = useDragDrop({
    extensions: ALL_EXTENSIONS,
    onDrop: (paths) => {
      void (async () => {
        const directory = await findDirectoryPath(paths);
        if (!directory) {
          toast.error('Drop a folder to fix dates for a directory.');
          return;
        }
        setSelectedPaths([directory]);
        pixel.clearLogs();
      })();
    },
  });

  if (!selectedDirectory) {
    return (
      <SelectFiles
        icon={<IconFolder size={32} className="text-primary" />}
        title="No folder selected"
        description="Fix Dates works on one folder at a time. Use this when files are
        already Pixel-compatible and only need metadata repair."
        isDragging={isDragging}
        onClickFolder={() => void selectFolder()}
        disabled={pixel.isRunning}
      />
    );
  }

  return (
    <SplitColumn>
      <div
        className={cn(
          'flex flex-col gap-4',
          jobInFocus &&
            '@min-[64rem]/split:col-span-2 @min-[64rem]/split:max-w-xl',
        )}
      >
        <div className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <IconFolder size={16} className="text-primary" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {basenameOf(selectedDirectory)}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {selectedDirectory}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              clearSelection();
              pixel.clearLogs();
            }}
            className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-destructive"
            aria-label="Clear selection"
            disabled={pixel.isRunning}
          >
            <IconX size={16} />
          </Button>
        </div>

        <ChoiceCardRadioGroup
          legend="Write mode"
          value={writeMode}
          onValueChange={setWriteMode}
          options={WRITE_MODE_OPTIONS}
          name="fix-dates-write-mode"
          disabled={modeLocked}
          className={modeLocked ? 'pointer-events-none opacity-50' : undefined}
        />

        <Button
          type="button"
          className="w-fit gap-2"
          disabled={pixel.isRunning}
          onClick={runFixDates}
        >
          {isBusy ? (
            <IconLoader2 size={18} className="animate-spin" />
          ) : (
            <IconClock size={18} />
          )}
          {isBusy ? 'Fixing dates…' : 'Fix Dates'}
        </Button>

        {jobInFocus ? <FixDatesStatsPanel /> : null}
      </div>

      {!jobInFocus ? (
        <div className="flex min-h-0 flex-col gap-4">
          <FixDatesStatsPanel />
        </div>
      ) : null}
    </SplitColumn>
  );
}
