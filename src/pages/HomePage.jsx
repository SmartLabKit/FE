import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../services/api'

const formatCount = (value) => (typeof value === 'number' ? value.toLocaleString('vi-VN') : '—')

const formatRate = (value) =>
  typeof value === 'number' ? `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'

/**
 * Lấy số liệu tổng cho trang chủ từ GET /api/public/stats (không cần đăng nhập).
 * Gọi bằng fetch thay vì axios instance để lỗi 401 của phiên cũ không đẩy khách về trang đăng nhập.
 */
async function loadPublicStats() {
  const response = await fetch(`${api.defaults.baseURL || ''}/api/public/stats`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = await response.json()
  return body?.data || null
}

export default function HomePage() {
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [statsFailed, setStatsFailed] = useState(false)
  const [trialOpen, setTrialOpen] = useState(false)

  // Cuộn mượt tới section tương ứng trên trang chủ
  const scrollToSection = (sectionId) => {
    const target = document.getElementById(sectionId)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  useEffect(() => {
    let active = true
    loadPublicStats()
      .then((data) => { if (active) setStats(data) })
      .catch(() => { if (active) setStatsFailed(true) })
    return () => { active = false }
  }, [])

  const statCards = [
    { v: formatCount(stats?.availableUnits), l: 'Linh kiện sẵn sàng' },
    { v: formatCount(stats?.activeBorrows), l: 'Đơn đang mượn' },
    { v: formatRate(stats?.onTimeReturnRate), l: 'Trả đúng hạn' },
  ]

  let statsCaption = 'Đang tải số liệu...'
  if (stats?.generatedAt) {
    statsCaption = `Cập nhật lúc ${new Date(stats.generatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
  } else if (statsFailed) {
    statsCaption = 'Chưa tải được số liệu'
  }

  return (
    <div className="bg-white text-[#131b2e] min-h-screen">

      {/* Navigation */}
      <nav className="bg-white border-b border-[#e4e6ef] flex h-[72px] items-center justify-between gap-2 px-4 sm:px-8 lg:px-16 sticky top-0 z-50">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex gap-2.5 sm:gap-3 items-center shrink-0 cursor-pointer bg-transparent border-0 p-0"
        >
          <div className="bg-[#0058be] flex items-center justify-center rounded w-8 h-8 shrink-0">
            <svg width="20" height="20" fill="none" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1" fill="white"/><rect x="13" y="4" width="7" height="7" rx="1" fill="white"/><rect x="4" y="13" width="7" height="7" rx="1" fill="white"/><rect x="13" y="13" width="7" height="7" rx="1" fill="white"/></svg>
          </div>
          <span className="font-bold text-[#0058be] text-base sm:text-lg whitespace-nowrap">SmartLabKit</span>
        </button>
        <div className="hidden md:flex gap-8 items-center text-[#424754] text-sm">
          <a href="#solutions" onClick={(e) => { e.preventDefault(); scrollToSection('solutions') }} className="hover:text-[#0058be] transition-colors whitespace-nowrap">Giải pháp</a>
          <a href="#features" onClick={(e) => { e.preventDefault(); scrollToSection('features') }} className="hover:text-[#0058be] transition-colors whitespace-nowrap">Tính năng</a>
          <a href="#workflow" onClick={(e) => { e.preventDefault(); scrollToSection('workflow') }} className="hover:text-[#0058be] transition-colors whitespace-nowrap">Quy trình</a>
          <a href="#about" onClick={(e) => { e.preventDefault(); scrollToSection('about') }} className="hover:text-[#0058be] transition-colors whitespace-nowrap">Về SmartLabKit</a>
        </div>
        <div className="flex gap-2 sm:gap-3 items-center shrink-0">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="border border-[#c2c6d6] text-[#424754] text-xs sm:text-sm font-medium px-3 sm:px-[18px] h-9 sm:h-11 rounded hover:bg-gray-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => setTrialOpen(true)}
            className="bg-[#0058be] text-white text-xs sm:text-sm font-medium px-3 sm:px-[18px] h-9 sm:h-11 rounded hover:bg-[#0049a3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Thông tin liên hệ
          </button>
        </div>
      </nav>

      {/* Hero */}
      <section id="solutions" className="bg-[#faf8ff] px-4 sm:px-8 lg:px-16 py-10 lg:py-16 flex flex-col lg:flex-row gap-10 lg:gap-16 items-center">
        <div className="flex-1 flex flex-col gap-5 sm:gap-6 items-start">
          <div className="bg-[#eaedff] flex gap-2 items-center px-3 py-2 rounded-sm">
            <div className="w-2 h-2 rounded-full bg-[#0058be] shrink-0"></div>
            <span className="font-semibold text-[#0058be] text-xs">Nền tảng vận hành lab dành cho giáo dục</span>
          </div>
          <h1 className="font-bold text-[#131b2e] text-3xl sm:text-4xl lg:text-5xl leading-[1.12] lg:leading-[1.08]">Kho linh kiện rõ ràng.<br/>Mượn thiết bị liền mạch.</h1>
          <p className="text-[#424754] text-base sm:text-lg leading-relaxed">SmartLabKit kết nối sinh viên, giảng viên và lab staff trong một quy trình thống nhất – từ tra cứu tồn kho, gửi yêu cầu, phê duyệt đến bàn giao và hoàn trả.</p>
          <div className="flex gap-3 flex-wrap">
            <button type="button" onClick={() => scrollToSection('features')} className="bg-[#0058be] text-white text-sm font-medium px-[18px] h-11 rounded flex items-center gap-2 hover:bg-[#0049a3] transition-colors whitespace-nowrap cursor-pointer">
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              Khám phá nền tảng
            </button>
            <button type="button" onClick={() => scrollToSection('workflow')} className="border border-[#c2c6d6] text-[#424754] text-sm font-medium px-[18px] h-11 rounded hover:bg-gray-50 transition-colors whitespace-nowrap cursor-pointer">Xem cách hoạt động</button>
          </div>
          <div className="flex gap-4 sm:gap-5 flex-wrap">
            {['Triển khai theo học kỳ', 'Phân quyền theo vai trò', 'Truy vết đầy đủ'].map((t) => (
              <div key={t} className="flex gap-2 items-center">
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="#0058be" strokeWidth="2.5"><path d="M5 13l4 4L19 7"/></svg>
                <span className="text-[#424754] text-xs">{t}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative bg-[#0058be] rounded-lg overflow-hidden shrink-0 w-full lg:w-[560px] h-[340px] sm:h-[440px] lg:h-[520px]">
          <div className="absolute inset-0 bg-gradient-to-br from-[#0058be] to-[#003b80]"></div>
          <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)', backgroundSize: '40px 40px' }}></div>
          <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 bg-white rounded shadow-xl p-4 sm:p-[18px] flex flex-col gap-3 sm:gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#131b2e] text-sm">Tồn kho đang hoạt động</p>
                <p className="text-[#6b7280] text-[11px] mt-0.5">{statsCaption}</p>
              </div>
              {stats && (
                <div className="bg-[#ecfdf5] flex gap-1.5 items-center px-2 py-1 rounded-sm shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#059669]"></div>
                  <span className="font-semibold text-[#059669] text-[11px]">Trực tuyến</span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {statCards.map((m) => (
                <div key={m.l} className="bg-[#faf8ff] min-w-0 flex flex-col gap-1 p-2 sm:p-2.5 rounded-sm">
                  <p className="font-bold text-[#131b2e] text-sm sm:text-base">{m.v}</p>
                  <p className="text-[#424754] text-[11px] leading-snug">{m.l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section id="features" className="bg-white px-4 sm:px-8 lg:px-16 py-12 lg:py-20 flex flex-col lg:flex-row gap-10 lg:gap-14 items-start scroll-mt-[72px]">
        <div className="flex flex-col gap-6 shrink-0 w-full lg:w-[360px]">
          <div className="flex flex-col gap-3">
            <p className="font-bold text-[#0058be] text-xs uppercase tracking-wide">Tính năng chính</p>
            <h2 className="font-bold text-[#131b2e] text-2xl sm:text-[32px] leading-[1.15]">Kiểm soát toàn bộ vòng đời thiết bị</h2>
            <p className="text-[#424754] text-base leading-[1.55]">Từ danh mục tổng đến từng giao dịch mượn trả, SmartLabKit giữ dữ liệu có cấu trúc và dễ truy vết.</p>
          </div>
          <div className="bg-[#0058be] flex flex-col gap-2.5 p-[18px] rounded w-full">
            <p className="font-bold text-white/70 text-[11px] uppercase tracking-wide">Thiết kế cho phòng lab</p>
            <p className="text-white text-sm leading-relaxed">Hỗ trợ linh kiện tiêu hao, thiết bị đo và bộ kit dùng chung trong cùng một hệ thống.</p>
          </div>
        </div>
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-5 w-full">
          {[
            { icon: <svg width="21" height="21" fill="none" viewBox="0 0 24 24" stroke="#0058be" strokeWidth="2"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>, title: 'Danh mục & tồn kho', desc: 'Theo dõi số lượng, danh mục, ngưỡng nhập thêm và vị trí lưu trữ theo từng mã linh kiện.' },
            { icon: <svg width="21" height="21" fill="none" viewBox="0 0 24 24" stroke="#0058be" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>, title: 'QR & truy vết', desc: 'Quét để nhận diện, bàn giao hoặc kiểm kê; lưu lại lịch sử thao tác theo người dùng.' },
            { icon: <svg width="21" height="21" fill="none" viewBox="0 0 24 24" stroke="#0058be" strokeWidth="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 14l2 2 4-4"/></svg>, title: 'Phê duyệt có ngữ cảnh', desc: 'Thiết lập luồng duyệt theo vai trò, lớp học, đề tài và định mức sử dụng.' },
            { icon: <svg width="21" height="21" fill="none" viewBox="0 0 24 24" stroke="#0058be" strokeWidth="2"><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>, title: 'Mượn - trả minh bạch', desc: 'Theo dõi hạn trả, trạng thái bàn giao, sự cố và phương án thay thế trong một hồ sơ.' },
          ].map((f) => (
            <div key={f.title} className="border border-[#c2c6d6] flex flex-col justify-between gap-4 min-h-[200px] sm:min-h-[220px] p-6 rounded">
              <div className="bg-[#eaedff] flex items-center justify-center rounded-xl w-11 h-11 shrink-0">{f.icon}</div>
              <div className="flex flex-col gap-2">
                <p className="font-bold text-[#131b2e] text-base">{f.title}</p>
                <p className="text-[#424754] text-sm leading-relaxed">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="bg-[#faf8ff] px-4 sm:px-8 lg:px-16 py-12 lg:py-20 flex flex-col gap-10 lg:gap-12 items-center scroll-mt-[72px]">
        <div className="flex flex-col gap-3 items-center text-center max-w-[720px]">
          <p className="font-bold text-[#0058be] text-xs uppercase tracking-wide">Quy trình sử dụng</p>
          <h2 className="font-bold text-[#131b2e] text-2xl sm:text-[32px] leading-[1.15]">Từ nhu cầu đến hoàn trả trong 4 bước</h2>
          <p className="text-[#424754] text-base leading-[1.55]">Một quy trình đơn giản cho người dùng, nhưng vẫn đủ kiểm soát cho nhà trường và lab staff.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-7 w-full">
          {[
            { step: 'BƯỚC 01', title: 'Tìm & chọn', desc: 'Tra cứu linh kiện sẵn có theo danh mục, mã hoặc vị trí.', icon: <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg> },
            { step: 'BƯỚC 02', title: 'Gửi yêu cầu', desc: 'Nêu mục đích, học phần, số lượng và ngày hoàn trả dự kiến.', icon: <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg> },
            { step: 'BƯỚC 03', title: 'Duyệt & bàn giao', desc: 'Giảng viên phê duyệt; lab staff chuẩn bị và xác nhận bàn giao.', icon: <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg> },
            { step: 'BƯỚC 04', title: 'Hoàn trả & đóng', desc: 'Kiểm tra tình trạng, ghi nhận hoàn trả hoặc xử lý sự cố.', icon: <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.51"/></svg> },
          ].map((s) => (
            <div key={s.step} className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="bg-[#0058be] flex items-center justify-center rounded w-12 h-12">{s.icon}</div>
                <span className="font-bold text-[#0058be] text-xs">{s.step}</span>
              </div>
              <div className="h-px bg-[#c2c6d6] w-full"></div>
              <div className="flex flex-col gap-2">
                <p className="font-bold text-[#131b2e] text-base">{s.title}</p>
                <p className="text-[#424754] text-sm leading-relaxed">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer id="about" className="bg-white px-4 sm:px-8 lg:px-16 pt-12 lg:pt-14 pb-7 flex flex-col gap-10 lg:gap-11 scroll-mt-[72px]">
        <div className="flex flex-col lg:flex-row items-start justify-between gap-10">
          <div className="flex flex-col gap-4 max-w-[360px]">
            <div className="flex gap-3 items-center">
              <div className="bg-[#0058be] flex items-center justify-center rounded w-9 h-9">
                <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              </div>
              <span className="font-bold text-[#0058be] text-lg">SmartLabKit</span>
            </div>
            <p className="text-[#424754] text-sm leading-relaxed">Nền tảng quản lý kho linh kiện và mượn thiết bị dành cho phòng lab giáo dục.</p>
            <p className="text-[#0058be] text-xs">hello@smartlabkit.vn · 028 7300 2026</p>
          </div>
          <div className="flex gap-8 sm:gap-16 flex-wrap">
            {[
              { title: 'Sản phẩm', links: [{ label: 'Tính năng', target: 'features' }, { label: 'Quy trình', target: 'workflow' }, { label: 'Bảo mật', target: 'solutions' }, { label: 'Cập nhật', target: 'solutions' }] },
              { title: 'Giải pháp', links: [{ label: 'Cho sinh viên', target: 'solutions' }, { label: 'Cho giảng viên', target: 'solutions' }, { label: 'Dành cho nhân viên lab', target: 'solutions' }, { label: 'Cho nhà trường', target: 'solutions' }] },
              { title: 'Hỗ trợ', links: [{ label: 'Trung tâm trợ giúp', target: 'about' }, { label: 'Tài liệu triển khai', target: 'workflow' }, { label: 'Liên hệ', target: 'about' }, { label: 'Trạng thái hệ thống', target: 'solutions' }] },
            ].map((col) => (
              <div key={col.title} className="flex flex-col gap-3">
                <p className="font-bold text-[#131b2e] text-sm">{col.title}</p>
                <div className="flex flex-col text-[#424754] text-xs">
                  {col.links.map((l) => (
                    <a
                      key={l.label}
                      href={`#${l.target}`}
                      onClick={(e) => { e.preventDefault(); scrollToSection(l.target) }}
                      className="leading-8 hover:text-[#0058be] transition-colors whitespace-nowrap"
                    >
                      {l.label}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-[#e4e6ef] pt-5 flex flex-col sm:flex-row justify-between gap-3 text-[#6b7280] text-[11px]">
          <p>© 2026 SmartLabKit. Bảo lưu mọi quyền.</p>
          <div className="flex gap-5">
            <a href="#about" onClick={(e) => { e.preventDefault(); scrollToSection('about') }} className="hover:text-[#0058be] transition-colors">Quyền riêng tư</a>
            <a href="#about" onClick={(e) => { e.preventDefault(); scrollToSection('about') }} className="hover:text-[#0058be] transition-colors">Điều khoản</a>
            <span className="text-[#424754]">Tiếng Việt</span>
          </div>
        </div>
      </footer>

      {/* Modal liên hệ dùng thử */}
      {trialOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setTrialOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-[#131b2e] text-lg">Liên hệ triển khai & dùng thử</h3>
                <p className="text-[#424754] text-xs mt-1">Đội ngũ SmartLabKit hỗ trợ thiết lập không gian lab cho nhà trường và khoa.</p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setTrialOpen(false)}
                className="text-[#6b7280] hover:text-[#131b2e] text-lg leading-none px-1.5 py-0.5 cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="bg-[#faf8ff] border border-[#e4e6ef] rounded p-3.5 text-sm text-[#131b2e] flex flex-col gap-1.5">
              <p><span className="font-semibold">Email:</span> hello@smartlabkit.vn</p>
              <p><span className="font-semibold">Hotline:</span> 028 7300 2026</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTrialOpen(false)}
                className="border border-[#c2c6d6] text-[#424754] text-sm font-medium px-4 h-10 rounded hover:bg-gray-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => { setTrialOpen(false); navigate('/login') }}
                className="bg-[#0058be] text-white text-sm font-medium px-4 h-10 rounded hover:bg-[#0049a3] cursor-pointer"
              >
                Đi tới Đăng nhập
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
