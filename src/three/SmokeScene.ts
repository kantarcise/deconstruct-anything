import * as THREE from 'three';
import { disposeSceneResources } from './dispose';

const SMOKE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const SMOKE_FRAG = /* glsl */ `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec2 vUv;

  uniform float uTime;
  uniform float uParting;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform vec3 uAccent;

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    vec2 p = (vUv - 0.5) * aspect;

    // Gentle parting outward from center as intro settles
    float distCenter = length(p);
    vec2 drift = vec2(uTime * 0.045, -uTime * 0.025) + uMouse * 0.08;

    float q = fbm(p * 2.1 + drift);
    float r = fbm(p * 2.8 + vec2(q * 1.4, -q * 1.1) + drift * 1.35);
    float smoke = smoothstep(0.22, 0.86, r);

    // Clear the center slightly so hero typography stays ultra crisp
    float centerClear = mix(1.0, smoothstep(0.18, 0.82, distCenter), uParting * 0.55);
    float density = smoke * centerClear;

    vec3 bg = vec3(0.028, 0.036, 0.062);
    vec3 coolMist = vec3(0.11, 0.16, 0.27);
    vec3 warmMist = mix(vec3(0.24, 0.21, 0.19), uAccent * 0.55, 0.58);

    float glowSpot = exp(-distCenter * distCenter * 2.8);
    vec3 col = mix(bg, coolMist, density * 0.72);
    col = mix(col, warmMist, density * (0.35 + glowSpot * 0.65));
    col += uAccent * glowSpot * 0.16 * (0.4 + 0.6 * smoke);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const EMBER_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float cycle = mod(p.y + uTime * aSpeed + 220.0, 440.0) - 220.0;
    p.y = cycle;
    p.x += sin(uTime * 0.45 + aPhase) * 14.0;
    vAlpha = smoothstep(-220.0, -140.0, cycle) * (1.0 - smoothstep(140.0, 220.0, cycle));

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPixelRatio * (300.0 / max(80.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const EMBER_FRAG = /* glsl */ `
  precision mediump float;
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.2);
    gl_FragColor = vec4(uColor, soft * vAlpha * 0.72);
  }
`;

export class SmokeScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private smokeUniforms: {
    uTime: { value: number };
    uParting: { value: number };
    uResolution: { value: THREE.Vector2 };
    uMouse: { value: THREE.Vector2 };
    uAccent: { value: THREE.Color };
  };
  private emberUniforms: {
    uTime: { value: number };
    uPixelRatio: { value: number };
    uColor: { value: THREE.Color };
  };
  private targetColor = new THREE.Color('#f59e0b');
  private mouse = { x: 0, y: 0 };
  private smoothMouse = new THREE.Vector2(0, 0);
  private reducedMotion: boolean;
  private rafId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private paused = false;
  private contextLost = false;
  private disposed = false;

  constructor(private container: HTMLElement) {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.scene = new THREE.Scene();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.camera = new THREE.PerspectiveCamera(58, w / h, 1, 1000);
    this.camera.position.z = 360;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setClearColor(0x07090f, 1);
    container.appendChild(this.renderer.domElement);

    // 1-draw-call full-screen procedural FBM smoke shader
    this.smokeUniforms = {
      uTime: { value: 0 },
      uParting: { value: this.reducedMotion ? 1.0 : 0.0 },
      uResolution: { value: new THREE.Vector2(w, h) },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color('#f59e0b') },
    };

    const smokeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: SMOKE_VERT,
        fragmentShader: SMOKE_FRAG,
        uniforms: this.smokeUniforms,
        depthTest: false,
        depthWrite: false,
      })
    );
    smokeMesh.frustumCulled = false;
    smokeMesh.renderOrder = -1;
    this.scene.add(smokeMesh);

    // GPU-driven circular glowing embers (zero CPU buffer uploads)
    const emberCount = this.reducedMotion ? 35 : 95;
    const positions = new Float32Array(emberCount * 3);
    const phases = new Float32Array(emberCount);
    const speeds = new Float32Array(emberCount);
    const sizes = new Float32Array(emberCount);

    for (let i = 0; i < emberCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 680;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 440;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 260;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 6 + Math.random() * 10;
      sizes[i] = 3.5 + Math.random() * 4.5;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    emberGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.emberUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uColor: { value: new THREE.Color('#fde68a') },
    };

    const embers = new THREE.Points(
      emberGeo,
      new THREE.ShaderMaterial({
        vertexShader: EMBER_VERT,
        fragmentShader: EMBER_FRAG,
        uniforms: this.emberUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(embers);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.lastTimestamp = performance.now();
    this.animate(this.lastTimestamp);
  }

  public setAccentHex(hex: string) {
    this.targetColor.set(hex);
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (this.reducedMotion) return;
    this.mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
    this.mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.smokeUniforms.uResolution.value.set(w, h);
    this.emberUniforms.uPixelRatio.value = dpr;
  };

  private handleVisibility = () => {
    this.paused = document.hidden;
    if (!this.paused && !this.disposed && !this.contextLost) {
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.animate);
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.rafId);
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  };

  private animate = (now: number) => {
    if (this.disposed || this.paused || this.contextLost) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    const motionScale = this.reducedMotion ? 0.12 : 1.0;
    this.elapsed += dt * motionScale;

    this.smokeUniforms.uTime.value = this.elapsed;
    this.smokeUniforms.uParting.value = this.reducedMotion
      ? 1.0
      : Math.min(1.0, this.elapsed / 1.4);

    this.smoothMouse.x += (this.mouse.x - this.smoothMouse.x) * dt * 2.5;
    this.smoothMouse.y += (this.mouse.y - this.smoothMouse.y) * dt * 2.5;
    this.smokeUniforms.uMouse.value.copy(this.smoothMouse);

    this.smokeUniforms.uAccent.value.lerp(this.targetColor, dt * 3.8);
    this.emberUniforms.uColor.value.lerp(this.targetColor, dt * 2.2);
    this.emberUniforms.uTime.value = this.elapsed;

    this.camera.position.x = this.smoothMouse.x * 18;
    this.camera.position.y = -this.smoothMouse.y * 12;
    this.camera.lookAt(0, 0, 0);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    disposeSceneResources(this.scene);
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
