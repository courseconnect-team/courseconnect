'use client';

import * as React from 'react';
import { TextField } from '@mui/material';

/**
 * Borderless inline number input for a table cell. Like EditableTextField it
 * keeps a draft while typing and commits on blur (or Enter). It commits only a
 * non-negative number that differs from the current value; anything else
 * reverts the draft, so a stray blur or a cleared box doesn't write.
 */
export default function EditableNumberField({
  value: initialValue,
  onCommit,
  min = 0,
  step = 1,
  ariaLabel,
}: {
  value: number | '';
  onCommit: (v: number) => void;
  min?: number;
  step?: number;
  ariaLabel?: string;
}) {
  const [val, setVal] = React.useState(String(initialValue));
  React.useEffect(() => {
    setVal(String(initialValue));
  }, [initialValue]);

  // Escape reverts; the blur that follows must not commit the stale draft.
  const cancelled = React.useRef(false);

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const trimmed = val.trim();
    const n = Number(trimmed);
    if (trimmed === '' || !Number.isFinite(n) || n < min) {
      setVal(String(initialValue));
      return;
    }
    if (n !== initialValue) onCommit(n);
  };

  return (
    <TextField
      value={val}
      type="number"
      size="small"
      variant="standard"
      inputProps={{ min, step, 'aria-label': ariaLabel }}
      InputProps={{ disableUnderline: true, sx: { fontSize: 13 } }}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setVal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          cancelled.current = true;
          setVal(String(initialValue));
          (e.target as HTMLInputElement).blur();
        }
      }}
      sx={{ minWidth: 50, width: '100%' }}
    />
  );
}
