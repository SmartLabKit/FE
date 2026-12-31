import { Table } from '@mui/material'

export default function StableColumnTable({ layout, children, sx, ...props }) {
  return (
    <Table {...props} sx={[...(Array.isArray(sx) ? sx : [sx]), layout && { tableLayout: 'fixed', width: layout.tableWidth }]}>
      {layout && (
        <colgroup>
          {layout.columns.map((width, index) => <col key={index} style={{ width }} />)}
        </colgroup>
      )}
      {children}
    </Table>
  )
}
