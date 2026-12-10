import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { IconPhoto } from '@tabler/icons-react';
import { open } from '@tauri-apps/plugin-dialog';
import { useCallback, useMemo } from 'react';
import ConversionStatsPanel from '@/components/activity-stats/conversion-panel';
import ConvertFiles, { type MediaJobMode } from '@/components/convert-files';
import SelectFiles from '@/components/select-files';
import SplitColumn from '@/components/ui/split-column';
import { useDragDrop } from '@/hooks/use-drag-drop';
import { usePixel } from '@/hooks/use-pixel';
import { ALL_EXTENSIONS } from '@/lib/constants';
import { useMediaStore } from '@/stores/media-store';
import { cn } from '@/lib/utils';

/**
 * Search params for `/convert`.
 * Default is `overwrite` (edit in place). `copy` writes a sibling folder; `convert` remuxes.
 */
export type ConvertSearch = {
  mode: MediaJobMode;
};

function parseMediaJobMode(raw: unknown): MediaJobMode {
  if (raw === 'convert' || raw === 'overwrite' || raw === 'copy') {
    return raw;
  }
  return 'overwrite';
}

export const Route = createFileRoute('/convert')({
  validateSearch: (raw: Record<string, unknown>): ConvertSearch => ({
    mode: parseMediaJobMode(raw.mode),
  }),
  staticData: { pageTitle: 'Convert Media' },
  component: ConvertPage,
});

function ConvertPage() {
  const { selectedPaths, setSelectedPaths } = useMediaStore();
  const { mode: mediaJob } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const setMediaJob = useCallback(
    (mode: MediaJobMode) => {
      void navigate({ search: { mode }, replace: true });
    },
    [navigate],
  );
  const pixel = usePixel();

  const hasSelection = selectedPaths.length > 0;

  /**
   * Option 3: once a convert/copy job is running or finished, stack progress
   * under the controls in one column so the action and outcome share focus.
   */
  const jobInFocus = useMemo(() => {
    if (pixel.isRunning) return true;
    return pixel.activityEvents.some(
      (event) =>
        event.kind === 'session' &&
        event.phase === 'end' &&
        (event.command === 'convert' || event.command === 'copy'),
    );
  }, [pixel.activityEvents, pixel.isRunning]);

  const { isDragging } = useDragDrop({
    extensions: ALL_EXTENSIONS,
    onDrop: (paths) => {
      setSelectedPaths(paths);
      pixel.clearLogs();
    },
  });

  const selectFolder = useCallback(async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Select Directory',
    });
    if (selected && typeof selected === 'string') {
      setSelectedPaths([selected]);
      pixel.clearLogs();
    }
  }, [pixel, setSelectedPaths]);

  if (!hasSelection) {
    return (
      <SelectFiles
        icon={<IconPhoto size={32} className="text-primary" />}
        title="No files selected"
        description="Drag and drop files here, or use the buttons below to select media for
        conversion."
        isDragging={isDragging}
        onClickFolder={() => void selectFolder()}
        // onClickFiles={() => void selectFiles()}
        disabled={pixel.isRunning}
      />
    );
  }

  return (
    <SplitColumn>
      <div
        className={cn(
          'flex flex-col gap-4',
          jobInFocus && '@min-[64rem]/split:col-span-2 @min-[64rem]/split:max-w-xl',
        )}
      >
        <ConvertFiles mediaJob={mediaJob} setMediaJob={setMediaJob} />
        {jobInFocus ? <ConversionStatsPanel /> : null}
      </div>

      {!jobInFocus ? (
        <div className="flex min-h-0 flex-col gap-4">
          <ConversionStatsPanel />
        </div>
      ) : null}
    </SplitColumn>
  );
}
