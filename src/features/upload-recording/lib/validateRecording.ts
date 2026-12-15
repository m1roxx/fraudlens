/** The same limits as the server (`backend/`), checked early to save an upload. The server has the last word. */
export const AUDIO_EXTENSIONS = ['wav', 'mp3', 'ogg', 'opus', 'flac', 'm4a', 'webm'] as const;
export const MAX_RECORDING_MB = 50;

export type RecordingProblem = 'format' | 'size' | 'empty';

export function validateRecording(file: Pick<File, 'name' | 'size'>): RecordingProblem | null {
  const extension = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() : undefined;
  if (!extension || !(AUDIO_EXTENSIONS as readonly string[]).includes(extension)) return 'format';
  if (file.size === 0) return 'empty';
  if (file.size > MAX_RECORDING_MB * 1024 * 1024) return 'size';
  return null;
}
