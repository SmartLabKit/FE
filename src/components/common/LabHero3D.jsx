import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

function StudioEnvironment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    scene.environmentIntensity = 1.05
    return () => {
      scene.environment = null
      envTex.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

function RoboticArmModel({ pointerTarget, onReady }) {
  const pivotRef = useRef(null)
  const mixerRef = useRef(null)
  const [modelRoot, setModelRoot] = useState(null)
  const [shadowY, setShadowY] = useState(-1.35)

  useEffect(() => {
    let cancelled = false
    const loader = new GLTFLoader()

    loader.load(
      '/models/robotic-arm/scene.gltf',
      (gltf) => {
        if (cancelled) return

        const root = gltf.scene
        root.updateMatrixWorld(true)

        // Normalize model scale & center it cleanly in the studio frame
        const box = new THREE.Box3().setFromObject(root)
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)

        const maxDim = Math.max(size.x, size.y, size.z) || 1
        const targetSize = 2.4
        const scale = targetSize / maxDim

        root.scale.setScalar(scale)
        root.position.set(
          -center.x * scale + 0.12,
          -center.y * scale - 0.58,
          -center.z * scale,
        )

        // Subtle material boost for crisp PBR studio speculars
        root.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
            mats.forEach((m) => {
              if ('envMapIntensity' in m) m.envMapIntensity = 1.15
              m.needsUpdate = true
            })
          }
        })

        // Compute normalized bottom Y for the soft studio floor shadow
        const normBox = new THREE.Box3().setFromObject(root)
        setShadowY(normBox.min.y - 0.02)

        // Play built-in 'Robotics' animation smoothly
        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(root)
          const clip =
            gltf.animations.find((c) => c.name === 'Robotics') || gltf.animations[0]
          const action = mixer.clipAction(clip)
          action.setLoop(THREE.LoopRepeat, Infinity)
          action.timeScale = 0.65
          action.play()
          mixerRef.current = mixer
        }

        setModelRoot(root)
        onReady?.()
      },
      undefined,
      (err) => {
        if (!cancelled) {
          console.error('[LabHero3D] Failed to load robotic arm glTF:', err)
          onReady?.()
        }
      },
    )

    return () => {
      cancelled = true
      if (mixerRef.current) {
        mixerRef.current.stopAllAction()
        mixerRef.current = null
      }
    }
  }, [onReady])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    if (mixerRef.current) {
      mixerRef.current.update(dt)
    }
    if (pivotRef.current) {
      const t = state.clock.getElapsedTime()
      const targetY = -0.52 + Math.sin(t * 0.35) * 0.16 + pointerTarget.current.x * 0.55
      const targetX = 0.08 + pointerTarget.current.y * 0.2
      pivotRef.current.rotation.y = THREE.MathUtils.lerp(
        pivotRef.current.rotation.y,
        targetY,
        0.055,
      )
      pivotRef.current.rotation.x = THREE.MathUtils.lerp(
        pivotRef.current.rotation.x,
        targetX,
        0.055,
      )
    }
  })

  return (
    <group ref={pivotRef}>
      {modelRoot && <primitive object={modelRoot} />}
      {/* Soft studio ground shadow */}
      <mesh position={[-0.06, shadowY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.78, 48]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.11} depthWrite={false} />
      </mesh>
    </group>
  )
}

export default function LabHero3D({ className = '' }) {
  const wrapRef = useRef(null)
  const [inView, setInView] = useState(true)
  const [hovered, setHovered] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const handleModelReady = useCallback(() => setLoaded(true), [])
  const pointerTarget = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const el = wrapRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={wrapRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false)
        pointerTarget.current = { x: 0, y: 0 }
      }}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
        pointerTarget.current = { x: nx, y: ny }
      }}
      className={`relative w-full h-[400px] sm:h-[460px] lg:h-[500px] rounded-3xl border border-white/15 shadow-2xl select-none overflow-hidden ${className}`}
      style={{
        background:
          'radial-gradient(circle at 54% 40%, #eef2f7 0%, #d8e0ea 56%, #c3cdd9 100%)',
      }}
    >
      {/* 3D Studio Canvas */}
      <div className="absolute inset-0">
        <Canvas
          frameloop={inView ? 'always' : 'never'}
          dpr={[1, 2]}
          camera={{ position: [0, 0.72, 7.4], fov: 36 }}
          gl={{
            antialias: true,
            alpha: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.1,
            powerPreference: 'low-power',
          }}
        >
          <StudioEnvironment />
          <ambientLight intensity={0.55} />
          <directionalLight position={[5, 8, 6]} intensity={2.4} color="#ffffff" />
          <directionalLight position={[-5, 3, -4]} intensity={1.3} color="#dbeafe" />
          <pointLight position={[2, -1, 4]} intensity={0.8} color="#fef3c7" />
          <RoboticArmModel
            pointerTarget={pointerTarget}
            onReady={handleModelReady}
          />
        </Canvas>
      </div>

      {/* Subtle loading pulse while glTF streams */}
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-xs tracking-widest uppercase text-[#0f172a]/55 animate-pulse">
            ĐANG TẢI MÔ HÌNH 3D...
          </span>
        </div>
      )}

      {/* Tactile Frosted Glass Veil on Hover (pmndrs style) */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-500 ease-out"
        style={{
          opacity: hovered ? 1 : 0,
          backdropFilter: hovered ? 'blur(16px) saturate(135%)' : 'blur(0px)',
          WebkitBackdropFilter: hovered ? 'blur(16px) saturate(135%)' : 'blur(0px)',
          background:
            'radial-gradient(circle at 50% 50%, rgba(241,245,249,0.5) 0%, rgba(203,213,225,0.72) 100%)',
        }}
      />

      {/* Editorial Swiss Overlay UI (pmndrs frosted-glass layout) */}
      <div className="pointer-events-none absolute inset-0 p-6 sm:p-8 flex flex-col justify-between text-[#0f172a]">
        <div className="flex items-start justify-between">
          <span className="font-mono text-[11px] font-bold tracking-[0.2em] uppercase text-[#0f172a]/70">
            SMARTLABKIT · ROBOTICS
          </span>
          <span className="font-mono text-xs font-bold tracking-widest text-[#0f172a]/60">
            06-AXIS
          </span>
        </div>

        <div className="relative flex items-center gap-5 my-auto">
          <div
            className="w-px bg-[#0f172a] transition-all duration-500 ease-out shrink-0"
            style={{ height: hovered ? 156 : 28, opacity: hovered ? 0.85 : 0.35 }}
          />
          <div
            className="transition-all duration-500 ease-out"
            style={{
              opacity: hovered ? 1 : 0,
              transform: hovered ? 'translateY(0px)' : 'translateY(14px)',
            }}
          >
            <div className="flex items-center gap-2.5 mb-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#0f172a] text-white font-mono text-[11px] font-semibold">
                LAB-03 · ROBOTIC ARM
              </span>
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#0f172a]/70">
                PBR · Live Rig
              </span>
            </div>
            <div className="text-3xl sm:text-4xl font-black tracking-tight leading-none text-[#0f172a]">
              ROBOTIC
            </div>
            <div
              className="text-3xl sm:text-4xl font-black tracking-tight leading-none mt-1"
              style={{
                color: 'transparent',
                WebkitTextStroke: '1.25px #0f172a',
              }}
            >
              ARM UNIT
            </div>
            <p className="mt-3 text-xs sm:text-[13px] text-[#0f172a]/80 max-w-xs leading-relaxed font-medium">
              Cánh tay robot đa trục tự động hóa trong phòng thí nghiệm — quản lý mượn trả, kiểm kê định kỳ & nhật ký bảo trì.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] text-[#0f172a]/60">
          <span>3D: re1monsen · CC-BY-4.0</span>
          <span>{hovered ? 'ĐANG XEM THÔNG SỐ' : 'RÀ CHUỘT ĐỂ XEM'}</span>
        </div>
      </div>
    </div>
  )
}
