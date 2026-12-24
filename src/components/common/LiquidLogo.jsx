import { useEffect, useRef, useState } from 'react'
import logoWhiteUrl from '../../assets/logo-white.svg'
import logoUrl from '../../assets/logo.svg'

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    v_uv.y = 1.0 - v_uv.y;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`

// Lightweight liquid-metal shader inspired by collidingScopes/liquid-logo
const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform sampler2D u_tex;
  uniform float u_time;
  uniform float u_hover;
  uniform vec2 u_mouse;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = v_uv;
    float t = u_time * (0.85 + u_hover * 0.65);

    // Subtle organic liquid-edge displacement
    float n1 = noise(uv * 5.5 + vec2(t * 0.45, -t * 0.35));
    float n2 = noise(uv * 10.0 - vec2(t * 0.35, t * 0.5));
    vec2 flow = (vec2(n1, n2) - 0.5) * (0.022 + u_hover * 0.018);

    // Gentle cursor ripple on hover
    vec2 toMouse = uv - u_mouse;
    float dist = length(toMouse);
    flow += normalize(toMouse + 0.0001) * sin(dist * 18.0 - t * 4.0) * exp(-dist * 5.0) * (0.014 * u_hover);

    vec4 base = texture2D(u_tex, clamp(uv + flow, 0.0, 1.0));
    float alpha = smoothstep(0.18, 0.65, base.a);
    if (alpha < 0.01) discard;

    // Sample neighbors to compute surface bevel normal
    float px = 1.0 / 128.0;
    float aL = texture2D(u_tex, clamp(uv + flow - vec2(px, 0.0), 0.0, 1.0)).a;
    float aR = texture2D(u_tex, clamp(uv + flow + vec2(px, 0.0), 0.0, 1.0)).a;
    float aU = texture2D(u_tex, clamp(uv + flow - vec2(0.0, px), 0.0, 1.0)).a;
    float aD = texture2D(u_tex, clamp(uv + flow + vec2(0.0, px), 0.0, 1.0)).a;

    vec3 normal = normalize(vec3((aL - aR) * 2.4 + (n1 - 0.5) * 0.45, (aU - aD) * 2.4 + (n2 - 0.5) * 0.45, 1.0));

    // Flowing chrome / mercury reflection bands
    float wave = sin(uv.x * 9.0 + uv.y * 6.0 - t * 1.9 + n1 * 4.5);
    float band = smoothstep(-0.35, 0.85, wave);
    float spec = pow(max(dot(normal, normalize(vec3(0.45 * cos(t * 0.7), 0.55 * sin(t * 0.5), 0.85))), 0.0), 10.0);

    vec3 darkChrome = vec3(0.24, 0.34, 0.50);
    vec3 midSilver  = vec3(0.74, 0.83, 0.94);
    vec3 brightPeak = vec3(0.98, 0.99, 1.00);
    vec3 blueTint   = vec3(0.38, 0.68, 1.00);

    vec3 metal = mix(darkChrome, midSilver, band);
    metal = mix(metal, blueTint, 0.22 * (1.0 - band) + 0.15 * u_hover);
    metal += brightPeak * (spec * 0.85 + smoothstep(0.72, 0.98, wave) * 0.32);

    // Crisp rim highlight
    float edge = clamp(1.0 - abs(aL - aR) - abs(aU - aD), 0.0, 1.0);
    metal += vec3(0.55, 0.78, 1.0) * (1.0 - edge) * 0.28;

    gl_FragColor = vec4(metal, alpha);
  }
`

function compileShader(gl, type, source) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/**
 * Interactive WebGL liquid-metal logo (inspired by collidingScopes/liquid-logo).
 * Automatically pauses when off-screen or tab is hidden, and falls back to static SVG.
 */
export default function LiquidLogo({ size = 38, variant = 'white', className = '', style = {} }) {
  const canvasRef = useRef(null)
  const [fallback, setFallback] = useState(false)
  const hoverRef = useRef(0)
  const mouseRef = useRef([0.5, 0.5])
  const src = variant === 'white' ? logoWhiteUrl : logoUrl

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) {
      setFallback(true)
      return undefined
    }

    const canvas = canvasRef.current
    if (!canvas) return undefined

    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false })
    if (!gl) {
      setFallback(true)
      return undefined
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    if (!vs || !fs) {
      setFallback(true)
      return undefined
    }

    const program = gl.createProgram()
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFallback(true)
      return undefined
    }

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const posLoc = gl.getAttribLocation(program, 'a_position')
    const timeLoc = gl.getUniformLocation(program, 'u_time')
    const hoverLoc = gl.getUniformLocation(program, 'u_hover')
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse')
    const texLoc = gl.getUniformLocation(program, 'u_tex')

    const texture = gl.createTexture()
    let destroyed = false
    let visible = true
    let rafId = null
    let hoverSmooth = 0
    const startTime = performance.now()

    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (destroyed) return
      const off = document.createElement('canvas')
      off.width = 256
      off.height = 256
      const ctx = off.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, 256, 256)
      ctx.drawImage(img, 24, 24, 208, 208)

      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off)

      const render = (now) => {
        if (destroyed) return
        if (visible && document.visibilityState === 'visible') {
          hoverSmooth += (hoverRef.current - hoverSmooth) * 0.1
          gl.viewport(0, 0, canvas.width, canvas.height)
          gl.clearColor(0, 0, 0, 0)
          gl.clear(gl.COLOR_BUFFER_BIT)
          gl.useProgram(program)
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
          gl.enableVertexAttribArray(posLoc)
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, texture)
          gl.uniform1i(texLoc, 0)
          gl.uniform1f(timeLoc, (now - startTime) * 0.001)
          gl.uniform1f(hoverLoc, hoverSmooth)
          gl.uniform2f(mouseLoc, mouseRef.current[0], mouseRef.current[1])
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        }
        rafId = requestAnimationFrame(render)
      }
      rafId = requestAnimationFrame(render)
    }
    img.onerror = () => {
      if (!destroyed) setFallback(true)
    }
    img.src = src

    const observer = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
          visible = Boolean(entry?.isIntersecting)
        })
      : null
    observer?.observe(canvas)

    return () => {
      destroyed = true
      if (rafId !== null) cancelAnimationFrame(rafId)
      observer?.disconnect()
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [src])

  if (fallback) {
    return (
      <img
        src={src}
        alt="SmartLabKit"
        draggable={false}
        className={className}
        style={{ width: size, height: size, objectFit: 'contain', display: 'block', ...style }}
      />
    )
  }

  return (
    <canvas
      ref={canvasRef}
      width={160}
      height={160}
      aria-label="SmartLabKit"
      className={className}
      onMouseEnter={() => { hoverRef.current = 1 }}
      onMouseLeave={() => {
        hoverRef.current = 0
        mouseRef.current = [0.5, 0.5]
      }}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        mouseRef.current = [
          (e.clientX - rect.left) / Math.max(rect.width, 1),
          (e.clientY - rect.top) / Math.max(rect.height, 1),
        ]
      }}
      style={{
        width: size,
        height: size,
        display: 'block',
        flexShrink: 0,
        cursor: 'pointer',
        ...style,
      }}
    />
  )
}
