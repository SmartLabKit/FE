/**
 * Biểu tượng sắp xếp 2 chiều kiểu hiện đại (Linear / Stripe / Vercel):
 * - Rê chuột vào cột chưa sort: hiện cặp mũi tên lên/xuống rõ nét (⇅)
 * - Khi cột đang sort tăng dần (asc): mũi tên trên đậm, dưới mờ
 * - Khi cột đang sort giảm dần (desc): mũi tên dưới đậm, trên mờ
 */
export default function DualSortIcon({ className = '' }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        className="sort-chevron-up"
        d="M4.25 6.5L8 2.75L11.75 6.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="sort-chevron-down"
        d="M4.25 9.5L8 13.25L11.75 9.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
