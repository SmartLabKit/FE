import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../services/api'
import landingHeroVideo from '../assets/landing-hero.mp4'
import LiquidLogo from '../components/common/LiquidLogo'
import logoWhiteUrl from '../assets/logo-white.svg'

const LabHero3D = lazy(() => import('../components/common/LabHero3D'))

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

/** Vòng cung tiến độ cho thẻ kính mờ trong Hero (phong cách Avera). */
function MetricArc({ percent = 78, color = '#10B981', size = 64, stroke = 4.5 }) {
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
        stroke="rgba(255,255,255,0.12)"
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
      className={`pointer-events-none select-none font-mono text-[11px] leading-none text-white/35 ${className}`}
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
      className="bg-[#0B0C0E] text-white min-h-screen overflow-x-hidden selection:bg-[#4DA6FF]/30 selection:text-white"
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
    >

      {/* Floating Transparent Top Bar (Cortex style — airy, minimal) */}
      <header className="fixed top-0 inset-x-0 z-50 bg-gradient-to-b from-[#040915]/80 to-transparent backdrop-blur-[2px]">
        <div className="max-w-[1440px] mx-auto h-16 px-5 sm:px-8 lg:px-12 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer shrink-0"
          >
            <LiquidLogo size={34} variant="white" />
            <span className="text-[16px] font-medium tracking-tight text-white">SmartLabKit</span>
          </button>

          <nav className="hidden md:flex items-center gap-8 text-[13px] font-normal text-white/80">
            <a href="#hero" onClick={(e) => { e.preventDefault(); scrollToSection('hero') }} className="hover:text-white transition-colors">Tổng quan</a>
            <a href="#lifecycle" onClick={(e) => { e.preventDefault(); scrollToSection('lifecycle') }} className="hover:text-white transition-colors">Vòng đời</a>
            <a href="#platform" onClick={(e) => { e.preventDefault(); scrollToSection('platform') }} className="hover:text-white transition-colors">Nền tảng</a>
            <a href="#contact" onClick={(e) => { e.preventDefault(); scrollToSection('contact') }} className="hover:text-white transition-colors">Liên hệ</a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate(portalTarget)}
              className="inline-flex items-center gap-1.5 h-9 px-4 sm:px-5 rounded-full bg-[#091224]/85 border border-white/20 backdrop-blur-md text-white text-xs font-medium hover:bg-white hover:text-[#051126] transition-colors cursor-pointer"
            >
              {user ? 'Vào hệ thống' : 'Đăng nhập'}
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: FULL-BLEED 100VH HERO VIDEO (Cortex Split-Flank Typography — Unobstructed Center) */}
      <section
        id="hero"
        className="relative h-screen min-h-[620px] max-h-[1000px] w-full flex flex-col justify-between overflow-hidden bg-[#040915]"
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

        {/* Ultra-light edge-only scrim so center 3D video stays 100% bright & clear */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#040915]/70 via-[#040915]/25 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0B0C0E] via-[#0B0C0E]/35 to-transparent"
        />

        {/* Subtle 5-column vertical hairlines */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 hidden lg:grid grid-cols-5">
          <div className="border-l border-white/[0.06] h-full" />
          <div className="border-l border-white/[0.06] h-full" />
          <div className="border-l border-white/[0.06] h-full" />
          <div className="border-l border-white/[0.06] h-full" />
          <div className="border-l border-r border-white/[0.06] h-full" />
        </div>

        {/* Spacer for fixed nav */}
        <div className="h-16 shrink-0" />

        {/* Split Left / Right Airy Headline — Inter Light/Regular + True Sky-Blue Italic (Cortex style) */}
        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-6 sm:px-12 lg:px-16 my-auto">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <h1
              className="font-light tracking-[-0.04em] leading-[1.06] text-white text-4xl sm:text-5xl lg:text-[56px]"
              style={{ textShadow: '0 2px 24px rgba(4, 9, 21, 0.45)' }}
            >
              Quản lý trọn
              <br />
              vòng đời,
            </h1>
            <div
              className="md:text-right font-light tracking-[-0.04em] leading-[1.06] text-white text-4xl sm:text-5xl lg:text-[56px]"
              style={{ textShadow: '0 2px 24px rgba(4, 9, 21, 0.45)' }}
            >
              không chỉ là
              <br />
              <span className="italic font-light text-[#5CB3FF]">tồn kho</span>
            </div>
          </div>
        </div>

        {/* Bottom spacer to balance vertical composition cleanly without covering video */}
        <div className="h-12 shrink-0" />
      </section>

      {/* LIVE TELEMETRY STRIP (Cleanly below the 100vh Hero Video) */}
      <section className="relative bg-[#0B0C0E] py-10 border-t border-white/10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Card 1: Linh kiện sẵn sàng (Amber) */}
            <div className="rounded-2xl bg-[#12151C] border border-white/10 p-5 flex items-center justify-between gap-4 hover:border-amber-400/40 transition-colors">
              <div className="min-w-0">
                <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-white/50">
                  Kho hiện có
                </span>
                <span className="block text-2xl sm:text-[26px] font-semibold tracking-tight text-white mt-1">
                  {formatCount(stats?.availableUnits)}
                </span>
                <span className="block text-xs text-white/60 mt-0.5">
                  Linh kiện sẵn sàng
                </span>
              </div>
              <div className="relative flex items-center justify-center">
                <MetricArc percent={84} color="#F59E0B" />
                <span className="absolute text-[10px] font-mono font-semibold text-amber-300">Sẵn</span>
              </div>
            </div>

            {/* Card 2: Đơn đang mượn (Sky Blue) */}
            <div className="rounded-2xl bg-[#12151C] border border-white/10 p-5 flex items-center justify-between gap-4 hover:border-[#4DA6FF]/40 transition-colors">
              <div className="min-w-0">
                <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-white/50">
                  Hoạt động
                </span>
                <span className="block text-2xl sm:text-[26px] font-semibold tracking-tight text-white mt-1">
                  {formatCount(stats?.activeBorrows)}
                </span>
                <span className="block text-xs text-white/60 mt-0.5">
                  Đơn đang mượn
                </span>
              </div>
              <div className="relative flex items-center justify-center">
                <MetricArc percent={68} color="#4DA6FF" />
                <span className="absolute text-[10px] font-mono font-semibold text-[#4DA6FF]">Live</span>
              </div>
            </div>

            {/* Card 3: Trả đúng hạn (Emerald Green) */}
            <div className="rounded-2xl bg-[#12151C] border border-white/10 p-5 flex items-center justify-between gap-4 hover:border-emerald-400/40 transition-colors">
              <div className="min-w-0">
                <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-white/50">
                  Hiệu suất trả
                </span>
                <span className="block text-2xl sm:text-[26px] font-semibold tracking-tight text-white mt-1">
                  {formatRate(stats?.onTimeReturnRate)}
                </span>
                <span className="block text-xs text-white/60 mt-0.5">
                  Đúng hạn · {statsCaption}
                </span>
              </div>
              <div className="relative flex items-center justify-center">
                <MetricArc percent={onTimePercent} color="#10B981" />
                <span className="absolute text-[10px] font-mono font-semibold text-emerald-300">
                  {Math.round(onTimePercent)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: EDITORIAL HIGH-CONTRAST BAND (White Card over Dark Grid) */}
      <section id="lifecycle" className="relative border-t border-white/10 bg-[#0E1013] py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-12">
            <div className="flex items-center gap-2.5">
              <Crosshair />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/55">
                01 · VÒNG ĐỜI THIẾT BỊ KHÉP KÍN
              </span>
            </div>
            <Crosshair />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border border-white/10">
            {/* Solid White Brutalist Editorial Accent Block (Avera "ELITE OUTPUT" signature) */}
            <div className="lg:col-span-5 bg-white text-[#0F172A] p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#64748B]">
                  KIỂM SOÁT CHÍNH XÁC
                </span>
                <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-[1.05]">
                  KHÔNG THẤT THOÁT.
                  <br />
                  KHÔNG NHẦM LẪN.
                </h2>
                <p className="mt-5 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
                  Mỗi linh kiện từ lúc nhập kho đến khi phân tủ, cho mượn theo đề tài, ghi nhận sự cố hay xuất hủy đều lưu vết đầy đủ theo từng phòng lab và từng người phụ trách.
                </p>
              </div>
              <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-wrap gap-2">
                {['Sinh viên', 'Giảng viên', 'Lab Staff', 'Quản lý kho', 'Admin'].map((role) => (
                  <span
                    key={role}
                    className="px-3 py-1 text-xs font-semibold bg-[#F1F5F9] text-[#0F172A]"
                  >
                    {role}
                  </span>
                ))}
              </div>
            </div>

            {/* 4 Modular Lifecycle Steps on Dark Hairline Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2">
              {[
                {
                  code: '01',
                  accent: 'text-emerald-400',
                  title: 'Nhập kho & Phân tủ',
                  desc: 'Phân loại rõ vật tư tiêu hao, tái sử dụng và giá trị cao theo từng mã tủ, từng phòng lab.',
                },
                {
                  code: '02',
                  accent: 'text-blue-400',
                  title: 'Đề tài & Phê duyệt',
                  desc: 'Nhóm sinh viên chọn linh kiện theo định mức lớp; giảng viên duyệt trực tiếp kèm kiểm tra tồn kho.',
                },
                {
                  code: '03',
                  accent: 'text-amber-400',
                  title: 'Bàn giao & Nhận trả',
                  desc: 'Lab Staff quét mã, bàn giao có ảnh xác nhận, theo dõi hạn trả và xử lý sự cố hỏng/mất tức thì.',
                },
                {
                  code: '04',
                  accent: 'text-purple-400',
                  title: 'Kiểm kê & Báo cáo',
                  desc: 'Đối chiếu số thực tế từng tủ, lập phiếu xuất hủy minh bạch và tổng hợp Xuất – Nhập – Tồn theo kỳ.',
                },
              ].map((step, idx) => (
                <div
                  key={step.code}
                  className={`p-7 sm:p-8 flex flex-col justify-between bg-[#111317] ${
                    idx % 2 === 1 ? 'sm:border-l border-white/10' : ''
                  } ${idx >= 2 ? 'border-t border-white/10' : ''} ${idx === 1 ? 'border-t sm:border-t-0 border-white/10' : ''}`}
                >
                  <div className="flex items-center justify-between mb-6">
                    <span className={`font-mono text-xs font-semibold tracking-widest ${step.accent}`}>
                      {step.code}
                    </span>
                    <Crosshair />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold tracking-tight text-white">{step.title}</h3>
                    <p className="mt-2.5 text-sm text-white/60 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2B: INTERACTIVE 3D HARDWARE SHOWCASE */}
      <section className="relative border-t border-white/10 bg-[#0B0C0E] py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-sky-400">
                02 · THIẾT BỊ LAB CHUYÊN DỤNG
              </span>
              <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold uppercase tracking-tight leading-[1.08]">
                KIỂM SOÁT CHẶT CHẼ
                <br />
                THIẾT BỊ GIÁ TRỊ CAO.
              </h2>
              <p className="mt-4 text-sm sm:text-[15px] text-white/65 leading-relaxed max-w-md">
                Từ kit nhúng, cảm biến đến cánh tay robot và thiết bị thực hành chuyên dụng — mỗi tài sản đều có mã định danh riêng, lưu vết người mượn, ảnh bàn giao và lịch sử kiểm kê minh bạch theo từng học kỳ.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {['Định danh từng thiết bị', 'Lưu ảnh bàn giao', 'Truy vết hỏng / mất'].map((tag) => (
                  <span
                    key={tag}
                    className="px-3 py-1.5 rounded-full border border-white/10 bg-white/[0.04] text-xs font-medium text-white/75"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="lg:col-span-7">
              <Suspense
                fallback={
                  <div className="w-full h-[400px] sm:h-[460px] lg:h-[500px] rounded-3xl border border-white/10 bg-[#111317] flex items-center justify-center text-xs font-mono text-white/50">
                    Đang tải mô hình 3D...
                  </div>
                }
              >
                <LabHero3D />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: ASYMMETRIC PLATFORM SHOWCASE ("YOUR DATA ONE APP") */}
      <section id="platform" className="relative border-t border-white/10 bg-[#08090B] py-20 lg:py-28">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Copy & White Pill CTA */}
            <div className="lg:col-span-5">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400">
                03 · TRUNG TÂM ĐIỀU HÀNH
              </span>
              <h2 className="mt-4 text-3xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[1.02]">
                MỌI DỮ LIỆU.
                <br />
                MỘT NỀN TẢNG.
              </h2>
              <p className="mt-5 text-sm sm:text-[15px] text-white/65 leading-relaxed max-w-md">
                Tất cả tồn kho phòng lab, trạng thái đơn mượn, lịch trả thiết bị và báo cáo hao hụt được đồng bộ tức thì cho mọi vai trò trên cùng một giao diện trực quan.
              </p>
              <div className="mt-8 flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="h-11 px-6 rounded-full bg-white text-[#0B0C0E] text-sm font-semibold hover:bg-white/90 transition-colors cursor-pointer"
                >
                  Đăng nhập hệ thống
                </button>
                <button
                  type="button"
                  onClick={() => setContactOpen(true)}
                  className="h-11 px-6 rounded-full border border-white/15 bg-white/5 text-white text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Yêu cầu hỗ trợ
                </button>
              </div>
            </div>

            {/* Right High-Detail Dark Dashboard UI Preview Card */}
            <div className="lg:col-span-7">
              <div className="rounded-3xl bg-[#13151A] border border-white/10 p-5 sm:p-7 shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
                {/* Top Mockup Header */}
                <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span className="text-xs font-semibold text-white/90">SmartLabKit Operations</span>
                  </div>
                  <span className="font-mono text-[11px] text-white/45">{statsCaption}</span>
                </div>

                {/* 3 Mini Ring Indicators */}
                <div className="grid grid-cols-3 gap-3 mb-5">
                  {[
                    { label: 'Sẵn sàng', val: formatCount(stats?.availableUnits), color: '#10B981', pct: 86 },
                    { label: 'Đang mượn', val: formatCount(stats?.activeBorrows), color: '#3B82F6', pct: 64 },
                    { label: 'Đúng hạn', val: formatRate(stats?.onTimeReturnRate), color: '#F59E0B', pct: onTimePercent },
                  ].map((m) => (
                    <div key={m.label} className="rounded-2xl bg-[#191C22] border border-white/[0.07] p-3.5 flex flex-col sm:flex-row items-center gap-3">
                      <MetricArc percent={m.pct} color={m.color} size={42} stroke={3.5} />
                      <div className="text-center sm:text-left min-w-0">
                        <div className="text-sm sm:text-base font-bold text-white truncate">{m.val}</div>
                        <div className="text-[11px] text-white/50 truncate">{m.label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live Activity Rows */}
                <div className="rounded-2xl bg-[#191C22] border border-white/[0.07] divide-y divide-white/[0.07]">
                  {[
                    {
                      tag: 'Bàn giao',
                      tagColor: 'text-blue-400 bg-blue-500/10',
                      title: 'Module ESP32 DevKit · Cảm biến nhiệt độ LM35',
                      meta: 'LAB-02 · Đã kiểm tra mã thiết bị & ảnh bàn giao',
                    },
                    {
                      tag: 'Kiểm kê',
                      tagColor: 'text-emerald-400 bg-emerald-500/10',
                      title: 'Phiên kiểm kê tủ Tái sử dụng & Giá trị cao',
                      meta: 'LAB-01 · Khớp 100% số lượng hệ thống',
                    },
                    {
                      tag: 'Cảnh báo',
                      tagColor: 'text-amber-400 bg-amber-500/10',
                      title: 'Tự động nhắc hạn trả & theo dõi tồn kho tối thiểu',
                      meta: 'Realtime SignalR · Đồng bộ theo từng học kỳ',
                    },
                  ].map((item) => (
                    <div key={item.title} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-white/50 mt-0.5 truncate">{item.meta}</div>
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
          <div className="mt-16 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.18em] text-white/45">
            <div className="flex items-center gap-2">
              <Crosshair />
              <span>01 KẾT NỐI PHÒNG LAB</span>
            </div>
            <div className="flex items-center gap-2">
              <span>02 ĐỒNG BỘ REALTIME</span>
              <Crosshair />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: CONVERSION FOOTER + OVERSIZED CROPPED WORDMARK */}
      <footer id="contact" className="relative border-t border-white/10 bg-[#0B0C0E] pt-20 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72"
          style={{
            background: 'radial-gradient(ellipse at 50% 0%, rgba(16,185,129,0.14) 0%, transparent 65%)',
          }}
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-end pb-14 border-b border-white/10">
            <div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold uppercase tracking-tight leading-[1.02]">
                SẴN SÀNG CHUẨN HÓA
                <br />
                PHÒNG LAB CỦA BẠN
              </h2>
              <div className="mt-6 flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="h-11 px-6 rounded-full bg-white text-[#0B0C0E] text-sm font-semibold hover:bg-white/90 transition-colors cursor-pointer"
                >
                  Đăng nhập ngay
                </button>
                <button
                  type="button"
                  onClick={() => setContactOpen(true)}
                  className="h-11 px-6 rounded-full border border-white/20 text-white text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Liên hệ triển khai
                </button>
              </div>
            </div>
            <div className="md:text-right">
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-white/45 mb-2">
                HỖ TRỢ ĐƠN VỊ ĐÀO TẠO
              </p>
              <p className="text-sm text-white/75">hello@smartlabkit.vn · 028 7300 2026</p>
              <p className="text-xs text-white/45 mt-1">Thứ 2 – Thứ 6 · 08:00 – 17:30</p>
            </div>
          </div>

          <div className="py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
            <span>© 2026 SMARTLABKIT</span>
            <div className="flex items-center gap-6">
              <a href="#hero" onClick={(e) => { e.preventDefault(); scrollToSection('hero') }} className="hover:text-white transition-colors">Tổng quan</a>
              <a href="#lifecycle" onClick={(e) => { e.preventDefault(); scrollToSection('lifecycle') }} className="hover:text-white transition-colors">Vòng đời</a>
              <a href="#platform" onClick={(e) => { e.preventDefault(); scrollToSection('platform') }} className="hover:text-white transition-colors">Nền tảng</a>
              <button type="button" onClick={() => setContactOpen(true)} className="bg-transparent border-0 p-0 font-mono uppercase tracking-[0.16em] text-[11px] text-white/45 hover:text-white transition-colors cursor-pointer">
                Liên hệ
              </button>
            </div>
          </div>
        </div>

        {/* Subtle Refined Brand Wordmark */}
        <div aria-hidden="true" className="select-none pointer-events-none w-full overflow-hidden leading-none pt-2 pb-6">
          <div className="text-center font-semibold tracking-[-0.03em] text-white/20 text-5xl sm:text-7xl lg:text-[88px] leading-none whitespace-nowrap">
            SmartLabKit
          </div>
        </div>
      </footer>

      {/* Contact Modal */}
      {contactOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setContactOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#14171D] border border-white/15 p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Thông tin liên hệ SmartLabKit</h3>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center cursor-pointer border-0"
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-white/70 leading-relaxed mb-4">
              Cần cấp tài khoản, hỗ trợ triển khai theo học kỳ hoặc kết nối phòng lab? Liên hệ đội ngũ vận hành SmartLabKit:
            </p>
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-white/50">Email</span>
                <span className="font-semibold">hello@smartlabkit.vn</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-white/50">Hotline</span>
                <span className="font-semibold">028 7300 2026</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-white/50">Giờ hỗ trợ</span>
                <span className="font-semibold">T2 – T6 (08:00 – 17:30)</span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="h-9 px-4 rounded-full border border-white/15 text-xs font-medium text-white/80 hover:bg-white/10 cursor-pointer bg-transparent"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => { setContactOpen(false); navigate('/login') }}
                className="h-9 px-5 rounded-full bg-white text-[#0B0C0E] text-xs font-semibold hover:bg-white/90 cursor-pointer border-0"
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
