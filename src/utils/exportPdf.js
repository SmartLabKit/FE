import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'

/**
 * Chụp một phần tử DOM và xuất thẳng ra file PDF (tải xuống trực tiếp).
 * Hỗ trợ tự động chia nhiều trang A4 nếu nội dung dài.
 */
export async function exportElementToPdf(element, fileName, options = {}) {
  if (!element) {
    throw new Error('Không tìm thấy nội dung để xuất PDF.')
  }

  const {
    orientation = 'landscape',
    marginMm = 10,
    scale = 2,
  } = options

  const canvas = await html2canvas(element, {
    scale,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    windowWidth: element.scrollWidth,
    windowHeight: element.scrollHeight,
  })

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const usableWidth = pageWidth - marginMm * 2
  const usableHeight = pageHeight - marginMm * 2

  const pxPerMm = canvas.width / usableWidth
  const pageSliceHeightPx = Math.floor(usableHeight * pxPerMm)

  let offsetY = 0
  let pageIndex = 0

  while (offsetY < canvas.height) {
    const sliceHeight = Math.min(pageSliceHeightPx, canvas.height - offsetY)
    const sliceCanvas = document.createElement('canvas')
    sliceCanvas.width = canvas.width
    sliceCanvas.height = sliceHeight

    const ctx = sliceCanvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height)
    ctx.drawImage(
      canvas,
      0,
      offsetY,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight
    )

    const sliceImgData = sliceCanvas.toDataURL('image/png')
    const sliceHeightMm = sliceHeight / pxPerMm

    if (pageIndex > 0) {
      pdf.addPage()
    }
    pdf.addImage(sliceImgData, 'PNG', marginMm, marginMm, usableWidth, sliceHeightMm)

    offsetY += sliceHeight
    pageIndex += 1
  }

  pdf.save(fileName)
}
