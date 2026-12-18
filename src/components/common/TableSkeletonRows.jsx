import { Box, Skeleton, TableCell, TableRow } from '@mui/material'

/**
 * Các dòng Skeleton mượt (wave) thay cho vòng xoay CircularProgress khi đang tải bảng.
 */
export default function TableSkeletonRows({ columns = 6, rows = 6, withIconColumn = 1 }) {
  return Array.from({ length: rows }).map((_, rowIdx) => (
    <TableRow key={`sk-row-${rowIdx}`}>
      {Array.from({ length: columns }).map((__, colIdx) => (
        <TableCell key={`sk-cell-${rowIdx}-${colIdx}`}>
          {colIdx === 0 && columns >= 5 ? (
            <Skeleton variant="text" width={20} animation="wave" />
          ) : colIdx === withIconColumn ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Skeleton variant="rounded" width={30} height={30} animation="wave" sx={{ flexShrink: 0 }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Skeleton variant="text" width="75%" animation="wave" />
              </Box>
            </Box>
          ) : (
            <Skeleton
              variant={colIdx === columns - 2 ? 'rounded' : 'text'}
              width={colIdx === columns - 1 ? 56 : colIdx === columns - 2 ? 84 : `${60 + ((rowIdx + colIdx) % 3) * 12}%`}
              height={colIdx === columns - 2 ? 22 : undefined}
              animation="wave"
            />
          )}
        </TableCell>
      ))}
    </TableRow>
  ))
}
