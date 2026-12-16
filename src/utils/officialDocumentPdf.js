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

function buildSignatureBlock(signatures = []) {
  const cols = signatures
    .map(
      (sig) => `
      <div style="flex:1;min-width:160px;text-align:center;padding:0 8px;">
        <div style="font-weight:700;font-size:12px;text-transform:uppercase;color:#0f172a;">
          ${escapeHtml(sig.role)}
        </div>
        <div style="font-size:11px;font-style:italic;color:#475569;margin-top:2px;">
          ${escapeHtml(sig.hint || '(Ký, ghi rõ họ tên)')}
        </div>
        <div style="height:68px;"></div>
        <div style="font-weight:700;font-size:12px;color:#0f172a;">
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
  const statusText = DISPOSAL_STATUS_LABELS[detail?.status] || detail?.status || '—'
  const roomLabel = [detail?.roomCode, detail?.roomName].filter(Boolean).join(' - ') || '—'

  const rowsHtml = items
    .map(
      (item, index) => `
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
      </tr>`
    )
    .join('')

  const html = `
    ${buildOfficialHeader({
      unitSubtitle: `Phòng Lab: ${roomLabel}`,
      docNumber: detail?.disposalCode,
      dateInput: detail?.createdAt,
    })}
    <div style="text-align:center;margin:16px 0 14px;">
      <div style="font-weight:800;font-size:18px;text-transform:uppercase;color:#0f172a;">
        BIÊN BẢN XUẤT HỦY / THANH LÝ THIẾT BỊ - LINH KIỆN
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
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr>
          <td colspan="5" style="border:1px solid #334155;padding:7px 8px;text-align:right;font-weight:700;">
            Tổng cộng số lượng xuất hủy:
          </td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:right;font-weight:800;">
            ${escapeHtml(totalQty)}
          </td>
        </tr>
      </tbody>
    </table>

    <div style="font-size:12px;color:#334155;margin-top:12px;">
      Biên bản này được lập thành văn bản xác nhận danh sách linh kiện/thiết bị hư hỏng không còn khả năng sử dụng để tiến hành xuất hủy và điều chỉnh giảm tồn kho theo quy định.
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

  const borrowSection = borrow
    ? `
      <div style="margin-top:12px;border:1px solid #334155;padding:10px 12px;font-size:12.5px;">
        <div style="font-weight:700;text-transform:uppercase;margin-bottom:6px;font-size:12px;">
          Thông tin đơn mượn &amp; người chịu trách nhiệm
        </div>
        <div><strong>Mã đơn mượn:</strong> ${escapeHtml(borrow.borrowRequestCode || '—')}</div>
        <div><strong>Sinh viên / Người mượn:</strong> ${escapeHtml(borrowerDisplay || '—')} &nbsp;·&nbsp; <strong>Lớp:</strong> ${escapeHtml(borrow.classCode || '—')}</div>
        <div><strong>Thời gian giao thiết bị:</strong> ${escapeHtml(formatDateTimeText(borrow.issuedAt))}</div>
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
        Căn cứ xử lý thất lạc thiết bị &amp; điều chỉnh giảm tồn kho phòng Lab
      </div>
    </div>

    <div style="font-size:13px;margin-bottom:12px;">
      <div><strong>Người ghi nhận sự cố:</strong> ${escapeHtml(detail?.reportedBy?.fullName || '—')} &nbsp;·&nbsp; <strong>Thời gian:</strong> ${escapeHtml(formatDateTimeText(detail?.createdAt))}</div>
      ${
        approverName
          ? `<div><strong>Người xác nhận:</strong> ${escapeHtml(approverName)} (${escapeHtml(formatDateTimeText(detail?.resolvedAt))})</div>`
          : ''
      }
      <div><strong>Lý do / Mô tả sự cố:</strong> ${escapeHtml(detail?.description || '—')}</div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:12.5px;color:#0f172a;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #334155;padding:7px 8px;width:42px;text-align:center;">STT</th>
          <th style="border:1px solid #334155;padding:7px 8px;text-align:left;">Tên linh kiện / thiết bị</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:130px;text-align:left;">Mã thiết bị</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:120px;text-align:left;">Số Serial</th>
          <th style="border:1px solid #334155;padding:7px 8px;width:110px;text-align:center;">Tình trạng</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:center;">1</td>
          <td style="border:1px solid #334155;padding:7px 8px;font-weight:700;">${escapeHtml(detail?.componentName || '—')}</td>
          <td style="border:1px solid #334155;padding:7px 8px;">${escapeHtml(detail?.itemCode || item?.itemCode || '—')}</td>
          <td style="border:1px solid #334155;padding:7px 8px;">${escapeHtml(item?.serialNumber || '—')}</td>
          <td style="border:1px solid #334155;padding:7px 8px;text-align:center;font-weight:700;">Thất lạc / Mất</td>
        </tr>
      </tbody>
    </table>

    ${borrowSection}

    <div style="font-size:12px;color:#334155;margin-top:12px;">
      Các bên xác nhận thiết bị/linh kiện nêu trên hiện không còn trong kho phòng Lab. Biên bản này là chứng từ hợp lệ để cập nhật giảm tổng tồn kho và làm căn cứ giải quyết đền bù / trách nhiệm theo quy định.
    </div>

    ${buildSignatureBlock([
      { role: 'Người ghi nhận (Lab Staff)', hint: '(Ký, ghi rõ họ tên)', name: detail?.reportedBy?.fullName || '' },
      {
        role: borrow ? 'Người mượn / Bên liên quan' : 'Đại diện kiểm tra tủ',
        hint: '(Ký, ghi rõ họ tên)',
        name: borrow?.requesterFullName || '',
      },
      { role: 'Quản lý kho / Xác nhận', hint: '(Ký, ghi rõ họ tên)', name: approverName },
    ])}
  `

  const safeCode = (detail?.itemCode || detail?.issueReportId || 'su-co').replace(/[^a-zA-Z0-9_-]/g, '_')
  await renderOfficialDocumentPdf(html, `BienBan_MatThietBi_${safeCode}.pdf`)
}
