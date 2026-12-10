import {
  IconFile,
  IconLoader2,
  IconPlayerPlay,
  IconX,
} from '@tabler/icons-react';
import { useMemo } from 'react';
import { useMediaStore } from '@/stores/media-store';
import { usePixel } from '@/hooks/use-pixel';
import { Button } from '@/components/ui/button';
import { ChoiceCardRadioGroup } from '@/components/ui/choice-card';
import { cn } from '@/lib/utils';

/**
 * Convert-page pipeline: overwrite in place, sibling copy, or remux.
 */
export type MediaJobMode = 'overwrite' | 'copy' | 'convert';

const MEDIA_JOB_OPTIONS = [
  {
    value: 'overwrite' as const,
    title: 'Overwrite converted files',
    description: 'Overwrite files such as .MOV files to .MP4.',
  },
  {
    value: 'copy' as const,
    title: 'Copy Bit-for-Bit',
    description:
      "Faster and preserves original quality, but won't always upload to Pixel. Writes to a _Copied folder.",
  },
  {
    value: 'convert' as const,
    title: 'Remux to MP4',
    description:
      "Transcode files so they are compatible with the Pixel. Use this when videos don't upload using the mode above.",
  },
];

interface ConvertFilesProps {
  mediaJob: MediaJobMode;
  setMediaJob: (mode: MediaJobMode) => void;
}

const ConvertFiles: React.FC<ConvertFilesProps> = ({
  mediaJob,
  setMediaJob,
}) => {
  const { selectedPaths, clearSelection } = useMediaStore();
  const pixel = usePixel();

  const hasCompletedJob = useMemo(() => {
    if (pixel.isRunning) return false;
    for (let i = pixel.activityEvents.length - 1; i >= 0; i -= 1) {
      const event = pixel.activityEvents[i];
      if (
        event.kind === 'session' &&
        event.phase === 'end' &&
        (event.command === 'convert' || event.command === 'copy')
      ) {
        return true;
      }
    }
    return false;
  }, [pixel.activityEvents, pixel.isRunning]);

  /** Mode is chosen before start; lock it for the run and until X clears the session. */
  const modeLocked = pixel.isRunning || hasCompletedJob;

  return (
    <>
      {/* Selected files bar */}
      <div className="flex items-center justify-between rounded-lg border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <IconFile size={16} className="text-primary" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {selectedPaths.length} item
              {selectedPaths.length !== 1 ? 's' : ''} selected
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {selectedPaths[0]?.split('/').pop()}
              {selectedPaths.length > 1
                ? ` and ${selectedPaths.length - 1} more`
                : ''}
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
        legend="Processing mode"
        value={mediaJob}
        onValueChange={setMediaJob}
        options={MEDIA_JOB_OPTIONS}
        name="media-job"
        disabled={modeLocked}
        className={cn(modeLocked && 'pointer-events-none opacity-50')}
      />

      <Button
        type="button"
        title={
          mediaJob === 'convert'
            ? 'Make compatible with Pixel'
            : mediaJob === 'overwrite'
              ? 'Overwrite in place for Pixel upload'
              : 'Copy/rename for Pixel upload'
        }
        onClick={() => {
          if (mediaJob === 'convert') {
            return pixel.convert(selectedPaths);
          }
          return pixel.copy(selectedPaths, {
            writeMode:
              mediaJob === 'overwrite' ? 'overwrite' : 'copy-directory',
          });
        }}
        disabled={modeLocked}
        className={cn('w-fit gap-2', modeLocked && 'opacity-70')}
      >
        {pixel.isRunning ? (
          <IconLoader2 size={18} className="animate-spin" />
        ) : (
          <IconPlayerPlay size={18} />
        )}
        {pixel.isRunning
          ? mediaJob === 'convert'
            ? 'Converting…'
            : 'Copying…'
          : mediaJob === 'convert'
            ? 'Convert Media'
            : 'Copy Media'}
      </Button>
    </>
  );
};

export default ConvertFiles;
