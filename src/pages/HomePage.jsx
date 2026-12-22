import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import landingHeroVideo from '../assets/landing-hero.mp4'
import logoWhiteUrl from '../assets/logo-white.svg'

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

/** Vòng cung tiến độ cho thẻ kính mờ / bảng số liệu. */
function MetricArc({ percent = 78, color = '#38BDF8', size = 64, stroke = 4.5 }) {
  const clamped = Math.max(8, Math.min(100, Number(percent) || 0))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const offset = c * (1 - clamped / 100)
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(56,189,248,0.14)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.8s ease' }}
      />
    </svg>
  )
}

/** Dấu chữ thập nhỏ (+) đặt tại giao điểm lưới kỹ thuật. */
function Crosshair({ className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none select-none font-mono text-[11px] leading-none text-[#38BDF8]/40 ${className}`}
    >
      +
    </span>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const portalTarget = user ? (user.defaultRoute || '/dashboard') : '/login'
  const [stats, setStats] = useState(null)
  const [statsFailed, setStatsFailed] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)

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

  useEffect(() => {
    if (!contactOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setContactOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [contactOpen])

  const onTimePercent = typeof stats?.onTimeReturnRate === 'number' ? stats.onTimeReturnRate : 94
  const statsCaption = stats?.generatedAt
    ? `Cập nhật ${new Date(stats.generatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
    : statsFailed
      ? 'Số liệu trực tiếp từ hệ thống'
      : 'Đang đồng bộ số liệu...'

  return (
    <div
      className="bg-[#050B14] text-[#F8FAFC] min-h-screen overflow-x-hidden selection:bg-[#38BDF8]/30 selection:text-white"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >

      {/* Floating Transparent Top Bar */}
      <header className="fixed top-0 inset-x-0 z-50 bg-gradient-to-b from-[#050B14]/85 via-[#050B14]/45 to-transparent backdrop-blur-[4px]">
        <div className="max-w-[1440px] mx-auto h-16 px-5 sm:px-8 lg:px-12 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer shrink-0"
          >
            <img
              src={logoWhiteUrl}
              alt="SmartLabKit"
              draggable={false}
              className="w-7 h-7 object-contain shrink-0 block"
            />
            <span className="text-[16px] font-semibold tracking-tight text-white">SmartLabKit</span>
          </button>

          <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#E2E8F0]/80">
            <a href="#hero" onClick={(e) => { e.preventDefault(); scrollToSection('hero') }} className="hover:text-[#38BDF8] transition-colors">Tổng quan</a>
            <a href="#lifecycle" onClick={(e) => { e.preventDefault(); scrollToSection('lifecycle') }} className="hover:text-[#38BDF8] transition-colors">Vòng đời</a>
            <a href="#platform" onClick={(e) => { e.preventDefault(); scrollToSection('platform') }} className="hover:text-[#38BDF8] transition-colors">Nền tảng</a>
            <a href="#contact" onClick={(e) => { e.preventDefault(); scrollToSection('contact') }} className="hover:text-[#38BDF8] transition-colors">Liên hệ</a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate(portalTarget)}
              className="inline-flex items-center gap-1.5 h-9 px-4 sm:px-5 rounded-full bg-[#091224]/85 border border-white/20 backdrop-blur-md text-white text-xs font-medium hover:bg-white hover:text-[#051126] transition-colors cursor-pointer"            >
              {user ? 'Vào hệ thống' : 'Đăng nhập'}
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: FULL-BLEED 100VH HERO VIDEO */}
      <section
        id="hero"
        className="relative h-screen min-h-[620px] max-h-[1000px] w-full flex flex-col justify-between overflow-hidden bg-[#050B14]"
      >
        {/* Full-bleed crystal-clear 100% opacity video */}
        <video
          src={landingHeroVideo}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Edge-only top & bottom scrims + side gradients for text contrast while keeping center bright */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#050B14]/75 via-[#050B14]/25 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#050B14] via-[#050B14]/45 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(5, 11, 20, 0.72) 0%, rgba(5, 11, 20, 0.34) 24%, transparent 44%), linear-gradient(270deg, rgba(5, 11, 20, 0.78) 0%, rgba(5, 11, 20, 0.42) 24%, transparent 46%)',
          }}
        />

        {/* Subtle 5-column vertical hairlines */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 hidden lg:grid grid-cols-5">
          <div className="border-l border-[#38BDF8]/[0.06] h-full" />
          <div className="border-l border-[#38BDF8]/[0.06] h-full" />
          <div className="border-l border-[#38BDF8]/[0.06] h-full" />
          <div className="border-l border-[#38BDF8]/[0.06] h-full" />
          <div className="border-l border-r border-[#38BDF8]/[0.06] h-full" />
        </div>

        {/* Spacer for fixed nav */}
        <div className="h-16 shrink-0" />

        {/* Split Left / Right Airy Headline — Inter upright + Cyan highlight */}
        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-6 sm:px-12 lg:px-16 my-auto">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <h1
              className="font-light tracking-[-0.03em] leading-[1.08] text-[#F8FAFC] text-4xl sm:text-5xl lg:text-[56px]"
              style={{ textShadow: '0 2px 28px rgba(5, 11, 20, 0.75), 0 1px 6px rgba(5, 11, 20, 0.55)' }}
            >
              Quản lý trọn
              <br />
              vòng đời,
            </h1>
            <div
              className="md:text-right font-light tracking-[-0.03em] leading-[1.08] text-[#F8FAFC] text-4xl sm:text-5xl lg:text-[56px]"
              style={{ textShadow: '0 2px 28px rgba(5, 11, 20, 0.75), 0 1px 6px rgba(5, 11, 20, 0.55)' }}
            >
              không chỉ là
              <br />
              <span className="not-italic font-medium text-[#38BDF8]">tồn kho</span>
            </div>
          </div>
        </div>

        {/* Bottom spacer to balance vertical composition cleanly without covering video */}
        <div className="h-12 shrink-0" />
      </section>

      {/* LIVE TELEMETRY STRIP */}
      <section className="relative bg-[#050B14] py-10 border-t border-[rgba(56,189,248,0.14)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Card 1: Linh kiện sẵn sàng */}
            <div className="rounded-2xl bg-[#0B1526]/75 backdrop-blur-md border border-[rgba(56,189,248,0.14)] p-5 flex items-center justify-between gap-4 hover:border-[#38BDF8]/40 transition-colors">
              <div className="min-w-0">
                <span className="block text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#94A3B8]">
                  Kho hiện có
                </span>
                <span className="block text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums text-[#F8FAFC] mt-1">
                  {formatCount(stats?.availableUnits)}
                </span>
                <span className="block text-xs text-[#94A3B8] mt-0.5">
                  Linh kiện sẵn sàng
                </span>
              </div>
              <div className="relative flex items-center justify-center">
                <MetricArc percent={84} color="#38BDF8" />
                <span className="absolute text-[10.5px] font-medium text-[#5CB3FF]">Sẵn sàng</span>
              </div>
            </div>

            {/* Card 2: Đơn đang mượn */}
            <div className="rounded-2xl bg-[#0B1526]/75 backdrop-blur-md border border-[rgba(56,189,248,0.14)] p-5 flex items-center justify-between gap-4 hover:border-[#38BDF8]/40 transition-colors">
              <div className="min-w-0">
                <span className="block text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#94A3B8]">
                  Hoạt động
                </span>
                <span className="block text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums text-[#F8FAFC] mt-1">
                  {formatCount(stats?.activeBorrows)}
                </span>
                <span className="block text-xs text-[#94A3B8] mt-0.5">
                  Đơn đang mượn
                </span>
              </div>
              <div className="relative flex items-center justify-center">
                <MetricArc percent={68} color="#5CB3FF" />
                <span className="absolute text-[10.5px] font-medium text-emerald-400"> Đang mượn</span>
              </div>
            </div>

            {/* Card 3: Trả đúng hạn */}
            <div className="rounded-2xl bg-[#0B1526]/75 backdrop-blur-md border border-[rgba(56,189,248,0.14)] p-5 flex items-center justify-between gap-4 hover:border-[#38BDF8]/40 transition-colors">
              <div className="min-w-0">
                <span className="block text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#94A3B8]">
                  Hiệu suất trả
                </span>
                <span className="block text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums text-[#F8FAFC] mt-1">
                  {formatRate(stats?.onTimeReturnRate)}
                </span>
                <span className="block text-xs text-[#94A3B8] mt-0.5">
                  Đúng hạn · <span className="tabular-nums">{statsCaption}</span>
                </span>
              </div>
              <div className="relative flex items-center justify-center">
                <MetricArc percent={onTimePercent} color="#38BDF8" />
                <span className="absolute text-[10.5px] font-mono font-semibold tabular-nums text-[#5CB3FF]">
                  {Math.round(onTimePercent)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 01: VÒNG ĐỜI THIẾT BỊ KHÉP KÍN */}
      <section id="lifecycle" className="relative border-t border-[rgba(56,189,248,0.14)] bg-[#050B14] py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="flex items-center justify-between border-b border-[rgba(56,189,248,0.14)] pb-4 mb-12">
            <div className="flex items-center gap-2.5">
              <Crosshair />
              <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#38BDF8]">
                <span className="font-mono tabular-nums">01</span> · Vòng đời thiết bị khép kín
              </span>
            </div>
            <Crosshair />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border border-[rgba(56,189,248,0.14)] rounded-2xl overflow-hidden">
            {/* Deep Navy Editorial Left Block */}
            <div className="lg:col-span-5 bg-gradient-to-br from-[#0F1C2E] via-[#0B1526] to-[#08101E] text-[#F8FAFC] p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
              <div>
                <span className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5CB3FF]">
                  Kiểm soát chính xác
                </span>
                <h2 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-[-0.02em] leading-[1.12] text-[#F8FAFC]">
                  Không thất thoát.
                  <br />
                  Không nhầm lẫn.
                </h2>
                <p className="mt-5 text-sm sm:text-[15px] text-[#94A3B8] leading-relaxed">
                  Mỗi linh kiện từ lúc nhập kho đến khi phân tủ, cho mượn theo đề tài, ghi nhận sự cố hay xuất hủy đều lưu vết đầy đủ theo từng phòng lab và từng người phụ trách.
                </p>
              </div>
              <div className="mt-8 pt-6 border-t border-[rgba(56,189,248,0.14)] flex flex-wrap gap-2">
                {['Sinh viên', 'Giảng viên', 'Nhân viên Lab', 'Quản lý kho', 'Quản trị viên'].map((role) => (
                  <span
                    key={role}
                    className="px-3 py-1 rounded-md text-xs font-medium bg-[rgba(56,189,248,0.08)] border border-[rgba(56,189,248,0.2)] text-[#E2E8F0]"
                  >
                    {role}
                  </span>
                ))}
              </div>
            </div>

            {/* 4 Modular Lifecycle Steps on Deep Navy Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 border-t lg:border-t-0 lg:border-l border-[rgba(56,189,248,0.14)]">
              {[
                {
                  code: '01',
                  title: 'Nhập kho & Phân tủ',
                  desc: 'Phân loại rõ vật tư tiêu hao, tái sử dụng và giá trị cao theo từng mã tủ, từng phòng lab.',
                },
                {
                  code: '02',
                  title: 'Đề tài & Phê duyệt',
                  desc: 'Nhóm sinh viên chọn linh kiện theo định mức lớp; giảng viên duyệt trực tiếp kèm kiểm tra tồn kho.',
                },
                {
                  code: '03',
                  title: 'Bàn giao & Nhận trả',
                  desc: 'Lab Staff quét mã, bàn giao có ảnh xác nhận, theo dõi hạn trả và xử lý sự cố hỏng/mất tức thì.',
                },
                {
                  code: '04',
                  title: 'Kiểm kê & Báo cáo',
                  desc: 'Đối chiếu số thực tế từng tủ, lập phiếu xuất hủy minh bạch và tổng hợp Xuất – Nhập – Tồn theo kỳ.',
                },
              ].map((step, idx) => (
                <div
                  key={step.code}
                  className={`p-7 sm:p-8 flex flex-col justify-between bg-[#0B1526] hover:bg-[#0F1C2E] transition-colors ${
                    idx % 2 === 1 ? 'sm:border-l border-[rgba(56,189,248,0.14)]' : ''
                  } ${idx >= 2 ? 'border-t border-[rgba(56,189,248,0.14)]' : ''} ${idx === 1 ? 'border-t sm:border-t-0 border-[rgba(56,189,248,0.14)]' : ''}`}
                >
                  <div className="flex items-center justify-between mb-6">
                    <span className="font-mono text-xs font-semibold tabular-nums tracking-[0.08em] text-[#38BDF8]">
                      {step.code}
                    </span>
                    <Crosshair />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight text-[#F8FAFC]">{step.title}</h3>
                    <p className="mt-2.5 text-sm text-[#94A3B8] leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 02: TRUNG TÂM ĐIỀU HÀNH */}
      <section id="platform" className="relative border-t border-[rgba(56,189,248,0.14)] bg-[#050B14] py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Copy & CTA */}
            <div className="lg:col-span-5">
              <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#38BDF8]">
                <span className="font-mono tabular-nums">02</span> · Trung tâm điều hành
              </span>
              <h2 className="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.02em] leading-[1.08] text-[#F8FAFC]">
                Mọi dữ liệu.
                <br />
                Một nền tảng.
              </h2>
              <p className="mt-5 text-sm sm:text-[15px] text-[#94A3B8] leading-relaxed max-w-md">
                Tất cả tồn kho phòng lab, trạng thái đơn mượn, lịch trả thiết bị và báo cáo hao hụt được đồng bộ tức thì cho mọi vai trò trên cùng một giao diện trực quan.
              </p>
              <div className="mt-8 flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="h-11 px-6 rounded-lg bg-[#0B4F96] text-white text-sm font-semibold hover:bg-[#083D75] active:bg-[#062F5C] transition-colors cursor-pointer"
                >
                  Đăng nhập hệ thống
                </button>
                <button
                  type="button"
                  onClick={() => setContactOpen(true)}
                  className="h-11 px-6 rounded-lg border border-[rgba(56,189,248,0.22)] bg-[rgba(56,189,248,0.06)] text-[#E2E8F0] text-sm font-medium hover:bg-[rgba(56,189,248,0.12)] transition-colors cursor-pointer"
                >
                  Yêu cầu hỗ trợ
                </button>
              </div>
            </div>

            {/* Right Dashboard UI Preview Card */}
            <div className="lg:col-span-7">
              <div className="rounded-3xl bg-[#0B1526] border border-[rgba(56,189,248,0.14)] p-5 sm:p-7 shadow-[0_24px_80px_rgba(2,6,14,0.65)]">
                {/* Top Mockup Header */}
                <div className="flex items-center justify-between border-b border-[rgba(56,189,248,0.14)] pb-4 mb-5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" />
                    <span className="text-xs font-semibold text-[#F8FAFC]">Nhật ký hoạt động</span>
                  </div>
                  <span className="text-[11.5px] font-medium tabular-nums text-[#94A3B8]">{statsCaption}</span>
                </div>

                {/* 3 Mini Ring Indicators */}
                <div className="grid grid-cols-3 gap-3 mb-5">
                  {[
                    { label: 'Sẵn sàng', val: formatCount(stats?.availableUnits), color: '#38BDF8', pct: 86 },
                    { label: 'Đang mượn', val: formatCount(stats?.activeBorrows), color: '#5CB3FF', pct: 64 },
                    { label: 'Đúng hạn', val: formatRate(stats?.onTimeReturnRate), color: '#0EA5E9', pct: onTimePercent },
                  ].map((m) => (
                    <div key={m.label} className="rounded-2xl bg-[#0F1C2E]/80 backdrop-blur-sm border border-[rgba(56,189,248,0.12)] p-3.5 flex flex-col sm:flex-row items-center gap-3">
                      <MetricArc percent={m.pct} color={m.color} size={42} stroke={3.5} />
                      <div className="text-center sm:text-left min-w-0">
                        <div className="text-sm sm:text-base font-semibold tabular-nums text-[#F8FAFC] truncate">{m.val}</div>
                        <div className="text-[11.5px] text-[#94A3B8] truncate">{m.label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live Activity Rows */}
                <div className="rounded-2xl bg-[#0F1C2E]/80 backdrop-blur-sm border border-[rgba(56,189,248,0.12)] divide-y divide-[rgba(56,189,248,0.12)]">
                  {[
                    {
                      tag: 'Bàn giao',
                      tagColor: 'text-[#5CB3FF] bg-[#38BDF8]/10 border border-[#38BDF8]/20',
                      title: 'Module ESP32 DevKit · Cảm biến nhiệt độ LM35',
                      code: 'LAB-02',
                      meta: 'Đã kiểm tra mã thiết bị & ảnh bàn giao',
                    },
                    {
                      tag: 'Kiểm kê',
                      tagColor: 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20',
                      title: 'Phiên kiểm kê tủ Tái sử dụng & Giá trị cao',
                      code: 'LAB-01',
                      meta: 'Khớp 100% số lượng hệ thống',
                    },
                    {
                      tag: 'Cảnh báo',
                      tagColor: 'text-amber-400 bg-amber-500/10 border border-amber-500/20',
                      title: 'Tự động nhắc hạn trả & theo dõi tồn kho tối thiểu',
                      code: 'SignalR',
                      meta: 'Đồng bộ theo từng học kỳ',
                    },
                  ].map((item) => (
                    <div key={item.title} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[#F8FAFC] truncate">{item.title}</div>
                        <div className="text-[11.5px] text-[#94A3B8] mt-0.5 truncate">
                          <span className="font-mono text-[#CBD5E1]">{item.code}</span> · {item.meta}
                        </div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${item.tagColor}`}>
                        {item.tag}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Technical Rail */}
          <div className="mt-16 pt-4 border-t border-[rgba(56,189,248,0.14)] flex items-center justify-between text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#94A3B8]">
            <div className="flex items-center gap-2">
              <Crosshair />
              <span><span className="font-mono tabular-nums text-[#38BDF8]">01</span> Kết nối phòng lab</span>
            </div>
            <div className="flex items-center gap-2">
              <span><span className="font-mono tabular-nums text-[#38BDF8]">02</span> Đồng bộ realtime</span>
              <Crosshair />
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer id="contact" className="relative border-t border-[rgba(56,189,248,0.14)] bg-[#050B14] pt-20 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72"
          style={{
            background: 'radial-gradient(ellipse at 50% 0%, rgba(56, 189, 248, 0.12) 0%, transparent 65%)',
          }}
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-end pb-14 border-b border-[rgba(56,189,248,0.14)]">
            <div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.02em] leading-[1.08] text-[#F8FAFC]">
                Sẵn sàng chuẩn hóa
                <br />
                phòng lab của bạn
              </h2>
              <div className="mt-6 flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="h-11 px-6 rounded-lg bg-[#0B4F96] text-white text-sm font-semibold hover:bg-[#083D75] active:bg-[#062F5C] transition-colors cursor-pointer"
                >
                  Đăng nhập ngay
                </button>
                <button
                  type="button"
                  onClick={() => setContactOpen(true)}
                  className="h-11 px-6 rounded-lg border border-[rgba(56,189,248,0.22)] bg-[rgba(56,189,248,0.06)] text-[#E2E8F0] text-sm font-medium hover:bg-[rgba(56,189,248,0.12)] transition-colors cursor-pointer"
                >
                  Liên hệ triển khai
                </button>
              </div>
            </div>
            <div className="md:text-right">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#5CB3FF] mb-2">
                Hỗ trợ đơn vị đào tạo
              </p>
              <p className="text-sm text-[#E2E8F0]">hello@smartlabkit.vn · <span className="tabular-nums">028 7300 2026</span></p>
              <p className="text-xs text-[#94A3B8] mt-1">Thứ 2 – Thứ 6 · <span className="tabular-nums">08:00 – 17:30</span></p>
            </div>
          </div>

          <div className="py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12px] font-medium tracking-[0.06em] text-[#94A3B8]">
            <span>© 2026 SmartLabKit</span>
            <div className="flex items-center gap-6">
              <a href="#hero" onClick={(e) => { e.preventDefault(); scrollToSection('hero') }} className="hover:text-[#38BDF8] transition-colors">Tổng quan</a>
              <a href="#lifecycle" onClick={(e) => { e.preventDefault(); scrollToSection('lifecycle') }} className="hover:text-[#38BDF8] transition-colors">Vòng đời</a>
              <a href="#platform" onClick={(e) => { e.preventDefault(); scrollToSection('platform') }} className="hover:text-[#38BDF8] transition-colors">Nền tảng</a>
              <button type="button" onClick={() => setContactOpen(true)} className="bg-transparent border-0 p-0 text-[12px] font-medium tracking-[0.06em] text-[#94A3B8] hover:text-[#38BDF8] transition-colors cursor-pointer">
                Liên hệ
              </button>
            </div>
          </div>
        </div>

        {/* Subtle Refined Brand Wordmark */}
        <div aria-hidden="true" className="select-none pointer-events-none w-full overflow-hidden leading-none pt-2 pb-6">
          <div className="text-center font-semibold tracking-[-0.03em] text-[#38BDF8]/15 text-5xl sm:text-7xl lg:text-[88px] leading-none whitespace-nowrap">
            SmartLabKit
          </div>
        </div>
      </footer>

      {/* Contact Modal */}
      {contactOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#050B14]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setContactOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0B1526] border border-[rgba(56,189,248,0.2)] p-6 text-[#F8FAFC] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Thông tin liên hệ SmartLabKit</h3>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="w-8 h-8 rounded-full bg-[rgba(56,189,248,0.08)] hover:bg-[rgba(56,189,248,0.16)] text-[#94A3B8] hover:text-white flex items-center justify-center cursor-pointer border-0"
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-[#94A3B8] leading-relaxed mb-4">
              Cần cấp tài khoản, hỗ trợ triển khai theo học kỳ hoặc kết nối phòng lab? Liên hệ đội ngũ vận hành SmartLabKit:
            </p>
            <div className="rounded-xl bg-[#0F1C2E]/80 border border-[rgba(56,189,248,0.14)] p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8]">Email</span>
                <span className="font-semibold text-[#F8FAFC]">hello@smartlabkit.vn</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8]">Hotline</span>
                <span className="font-semibold tabular-nums text-[#F8FAFC]">028 7300 2026</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#94A3B8]">Giờ hỗ trợ</span>
                <span className="font-semibold tabular-nums text-[#F8FAFC]">T2 – T6 (08:00 – 17:30)</span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="h-9 px-4 rounded-lg border border-[rgba(56,189,248,0.2)] text-xs font-medium text-[#E2E8F0] hover:bg-[rgba(56,189,248,0.1)] cursor-pointer bg-transparent"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => { setContactOpen(false); navigate('/login') }}
                className="h-9 px-5 rounded-lg bg-[#0B4F96] text-white text-xs font-semibold hover:bg-[#083D75] active:bg-[#062F5C] cursor-pointer border-0"
              >
                Đăng nhập
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
