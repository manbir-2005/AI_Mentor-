import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

/**
 * Art-directed charcoal field: two raking light planes, one coral strip,
 * champagne edge light and a restrained film grain. Raw WebGL keeps the
 * dependency footprint at zero and is capped at 1.5 DPR.
 */
const FRAGMENT = `
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_theme;
uniform float u_intensity;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = uv - 0.5;
  p.x *= aspect;

  float t = u_time;
  vec3 dark = vec3(0.1725, 0.1686, 0.1882);
  vec3 light = vec3(0.9686, 0.9647, 0.9529);
  vec3 coral = vec3(0.9412, 0.5412, 0.4157);
  vec3 champagne = vec3(0.8392, 0.7098, 0.5412);
  vec3 charcoal = vec3(0.3098, 0.3098, 0.3176);

  vec3 color = mix(dark, light, u_theme);

  // Slow raking bands.
  float diagonal = uv.x * 0.78 + uv.y * 0.58;
  float band = smoothstep(0.16, 0.0, abs(fract(diagonal * 1.35 - t * 0.006) - 0.46));
  color = mix(color, mix(charcoal, champagne, u_theme * 0.55), band * (0.10 + u_theme * 0.06) * u_intensity);

  float band2 = smoothstep(0.28, 0.0, abs(fract(diagonal * 0.72 + 0.18) - 0.5));
  color = mix(color, dark, band2 * (1.0 - u_theme) * 0.24 * u_intensity);

  // Signature coral strip, barely moving.
  float strip = smoothstep(0.010, 0.0, abs(fract(diagonal * 0.9 + 0.17 + sin(t * 0.035) * 0.006) - 0.40));
  color += coral * strip * (0.20 + 0.16 * (1.0 - u_theme)) * u_intensity;

  // Champagne edge light.
  float edge = smoothstep(0.004, 0.0, abs(fract(diagonal * 0.9 + 0.17) - 0.44));
  color += champagne * edge * 0.12 * u_intensity;

  // Atmospheric bloom around the illustration axis.
  float bloom = exp(-7.5 * length(p - vec2(0.16, 0.12)));
  color += mix(coral, champagne, 0.35) * bloom * 0.11 * u_intensity;

  // Quiet vignette.
  color *= 1.0 - 0.28 * smoothstep(0.25, 0.95, length(p));

  // Fine grain.
  float grain = hash(gl_FragCoord.xy + fract(t) * 100.0) - 0.5;
  color += grain * 0.026;

  gl_FragColor = vec4(color, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function ShaderBackground({ intensity = 1, className = "" }: { intensity?: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) {
      canvas.closest(".shader-field")?.classList.add("is-fallback");
      return;
    }

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    if (!vertex || !fragment) {
      canvas.closest(".shader-field")?.classList.add("is-fallback");
      return;
    }
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      canvas.closest(".shader-field")?.classList.add("is-fallback");
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const resolution = gl.getUniformLocation(program, "u_resolution");
    const time = gl.getUniformLocation(program, "u_time");
    const theme = gl.getUniformLocation(program, "u_theme");
    const strength = gl.getUniformLocation(program, "u_intensity");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let frame = 0;
    let running = true;
    let start = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1 : 1.5);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    const draw = (now: number) => {
      if (!running) return;
      resize();
      gl.uniform2f(resolution, canvas.width, canvas.height);
      gl.uniform1f(time, reduceMotion ? 0 : (now - start) / 1000);
      gl.uniform1f(theme, document.documentElement.dataset.theme === "light" ? 1 : 0);
      gl.uniform1f(strength, window.innerWidth < 700 ? intensity * 0.72 : intensity);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reduceMotion) frame = requestAnimationFrame(draw);
    };

    const visibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(frame);
      } else if (!running) {
        running = true;
        start = performance.now();
        if (reduceMotion) draw(start);
        else frame = requestAnimationFrame(draw);
      }
    };

    const onResize = () => {
      resize();
      if (reduceMotion) draw(performance.now());
    };

    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("resize", onResize, { passive: true });
    resize();
    draw(performance.now());

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("resize", onResize);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    };
  }, [intensity]);

  return (
    <div className={`shader-field ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="shader-field__canvas" />
      <span className="shader-field__fallback" />
    </div>
  );
}

export function GeometricBackground({ variant = "hero", className = "" }: { variant?: "hero" | "soft" | "stage"; className?: string }) {
  return (
    <div className={`geo-field geo-field--${variant} ${className}`} aria-hidden="true">
      <span className="geo-field__plane geo-field__plane--a" />
      <span className="geo-field__plane geo-field__plane--b" />
      <span className="geo-field__plane geo-field__plane--c" />
      <span className="geo-field__strip" />
      <span className="geo-field__edge" />
      <span className="geo-field__grid" />
      <span className="geo-field__orb geo-field__orb--a" />
      <span className="geo-field__orb geo-field__orb--b" />
    </div>
  );
}

export function AmbientLighting({ tone = "coral" }: { tone?: "coral" | "champagne" | "mixed" }) {
  return <span className={`ambient-light ambient-light--${tone}`} aria-hidden="true" />;
}

const PARTICLES = [
  [8, 24, 2, 0], [18, 68, 3, 2.1], [27, 38, 2, 4.2], [36, 82, 4, 1.2],
  [46, 18, 2, 5.4], [55, 61, 3, 3.1], [64, 33, 2, 6.4], [73, 74, 3, 2.7],
  [82, 21, 2, 4.8], [91, 56, 4, 1.6], [12, 47, 2, 7.2], [69, 89, 2, 5.9],
];

export function FloatingParticles({ count = 12, className = "" }: { count?: number; className?: string }) {
  return (
    <span className={`particle-field ${className}`} aria-hidden="true">
      {PARTICLES.slice(0, count).map(([left, top, size, delay], index) => (
        <i
          key={index}
          style={{ "--p-left": `${left}%`, "--p-top": `${top}%`, "--p-size": `${size}px`, "--p-delay": `${delay}s` } as CSSProperties}
        />
      ))}
    </span>
  );
}

export function SectionBackground({
  children,
  tone = "quiet",
  className = "",
  shader = false,
}: {
  children: ReactNode;
  tone?: "quiet" | "raised" | "coral";
  className?: string;
  shader?: boolean;
}) {
  return (
    <div className={`section-bg section-bg--${tone} ${className}`}>
      {shader ? <ShaderBackground intensity={0.7} /> : <GeometricBackground variant="soft" />}
      <AmbientLighting tone={tone === "coral" ? "champagne" : "coral"} />
      <FloatingParticles count={7} />
      <div className="section-bg__content">{children}</div>
    </div>
  );
}
