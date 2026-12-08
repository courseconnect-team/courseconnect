'use client';

import * as React from 'react';
import { TextField } from '@mui/material';

/**
 * Borderless inline text input for a table cell. Keeps its own draft while
 * typing and commits on blur, so each keystroke isn't a Firestore write.
 * Clicks don't bubble, so typing doesn't trigger the row's click handler.
 */
export default function EditableTextField({
  value: initialValue,
  onCommit,
}: {
  value: string;
  onCommit: (v: string) => void;
}) {
  const [val, setVal] = React.useState(initialValue);
  React.useEffect(() => {
    setVal(initialValue);
  }, [initialValue]);
  return (
    <TextField
      value={val}
      size="small"
      variant="standard"
      InputProps={{ disableUnderline: true, sx: { fontSize: 13 } }}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => onCommit(val)}
      sx={{ minWidth: 100, width: '100%' }}
    />
  );
}
