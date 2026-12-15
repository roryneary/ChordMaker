import { useCallback, useState } from 'react';
import { blankLineCount, removeBlankLines } from '../lib/lyric';

/**
 * Pasting the words in, and tidying them: shared by the words editor and the
 * words step of creating a song, so the two cannot drift apart.
 *
 * Setting a textarea's value from code empties the browser's own undo, so the
 * tidy keeps the one step back itself. Any edit after it lets go of it: putting
 * the old text back then would throw that edit away.
 */
export function useLyricPaste(lyric: string, onChange: (lyric: string) => void) {
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [beforeTidy, setBeforeTidy] = useState<string | null>(null);

  const blanks = blankLineCount(lyric);

  const tidy = () => {
    // A second press takes the verse breaks too; one step back undoes both.
    setBeforeTidy((kept) => kept ?? lyric);
    onChange(removeBlankLines(lyric));
  };
  const untidy = () => {
    if (beforeTidy !== null) onChange(beforeTidy);
    setBeforeTidy(null);
  };
  const edit = (next: string) => {
    setBeforeTidy(null);
    onChange(next);
  };

  const pasteFromClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setBeforeTidy(null);
        onChange(text);
      }
      setPasteError(null);
    } catch {
      // Permission denied, or a browser with no clipboard read at all.
      setPasteError('Your browser did not allow that — paste into the box instead.');
    }
  }, [onChange]);

  return { blanks, beforeTidy, pasteError, tidy, untidy, edit, pasteFromClipboard };
}
