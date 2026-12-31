import { exportElementToPdf } from './exportPdf'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDateLine(dateInput) {
  const date = dateInput ? new Date(dateInput) : new Date()
  if (Number.isNaN(date.getTime())) return 'Ngày ...... tháng ...... năm ......'
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `Ngày ${day} tháng ${month} năm ${year}`
}

function formatDateTimeText(dateInput) {
  if (!dateInput) return '—'
  const date = new Date(dateInput)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('vi-VN', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatMoney(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  return `${num.toLocaleString('vi-VN')} ₫`
}

function buildSignatureBlock(signatures = []) {
  const cols = signatures
    .map(
      (sig) => `
      <div style="flex:1;min-width:130px;text-align:center;padding:0 6px;">
        <div style="font-weight:700;font-size:11.5px;text-transform:uppercase;color:#0f172a;">
          ${escapeHtml(sig.role)}
        </div>
        <div style="font-size:10.5px;font-style:italic;color:#475569;margin-top:2px;">
          ${escapeHtml(sig.hint || '(Ký, ghi rõ họ tên)')}
        </div>
        <div style="height:68px;"></div>
        <div style="font-weight:700;font-size:11.5px;color:#0f172a;">
          ${sig.name ? escapeHtml(sig.name) : ''}
        </div>
      </div>`
    )
    .join('')

  return `
    <div style="margin-top:28px;display:flex;justify-content:space-between;gap:16px;page-break-inside:avoid;">
      ${cols}
    </div>
  `
}

function buildOfficialHeader({ unitSubtitle, docNumber, dateInput }) {
  return `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:14px;">
      <div style="width:45%;text-align:center;">
        <div style="font-weight:700;font-size:12px;text-transform:uppercase;color:#0f172a;">
          HỆ THỐNG QUẢN LÝ PHÒNG LAB - SMARTLAB
        </div>
        <div style="font-size:12px;font-weight:600;color:#334155;margin-top:2px;">
          ${escapeHtml(unitSubtitle || 'Bộ phận Quản lý Kho & Thiết bị')}
        </div>
        <div style="width:90px;border-top:1px solid #334155;margin:5px auto 0;"></div>
        <div style="font-size:12px;color:#0f172a;margin-top:6px;">
          Số: <strong>${escapeHtml(docNumber || '—')}</strong>
        </div>
      </div>
      <div style="width:52%;text-align:center;">
        <div style="font-weight:700;font-size:12px;text-transform:uppercase;color:#0f172a;">
          CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
        </div>
        <div style="font-weight:700;font-size:12px;color:#0f172a;margin-top:2px;">
          Độc lập - Tự do - Hạnh phúc
        </div>
        <div style="width:120px;border-top:1px solid #0f172a;margin:5px auto 0;"></div>
        <div style="font-size:12px;font-style:italic;color:#334155;margin-top:6px;">
          ${escapeHtml(formatDateLine(dateInput))}
        </div>
      </div>
    </div>
  `
}

async function renderOfficialDocumentPdf(htmlContent, fileName) {
  const wrapper = document.createElement('div')
  wrapper.style.position = 'fixed'
  wrapper.style.left = '-99999px'
  wrapper.style.top = '0'
  wrapper.style.width = '794px'
  wrapper.style.background = '#ffffff'
  wrapper.style.color = '#0f172a'
  wrapper.style.padding = '28px 34px'
  wrapper.style.boxSizing = 'border-box'
  wrapper.style.fontFamily = '"Times New Roman", Times, Arial, sans-serif'
  wrapper.style.lineHeight = '1.45'
  wrapper.innerHTML = htmlContent

  document.body.appendChild(wrapper)
  try {
    await exportElementToPdf(wrapper, fileName, { orientation: 'portrait' })
  } finally {
    wrapper.remove()
  }
}

const DISPOSAL_STATUS_LABELS = {
  Pending: 'Chờ duyệt',
  Completed: 'Đã hoàn tất',
  Rejected: 'Đã từ chối',
  Cancelled: 'Đã hủy phiếu',
}

const TRACKING_TYPE_LABELS = {
  Quantity: 'Tiêu hao',
  CodeOnly: 'Tái sử dụng',
  Serial: 'Giá trị cao',
}

/**
 * Xuất Biên bản xuất hủy / thanh lý chuẩn hành chính có đầy đủ khung chữ ký.
 */
export async function exportDisposalDocumentPdf(detail) {
  const items = Array.isArray(detail?.items) ? detail.items : []
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  const hasAnyPrice = items.some((item) => item.unitPrice != null)
  const totalValue = items.reduce((sum, item) => sum + Number(item.lineTotal ?? (item.unitPrice != null ? item.unitPrice * item.quantity : 0)), 0)
  const statusText = DISPOSAL_STATUS_LABELS[detail?.status] || detail?.status || '—'
  const roomLabel = [detail?.roomCode, detail?.roomName].filter(Boolean).join(' - ') || '—'

  const rowsHtml = items
    .map(
      (item, index) => {
        const unitPriceText = item.unitPrice != null ? formatMoney(item.unitPrice) : '—'
        const lineVal = item.lineTotal ?? (item.unitPrice != null ? item.unitPrice * item.quantity : null)
        const lineTotalText = lineVal != null ? formatMoney(lineVal) : '—'
        return `
      <tr>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${index + 1}</td>
        <td style="border:1px solid #334155;padding:6px 8px;">
          <div style="font-weight:700;">${escapeHtml(item.componentName || '—')}</div>
          <div style="font-size:11px;color:#334155;">Mã: ${escapeHtml(item.componentCode || '—')}</div>
        </td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">
          ${escapeHtml(TRACKING_TYPE_LABELS[item.trackingType] || item.trackingType || '—')}
        </td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${escapeHtml(item.cabinetCode || '—')}</td>
        <td style="border:1px solid #334155;padding:6px 8px;">
          ${escapeHtml(item.itemCode ? `${item.itemCode}${item.serialNumber ? ` (${item.serialNumber})` : ''}` : '—')}
        </td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;font-weight:700;">
          ${escapeHtml(item.quantity ?? 0)}
        </td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;white-space:nowrap;">
          ${escapeHtml(unitPriceText)}
        </td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;font-weight:700;white-space:nowrap;">
          ${escapeHtml(lineTotalText)}
        </td>
      </tr>`
      }
    )
    .join('')

  const reasonLower = String(detail?.reason || '').toLowerCase()
  const isLossOrAudit = reasonLower.includes('mất mát') || reasonLower.includes('thiếu hụt')
  const docTitle = isLossOrAudit
    ? 'BIÊN BẢN XUẤT GIẢM KHO (MẤT MÁT / THIẾU HỤT KIỂM KÊ)'
    : 'BIÊN BẢN XUẤT HỦY / THANH LÝ THIẾT BỊ - LINH KIỆN'
  const docSummaryNote = isLossOrAudit
    ? 'Biên bản này được lập làm chứng từ xuất giảm tồn kho đối với thiết bị/linh kiện thất lạc hoặc thiếu hụt khi kiểm kê theo ghi nhận có chữ ký xác nhận.'
    : 'Biên bản này được lập thành văn bản xác nhận danh sách linh kiện/thiết bị hư hỏng không còn khả năng sử dụng để tiến hành xuất hủy và điều chỉnh giảm tồn kho theo quy định.'

  const html = `
    ${buildOfficialHeader({
      unitSubtitle: `Phòng Lab: ${roomLabel}`,
      docNumber: detail?.disposalCode,
      dateInput: detail?.createdAt,
    })}
    <div style="text-align:center;margin:16px 0 14px;">
      <div style="font-weight:800;font-size:18px;text-transform:uppercase;color:#0f172a;">
        ${escapeHtml(docTitle)}
      </div>
      <div style="font-size:12px;color:#334155;margin-top:3px;">
        Trạng thái chứng từ: <strong>${escapeHtml(statusText)}</strong>
      </div>
    </div>

    <div style="font-size:13px;margin-bottom:12px;">
      <div><strong>Phòng lab quản lý:</strong> ${escapeHtml(roomLabel)}</div>
      <div><strong>Người lập phiếu:</strong> ${escapeHtml(detail?.createdByName || '—')} &nbsp;·&nbsp; <strong>Thời gian lập:</strong> ${escapeHtml(formatDateTimeText(detail?.createdAt))}</div>
      <div><strong>Lý do xuất hủy:</strong> ${escapeHtml(detail?.reason || '—')}</div>
      ${
        detail?.reviewedByName
          ? `<div><strong>Người duyệt:</strong> ${escapeHtml(detail.reviewedByName)} (${escapeHtml(formatDateTimeText(detail.reviewedAt))}) &nbsp;·&nbsp; <strong>Ghi chú duyệt:</strong> ${escapeHtml(detail.reviewNote || 'Không có')}</div>`
          : ''
      }
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:12px;color:#0f172a;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #334155;padding:7px 8px;width:42px;text-align:center;">STT</th>
          <th style="border:1px solid #334155;padding:7px 8px;text-align:left;">Tên &amp; mã linh kiện</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:96px;text-align:center;">Loại quản lý</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:72px;text-align:center;">Tủ</th>
          <th style="border:1px solid #334155;padding:7px 8px;text-align:left;">Mã cá thể / Serial</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:54px;text-align:right;">SL</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:90px;text-align:right;">Đơn giá</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:96px;text-align:right;">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr>
          <td colspan="5" style="border:1px solid #334155;padding:7px 8px;text-align:right;font-weight:700;">
            Tổng cộng xuất hủy:
          </td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:right;font-weight:800;">
            ${escapeHtml(totalQty)}
          </td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:right;">—</td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:right;font-weight:800;white-space:nowrap;">
            ${escapeHtml(hasAnyPrice ? formatMoney(totalValue) : '—')}
          </td>
        </tr>
      </tbody>
    </table>

    <div style="font-size:12px;color:#334155;margin-top:12px;">
      ${escapeHtml(docSummaryNote)}
    </div>

    ${buildSignatureBlock([
      { role: 'Người lập phiếu', hint: '(Ký, ghi rõ họ tên)', name: detail?.createdByName },
      { role: 'Đại diện phòng Lab', hint: '(Ký, ghi rõ họ tên)', name: '' },
      { role: 'Thủ kho / Người duyệt', hint: '(Ký, ghi rõ họ tên)', name: detail?.reviewedByName || '' },
    ])}
  `

  await renderOfficialDocumentPdf(html, `BienBan_XuatHuy_${detail?.disposalCode || 'phieu'}.pdf`)
}

/**
 * Xuất Biên bản ghi nhận mất tài sản / linh kiện chuẩn hành chính có đầy đủ khung chữ ký.
 */
export async function exportLostIncidentDocumentPdf(detail) {
  const item = detail?.item
  const borrow = detail?.borrowContext
  const shortId = String(detail?.issueReportId || '').slice(0, 8).toUpperCase()
  const docCode = `BBM-${detail?.itemCode || shortId || 'SUCO'}`
  const roomLabel = detail?.roomCode || detail?.roomName
    ? [detail?.roomCode, detail?.roomName].filter(Boolean).join(' - ')
    : 'Bộ phận Quản lý Phòng Lab'

  const borrowerDisplay = borrow
    ? [borrow.requesterFullName, borrow.requesterStudentCode].filter(Boolean).join(' - ')
    : ''
  const estimatedValueText =
    item?.estimatedValue != null && Number(item.estimatedValue) > 0
      ? `${Number(item.estimatedValue).toLocaleString('vi-VN')} ₫`
      : 'Chưa có đơn giá nhập'

  const borrowSection = borrow
    ? `
      <div style="margin-top:12px;border:1px solid #334155;padding:10px 12px;font-size:12.5px;">
        <div style="font-weight:700;text-transform:uppercase;margin-bottom:6px;font-size:12px;">
          Thông tin đơn mượn &amp; người chịu trách nhiệm
        </div>
        <div><strong>Mã đơn mượn:</strong> ${escapeHtml(borrow.borrowRequestCode || '—')}</div>
        <div><strong>Sinh viên / Người mượn:</strong> ${escapeHtml(borrowerDisplay || '—')} &nbsp;·&nbsp; <strong>Lớp:</strong> ${escapeHtml(borrow.classCode || '—')}</div>
        <div><strong>Mượn / Giao thiết bị lúc:</strong> ${escapeHtml(formatDateTimeText(borrow.issuedAt))}</div>
        ${
          borrow.instructorName
            ? `<div><strong>Giảng viên phụ trách (người làm chứng):</strong> ${escapeHtml(borrow.instructorName)}</div>`
            : ''
        }
      </div>
    `
    : `
      <div style="margin-top:12px;border:1px solid #334155;padding:10px 12px;font-size:12.5px;">
        <div style="font-weight:700;text-transform:uppercase;margin-bottom:4px;font-size:12px;">
          Nguồn gốc phát hiện mất mát
        </div>
        <div>Thiết bị/linh kiện được ghi nhận mất trực tiếp trong tủ / khu vực lưu trữ phòng Lab (không gắn đơn mượn sinh viên).</div>
      </div>
    `

  const approverName =
    detail?.resolvedBy?.userId && detail?.resolvedBy?.userId !== detail?.reportedBy?.userId
      ? detail?.resolvedBy?.fullName
      : ''

  const html = `
    ${buildOfficialHeader({
      unitSubtitle: roomLabel,
      docNumber: docCode,
      dateInput: detail?.createdAt,
    })}
    <div style="text-align:center;margin:16px 0 14px;">
      <div style="font-weight:800;font-size:18px;text-transform:uppercase;color:#0f172a;">
        BIÊN BẢN GHI NHẬN MẤT TÀI SẢN / LINH KIỆN
      </div>
      <div style="font-size:12px;color:#334155;margin-top:3px;">
        Lập trong ngày phát hiện sự việc — căn cứ xử lý thất lạc &amp; điều chỉnh tồn kho phòng Lab
      </div>
    </div>

    <div style="font-size:13px;margin-bottom:12px;">
      <div><strong>Người lập biên bản (Nhân viên Lab):</strong> ${escapeHtml(detail?.reportedBy?.fullName || '—')} &nbsp;·&nbsp; <strong>Phát hiện mất lúc:</strong> ${escapeHtml(formatDateTimeText(detail?.createdAt))}</div>
      ${
        approverName
          ? `<div><strong>Người xác nhận:</strong> ${escapeHtml(approverName)} (${escapeHtml(formatDateTimeText(detail?.resolvedAt))})</div>`
          : ''
      }
      <div><strong>Hoàn cảnh / Nguyên nhân mất:</strong> ${escapeHtml(detail?.description || '—')}</div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:12px;color:#0f172a;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #334155;padding:7px 8px;width:36px;text-align:center;">STT</th>
          <th style="border:1px solid #334155;padding:7px 8px;text-align:left;">Tên linh kiện / thiết bị</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:115px;text-align:left;">Mã số / Serial</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:44px;text-align:center;">SL</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:115px;text-align:right;">Giá trị ước tính</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:95px;text-align:center;">Tình trạng</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:center;">1</td>
          <td style="border:1px solid #334155;padding:7px 8px;font-weight:700;">${escapeHtml(detail?.componentName || '—')}</td>
          <td style="border:1px solid #334155;padding:7px 8px;">
            <div>${escapeHtml(detail?.itemCode || item?.itemCode || '—')}</div>
            ${item?.serialNumber ? `<div style="font-size:11px;color:#334155;">SN: ${escapeHtml(item.serialNumber)}</div>` : ''}
          </td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:center;font-weight:700;">1</td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:right;font-weight:700;">${escapeHtml(estimatedValueText)}</td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:center;font-weight:700;">Thất lạc / Mất</td>
        </tr>
      </tbody>
    </table>

    ${borrowSection}

    <div style="font-size:12px;color:#334155;margin-top:12px;">
      Các bên cùng xác nhận thiết bị/linh kiện nêu trên bị thất lạc theo hoàn cảnh đã ghi nhận và hiện không còn trong kho phòng Lab. Biên bản này là chứng từ hợp lệ để điều chỉnh giảm tổng tồn kho và giải quyết trách nhiệm / đền bù theo quy định.
    </div>

    ${buildSignatureBlock([
      { role: 'Nhân viên Lab', hint: '(Ký, ghi rõ họ tên)', name: detail?.reportedBy?.fullName || '' },
      {
        role: borrow ? 'Sinh viên mượn' : 'Đại diện kiểm tra tủ',
        hint: '(Ký, ghi rõ họ tên)',
        name: borrow?.requesterFullName || '',
      },
      {
        role: 'Người làm chứng (Giảng viên)',
        hint: '(Ký, ghi rõ họ tên)',
        name: borrow?.instructorName || '',
      },
      { role: 'Quản lý kho / Xác nhận', hint: '(Ký, ghi rõ họ tên)', name: approverName },
    ])}
  `

  const safeCode = (detail?.itemCode || detail?.issueReportId || 'su-co').replace(/[^a-zA-Z0-9_-]/g, '_')
  await renderOfficialDocumentPdf(html, `BienBan_MatThietBi_${safeCode}.pdf`)
}

const AUDIT_STATUS_LABELS = {
  InProgress: 'Đang kiểm kê',
  Submitted: 'Chờ duyệt kiểm kê',
  Completed: 'Đã duyệt hoàn tất',
}

/**
 * Xuất Biên bản kiểm kê & xử lý thiếu hụt / chênh lệch chuẩn hành chính có khung chữ ký.
 */
export async function exportAuditDiscrepancyDocumentPdf(audit) {
  const shortId = String(audit?.auditId || '').slice(0, 8).toUpperCase()
  const docCode = `BBKK-${audit?.roomCode || 'LAB'}-${shortId || '01'}`
  const statusText = AUDIT_STATUS_LABELS[audit?.status] || audit?.status || '—'
  const diffs = Array.isArray(audit?.differences) ? audit.differences : []
  const missing = Array.isArray(audit?.missingItems) ? audit.missingItems : []
  const countedOf = (c) => c.countedQuantity ?? c.actualQuantity
  const allSubmittedCounts = Array.isArray(audit?.submittedCounts)
    ? audit.submittedCounts.filter((c) => countedOf(c) !== null && countedOf(c) !== undefined)
    : []

  const rows = []
  const isSubmitted = audit?.status === 'Submitted'

  if (diffs.length > 0) {
    diffs
      .filter((line) => line.type === 'Retire' || allSubmittedCounts.length === 0)
      .forEach((line) => {
        const qty = Number(line.quantityChange || 0)
        const typeLabel = line.type === 'Retire'
          ? 'Thiếu / Thất lạc'
          : qty < 0
            ? 'Thiếu (Điều chỉnh giảm)'
            : 'Thừa (Điều chỉnh tăng)'
        rows.push({
          name: line.componentName || '—',
          code: `${line.itemCode || '—'}${line.serialNumber ? ` (SN: ${line.serialNumber})` : ''}`,
          unit: line.unit || '—',
          system: line.type === 'Retire' ? 1 : '—',
          actual: line.type === 'Retire' ? 0 : '—',
          change: qty > 0 ? `+${qty}` : `${qty}`,
          unitPrice: '—',
          reason: '',
        })
      })
  } else if (isSubmitted) {
    missing.forEach((item) => {
      rows.push({
        name: item.componentName || '—',
        code: `${item.itemCode || '—'}${item.serialNumber ? ` (SN: ${item.serialNumber})` : ''}`,
        unit: item.unit || 'Cái',
        system: 1,
        actual: 0,
        change: '-1',
        unitPrice: item.unitPrice != null ? formatMoney(item.unitPrice) : '—',
        reason: '',
      })
    })
  }

  allSubmittedCounts.forEach((c) => {
    const actual = Number(countedOf(c))
    const sys = Number(c.systemQuantity ?? 0)
    const delta = actual - sys
    rows.push({
      name: c.componentName || '—',
      code: c.componentCode || '—',
      unit: c.unit || '—',
      system: sys,
      actual,
      change: delta > 0 ? `+${delta}` : `${delta}`,
      unitPrice: c.unitPrice != null ? formatMoney(c.unitPrice) : '—',
      reason: '',
    })
  })

  const tableBodyHtml = rows.length > 0
    ? rows.map((row, idx) => `
      <tr>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #334155;padding:6px 8px;">${escapeHtml(row.name)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;">${escapeHtml(row.code)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${escapeHtml(row.unit)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;">${escapeHtml(row.system)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;font-weight:700;">${escapeHtml(row.actual)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;font-weight:700;">${escapeHtml(row.change)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;text-align:right;white-space:nowrap;">${escapeHtml(row.unitPrice)}</td>
        <td style="border:1px solid #334155;padding:6px 8px;">${escapeHtml(row.reason)}</td>
      </tr>`).join('')
    : `
      <tr>
        <td colspan="9" style="border:1px solid #334155;padding:10px 8px;text-align:center;color:#475569;">
          Chưa có dữ liệu kiểm đếm.
        </td>
      </tr>`

  const extrasCount = Array.isArray(audit?.extras) ? audit.extras.length : 0

  const html = `
    ${buildOfficialHeader({
      unitSubtitle: `Phòng Lab: ${audit?.roomCode || '—'}${audit?.cabinetCode ? ` · Tủ ${audit.cabinetCode}` : ''}`,
      docNumber: docCode,
      dateInput: audit?.auditDate || audit?.submittedAt,
    })}
    <div style="text-align:center;margin:16px 0 14px;">
      <div style="font-weight:800;font-size:18px;text-transform:uppercase;color:#0f172a;">
        BIÊN BẢN KIỂM KÊ &amp; XỬ LÝ THIẾU HỤT KHO
      </div>
      <div style="font-size:12px;color:#334155;margin-top:3px;">
        Trạng thái phiên kiểm kê: <strong>${escapeHtml(statusText)}</strong>
      </div>
    </div>

    <div style="font-size:13px;margin-bottom:12px;">
      <div><strong>Phòng Lab:</strong> ${escapeHtml(audit?.roomCode || '—')} &nbsp;·&nbsp; <strong>Phạm vi:</strong> ${escapeHtml(audit?.cabinetCode ? `Tủ ${audit.cabinetCode}` : 'Toàn phòng')}</div>
      <div><strong>Người kiểm kê:</strong> ${escapeHtml(audit?.auditorName || '—')} &nbsp;·&nbsp; <strong>Ngày kiểm kê:</strong> ${escapeHtml(formatDateTimeText(audit?.auditDate))}</div>
      ${
        audit?.reviewedByName
          ? `<div><strong>Quản lý kho duyệt:</strong> ${escapeHtml(audit.reviewedByName)} (${escapeHtml(formatDateTimeText(audit.reviewedAt))})</div>`
          : ''
      }
      ${audit?.note ? `<div><strong>Ghi chú kiểm kê:</strong> ${escapeHtml(audit.note)}</div>` : ''}
      ${audit?.reviewNote ? `<div><strong>Ghi chú duyệt:</strong> ${escapeHtml(audit.reviewNote)}</div>` : ''}
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:12px;color:#0f172a;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #334155;padding:7px 8px;width:36px;text-align:center;">STT</th>
          <th style="border:1px solid #334155;padding:7px 8px;text-align:left;">Tên linh kiện</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:115px;text-align:left;">Mã / Serial</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:62px;text-align:center;">Đơn vị</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:68px;text-align:right;">Trong kho</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:64px;text-align:right;">Thực tế</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:54px;text-align:right;">Lệch</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:86px;text-align:right;">Đơn giá</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:100px;text-align:left;">Ghi chú</th>
        </tr>
      </thead>
      <tbody>
        ${tableBodyHtml}
      </tbody>
    </table>

    ${
      extrasCount > 0
        ? `<div style="font-size:12px;color:#334155;margin-top:8px;"><strong>Ghi nhận thừa ngoài danh sách:</strong> Phát hiện ${extrasCount} thiết bị thừa trong lúc kiểm kê.</div>`
        : ''
    }

    <div style="font-size:12px;color:#334155;margin-top:12px;">
      Biên bản xác nhận kết quả kiểm kê thực tế tại phòng Lab. Các thiết bị báo thiếu khi được duyệt sẽ chuyển sang trạng thái Thất lạc và cập nhật điều chỉnh sổ kho theo quy định.
    </div>

    ${buildSignatureBlock([
      { role: 'Người kiểm kê (Lab Staff)', hint: '(Ký, ghi rõ họ tên)', name: audit?.auditorName || '' },
      { role: 'Đại diện chứng kiến', hint: '(Ký, ghi rõ họ tên)', name: '' },
      { role: 'Quản lý kho / Người duyệt', hint: '(Ký, ghi rõ họ tên)', name: audit?.reviewedByName || '' },
    ])}
  `

  await renderOfficialDocumentPdf(html, `BienBan_ThieuHutKiemKe_${audit?.roomCode || 'LAB'}_${shortId || 'phieu'}.pdf`)
}

/**
 * Xuất Phiếu nhập kho chuẩn mẫu 01-VT (có bảng kẻ khung A-B-C-D-E-1-2-3-4 và khung chữ ký).
 */
export async function exportStockReceiptDocumentPdf(receipt, lines = []) {
  const code = receipt?.receiptCode || receipt?.receiptId || 'phieu-nhap'
  const labsSummary =
    [...new Set(lines.map((l) => l.roomCode || (l.cabinetCode ? l.cabinetCode.replace(/-T\d+$/i, '') : '')).filter(Boolean))].join(', ') || '—'
  const moneyText = (v) => Number(v || 0).toLocaleString('vi-VN')
  const rowsHtml = lines.length > 0
    ? lines.map((line, idx) => {
        const docQty = Number(line.documentQuantity ?? line.quantity ?? 0)
        const actualQty = Number(line.quantity || 0)
        const unitPrice = Number(line.unitPrice || 0)
        const lineTotal = actualQty * unitPrice
        return `
          <tr>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${line.lineNo || idx + 1}</td>
            <td style="border:1px solid #334155;padding:6px 8px;font-weight:600;">${escapeHtml(line.componentName || '—')}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${escapeHtml(line.componentCode || '—')}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${escapeHtml(line.unit || 'Cái')}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:center;">${escapeHtml(line.cabinetName || line.cabinetCode || '—')}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:right;">${escapeHtml(docQty.toLocaleString('vi-VN'))}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:right;font-weight:700;">${escapeHtml(actualQty.toLocaleString('vi-VN'))}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:right;white-space:nowrap;">${unitPrice === 0 ? '0 ₫ (Tặng)' : `${moneyText(unitPrice)} ₫`}</td>
            <td style="border:1px solid #334155;padding:6px 8px;text-align:right;font-weight:700;white-space:nowrap;">${moneyText(lineTotal)} ₫</td>
          </tr>`
      }).join('')
    : `
      <tr>
        <td colspan="9" style="border:1px solid #334155;padding:10px 8px;text-align:center;color:#475569;">Không có dòng hàng nào.</td>
      </tr>`

  const html = `
    ${buildOfficialHeader({
      unitSubtitle: `Phòng Lab: ${labsSummary}`,
      docNumber: code,
      dateInput: receipt?.receivedAt || receipt?.createdAt,
    })}
    <div style="text-align:center;margin:16px 0 14px;">
      <div style="font-weight:800;font-size:20px;text-transform:uppercase;color:#0f172a;">PHIẾU NHẬP KHO</div>
      <div style="font-size:12px;color:#334155;margin-top:3px;">Số: <strong>${escapeHtml(code)}</strong></div>
    </div>

    <div style="font-size:13px;margin-bottom:12px;line-height:1.6;">
      <div><strong>Nhà cung cấp / Người giao:</strong> ${escapeHtml(receipt?.supplierName || '—')}</div>
      <div><strong>Số hóa đơn:</strong> ${escapeHtml(receipt?.invoiceNumber || '—')} &nbsp;·&nbsp; <strong>Ngày hóa đơn:</strong> ${escapeHtml(receipt?.invoiceDate ? formatDateTimeText(receipt.invoiceDate).slice(-10) : '—')}</div>
      <div><strong>Nhập tại lab:</strong> ${escapeHtml(labsSummary)} &nbsp;·&nbsp; <strong>Ngày nhập kho:</strong> ${escapeHtml(formatDateTimeText(receipt?.receivedAt))}</div>
      ${receipt?.note ? `<div><strong>Ghi chú:</strong> ${escapeHtml(receipt.note)}</div>` : ''}
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:11.5px;color:#0f172a;">
      <thead>
        <tr>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:center;width:34px;">STT</th>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:left;">Tên, nhãn hiệu, quy cách linh kiện</th>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:center;width:85px;">Mã số</th>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:center;width:54px;">ĐVT</th>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:center;width:86px;">Tủ lưu trữ</th>
          <th colspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:center;">Số lượng</th>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:right;width:90px;">Đơn giá</th>
          <th rowspan="2" style="background:#f1f5f9;border:1px solid #334155;padding:6px;text-align:right;width:98px;">Thành tiền</th>
        </tr>
        <tr>
          <th style="background:#f1f5f9;border:1px solid #334155;padding:5px;text-align:center;width:62px;">Chứng từ</th>
          <th style="background:#f1f5f9;border:1px solid #334155;padding:5px;text-align:center;width:62px;">Thực nhập</th>
        </tr>
        <tr>
          ${['A', 'B', 'C', 'D', 'E', '1', '2', '3', '4'].map((c) => `<th style="background:#f8fafc;border:1px solid #334155;padding:4px;text-align:center;font-size:11px;">${c}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr style="background:#f8fafc;">
          <td style="border:1px solid #334155;padding:6px;"></td>
          <td colspan="7" style="border:1px solid #334155;padding:6px;text-align:center;font-weight:700;">Cộng</td>
          <td style="border:1px solid #334155;padding:6px;text-align:right;font-weight:800;white-space:nowrap;">${moneyText(receipt?.totalAmount)} ₫</td>
        </tr>
      </tbody>
    </table>

    <div style="font-size:12.5px;margin-top:10px;">
      <strong>Tổng số tiền (viết bằng chữ):</strong> ${escapeHtml(receipt?.totalAmountInWords || '—')}
    </div>

    ${buildSignatureBlock([
      { role: 'Người lập phiếu', hint: '(Ký, ghi rõ họ tên)', name: receipt?.createdByName || '' },
      { role: 'Người giao hàng', hint: '(Ký, ghi rõ họ tên)', name: '' },
      { role: 'Thủ kho / Quản lý kho', hint: '(Ký, ghi rõ họ tên)', name: '' },
    ])}
  `

  const safeCode = String(code).replace(/[^a-zA-Z0-9_-]/g, '_')
  await renderOfficialDocumentPdf(html, `PhieuNhapKho_${safeCode}.pdf`)
}
