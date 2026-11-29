import * as THREE from 'three';
import { CampaignDimension } from '../types/campaign';
import { disposeSceneResources } from './dispose';
import {
  buildCustomAvatar,
  buildWorldEvolution,
  getLightingProfile,
  WorldEvolutionHandle,
} from './dimensionWorlds';
import {
  createCampaignMapTextures,
  createNodeLabelSprite,
  NodeLabelHandle,
} from './mapTextures';
import { getTerrainHeight, MAP_SIZE } from './terrain';

const WATER_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec3 vWorldPos;
  varying vec2 vUv;

  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uAccentColor;
  uniform vec3 uBgColor;

  void main() {
    vec2 p = vWorldPos.xz * 0.28;
    float w1 = sin(p.x * 2.2 + uTime * 1.1) * cos(p.y * 1.9 - uTime * 0.85);
    float w2 = sin((p.x + p.y) * 3.1 - uTime * 1.4) * 0.5;
    float ripple = (w1 + w2) * 0.5 + 0.5;

    float shimmer = smoothstep(0.76, 0.98, ripple);
    vec3 col = mix(uDeepColor * 0.82, uDeepColor * 1.18, ripple);
    col += uAccentColor * shimmer * 0.16;

    // Fade outer water seamlessly into scene background to eliminate horizon seam
    float edgeFade = smoothstep(40.0, 16.0, length(vWorldPos.xz));
    col = mix(uBgColor, col, edgeFade);

    gl_FragColor = vec4(col, 0.95);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FOG_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FOG_FRAG = /* glsl */ `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  varying vec3 vWorldPos;

  uniform float uTime;
  uniform vec3 uFogColor;
  uniform vec3 uAccentColor;
  uniform vec4 uRevealed[6]; // x, z, radius, active (0..1)
  uniform float uGlobalClear;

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
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.3, 4.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float n = fbm(xz * 0.15 + vec2(uTime * 0.08, -uTime * 0.06));
    float n2 = fbm(xz * 0.28 - vec2(uTime * 0.05, uTime * 0.07));
    float cloud = smoothstep(0.2, 0.85, n * 0.65 + n2 * 0.35);

    // Compute how strongly this world coordinate is revealed by unlocked territories
    float clearFactor = uGlobalClear;
    for (int i = 0; i < 6; i++) {
      vec4 node = uRevealed[i];
      if (node.w > 0.01) {
        float d = length(xz - node.xy) + (n - 0.5) * 3.4;
        float reveal = (1.0 - smoothstep(node.z * 0.62, node.z * 1.18, d)) * node.w;
        clearFactor = max(clearFactor, reveal);
      }
    }

    // Soft outer border fade
    float inMap = 1.0 - smoothstep(14.5, 19.5, max(abs(xz.x), abs(xz.y)));
    float alpha = (1.0 - clamp(clearFactor, 0.0, 1.0)) * (0.58 + 0.36 * cloud) * inMap;
    if (alpha < 0.015) discard;

    // Subtle glowing rim where fog meets revealed land
    float rim = smoothstep(0.15, 0.55, clearFactor) * (1.0 - smoothstep(0.55, 0.95, clearFactor));
    vec3 col = mix(uFogColor * 0.85, uFogColor * 1.35, cloud);
    col += uAccentColor * rim * 0.22;

    gl_FragColor = vec4(col, alpha);
  }
`;

const PARTICLE_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMode; // 0 = rise, 1 = snow fall, 2 = orbit stardust, 3 = breeze drift
  varying float vAlpha;

  void main() {
    vec3 p = position;
    if (uMode < 0.5) {
      float y = mod(p.y + uTime * aSpeed, 7.2) + 0.6;
      p.y = y;
      p.x += sin(uTime * 0.6 + aPhase) * 0.4;
      vAlpha = smoothstep(0.6, 1.8, y) * (1.0 - smoothstep(5.6, 7.8, y));
    } else if (uMode < 1.5) {
      float y = 7.8 - mod(p.y + uTime * aSpeed * 0.85, 7.2);
      p.y = y;
      p.x += sin(uTime * 0.45 + aPhase) * 0.65;
      p.z += cos(uTime * 0.35 + aPhase) * 0.45;
      vAlpha = smoothstep(0.6, 1.8, y) * (1.0 - smoothstep(6.2, 7.8, y));
    } else if (uMode < 2.5) {
      float r = max(2.5, length(p.xz));
      float ang = atan(p.z, p.x) + uTime * (0.08 + aSpeed * 0.08);
      p.x = cos(ang) * r;
      p.z = sin(ang) * r;
      p.y = 2.6 + mod(p.y, 4.8) + sin(uTime * 0.9 + aPhase) * 0.25;
      vAlpha = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase);
    } else {
      p.x = mod(p.x + uTime * aSpeed * 1.4 + 17.0, 34.0) - 17.0;
      p.y = 1.4 + mod(p.y, 4.8) + sin(uTime * 0.7 + aPhase) * 0.35;
      vAlpha = 0.65;
    }

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = 16.0 * uPixelRatio * (10.0 / max(8.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  precision mediump float;
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.0);
    gl_FragColor = vec4(uColor, glow * vAlpha * 0.8);
  }
`;

interface NodeVisual {
  index: number;
  isSummit: boolean;
  position: THREE.Vector3;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  labelHandle: NodeLabelHandle;
  revealStrength: number;
}

export interface CampaignSceneCallbacks {
  onNodeClick: (nodeIndex: number) => void;
}

export class CampaignMapScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private nodes: NodeVisual[] = [];
  private hitTargets: THREE.Object3D[] = [];
  private trailSegments: { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial }[] = [];
  private pathPoints: THREE.Vector3[] = [];

  private scoutGroup: THREE.Group;
  private scoutFrom = new THREE.Vector3();
  private scoutTo = new THREE.Vector3();
  private scoutProgress = 1;

  private waterUniforms: {
    uTime: { value: number };
    uDeepColor: { value: THREE.Color };
    uAccentColor: { value: THREE.Color };
    uBgColor: { value: THREE.Color };
  };
  private fogUniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
    uAccentColor: { value: THREE.Color };
    uRevealed: { value: THREE.Vector4[] };
    uGlobalClear: { value: number };
  };
  private particleUniforms: {
    uTime: { value: number };
    uPixelRatio: { value: number };
    uMode: { value: number };
    uColor: { value: THREE.Color };
  };
  private worldEvolution: WorldEvolutionHandle;
  private rotatingProps: THREE.Object3D[] = [];

  // Camera orbit/pan state
  private focusAnchor = new THREE.Vector3(0, 0, 0);
  private currentLookAt = new THREE.Vector3(0, 0, 0);
  private orbitYaw = -0.35;
  private orbitPitch = 0.72;
  private orbitDist = 23;
  private targetOrbitDist = 23;

  // Multi-pointer / touch pinch-zoom state
  private activePointers = new Map<number, { x: number; y: number }>();
  private primaryPointerId: number | null = null;
  private didPinch = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointer = { x: 0, y: 0 };
  private lastPinchDist = 0;

  // State
  private unlockedCount = 1;
  private activeIndex = 0;
  private allCompleted = false;
  private reducedMotion: boolean;

  private rafId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private paused = false;
  private contextLost = false;
  private disposed = false;

  constructor(
    private container: HTMLElement,
    private dimension: CampaignDimension,
    private callbacks: CampaignSceneCallbacks
  ) {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { theme } = dimension;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(theme.bgDeep);
    this.scene.fog = new THREE.FogExp2(theme.bgDeep, 0.012);

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 200);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Time-of-day lighting profile unique to each dimension
    const lighting = getLightingProfile(dimension.id);
    const hemi = new THREE.HemisphereLight(
      lighting.hemiSky,
      new THREE.Color(theme.bgDeep),
      lighting.hemiIntensity
    );
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(lighting.sunColor, lighting.sunIntensity);
    sun.position.set(...lighting.sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -19;
    sun.shadow.camera.right = 19;
    sun.shadow.camera.top = 19;
    sun.shadow.camera.bottom = -19;
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 68;
    sun.shadow.bias = -0.0006;
    sun.shadow.camera.updateProjectionMatrix();
    this.scene.add(sun);

    const rimLight = new THREE.PointLight(
      new THREE.Color(theme.accent),
      lighting.rimIntensity,
      54,
      1.3
    );
    rimLight.position.set(-12, 12, -10);
    this.scene.add(rimLight);

    // Animated shimmering water plane (depthWrite: false + renderOrder: 1 so additive particles stay bright)
    this.waterUniforms = {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(theme.waterColor) },
      uAccentColor: { value: new THREE.Color(theme.accent) },
      uBgColor: { value: new THREE.Color(theme.bgDeep) },
    };
    const waterGeo = new THREE.PlaneGeometry(MAP_SIZE * 2.6, MAP_SIZE * 2.6);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(
      waterGeo,
      new THREE.ShaderMaterial({
        vertexShader: WATER_VERT,
        fragmentShader: WATER_FRAG,
        uniforms: this.waterUniforms,
        transparent: true,
        depthWrite: false,
      })
    );
    water.position.y = 0.24;
    water.renderOrder = 1;
    this.scene.add(water);

    // Build sculpted 3D campaign terrain with bump map
    this.buildTerrain();

    // Build nodes first so landmarks can avoid overlapping pedestals
    this.buildNodes();

    // Build theme-specific 3D landmarks (automatically spaced away from all nodes)
    this.buildLandmarks();

    // Build world-space FBM Fog of War layer
    this.fogUniforms = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color(theme.fogColor) },
      uAccentColor: { value: new THREE.Color(theme.accent) },
      uRevealed: {
        value: Array.from({ length: 6 }, (_, i) => {
          const p = this.pathPoints[i] ?? new THREE.Vector3();
          return new THREE.Vector4(p.x, p.z, i === 5 ? 7.2 : 5.8, i === 0 ? 1 : 0);
        }),
      },
      uGlobalClear: { value: 0 },
    };
    const fogGeo = new THREE.PlaneGeometry(MAP_SIZE * 1.15, MAP_SIZE * 1.15, 24, 24);
    fogGeo.rotateX(-Math.PI / 2);
    const fogPlane = new THREE.Mesh(
      fogGeo,
      new THREE.ShaderMaterial({
        vertexShader: FOG_VERT,
        fragmentShader: FOG_FRAG,
        uniforms: this.fogUniforms,
        transparent: true,
        depthWrite: false,
      })
    );
    fogPlane.position.y = 2.65;
    fogPlane.renderOrder = 5;
    this.scene.add(fogPlane);

    // Build terrain-hugging campaign roads
    this.buildTrails();

    // Build bespoke dimension-specific marching avatar
    this.scoutGroup = buildCustomAvatar(this.dimension);
    this.scene.add(this.scoutGroup);
    if (this.pathPoints.length > 0) {
      this.scoutFrom.copy(this.pathPoints[0]);
      this.scoutTo.copy(this.pathPoints[0]);
      this.scoutGroup.position.copy(this.pathPoints[0]);
      this.focusAnchor.copy(this.pathPoints[0]);
      this.currentLookAt.copy(this.computeHudOffsetTarget(this.pathPoints[0]));
    }

    // Build living world-evolution 3D elements that transform as questions are answered
    this.worldEvolution = buildWorldEvolution(this.dimension, this.scene);

    // Build GPU-driven circular ambient particles with dimension-specific physics
    this.particleUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uMode: { value: lighting.particleMode },
      uColor: { value: new THREE.Color(theme.particleColor) },
    };
    this.buildParticles();

    // Redraw 3D sprite labels once web fonts finish loading so Cinzel never falls back
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!this.disposed) {
          this.nodes.forEach((n) => n.labelHandle.redraw());
        }
      });
    }

    // Events
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('webglcontextlost', this.onContextLost);
    el.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.setProgress(1, 0, false);
    this.lastTimestamp = performance.now();
    this.animate(this.lastTimestamp);
  }

  private mapToWorld(normX: number, normZ: number): THREE.Vector3 {
    const x = normX * (MAP_SIZE * 0.42);
    const z = normZ * (MAP_SIZE * 0.42);
    const y = getTerrainHeight(this.dimension.theme.terrainStyle, x, z);
    return new THREE.Vector3(x, y, z);
  }

  private computeHudOffsetTarget(base: THREE.Vector3): THREE.Vector3 {
    if (this.allCompleted) {
      return base.clone();
    }
    if (window.innerWidth <= 768) {
      // Shift target slightly toward the camera so active 3D node frames cleanly
      // in the upper half of the screen above the bottom mobile HUD card
      const camForward = new THREE.Vector3(Math.sin(this.orbitYaw), 0, Math.cos(this.orbitYaw));
      return base.clone().addScaledVector(camForward, 3.2);
    }
    // Offset along camera's current horizontal right vector so the active node
    // stays clear of the left-hand HUD card regardless of orbit angle
    const camRight = new THREE.Vector3(Math.cos(this.orbitYaw), 0, -Math.sin(this.orbitYaw));
    return base.clone().addScaledVector(camRight, -2.9);
  }

  private buildTerrain() {
    const segments = 96;
    const geo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, segments, segments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getTerrainHeight(this.dimension.theme.terrainStyle, x, z));
    }
    geo.computeVertexNormals();

    const { map, bump } = createCampaignMapTextures(this.dimension);
    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump,
      bumpScale: 0.22,
      roughness: 0.84,
      metalness: 0.06,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Antique gilded frame around the map slab (trimmed at corners to prevent z-fighting)
    const frameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.dimension.theme.accentSecondary),
      roughness: 0.42,
      metalness: 0.68,
    });
    const t = 0.35;
    const half = MAP_SIZE / 2;
    const bars: [number, number, number, number][] = [
      [MAP_SIZE + t, t, 0, half],
      [MAP_SIZE + t, t, 0, -half],
      [t, MAP_SIZE - t, half, 0],
      [t, MAP_SIZE - t, -half, 0],
    ];
    for (const [w, d, x, z] of bars) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, d), frameMat);
      b.position.set(x, 0.25, z);
      b.receiveShadow = true;
      this.scene.add(b);
    }
  }

  private buildLandmarks() {
    const { theme, id } = this.dimension;
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.accent),
      emissive: new THREE.Color(theme.accent),
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme.terrainHigh),
      roughness: 0.85,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.75,
    });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.85 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });

    const seedSpots: [number, number][] = [
      [-0.78, -0.58],
      [-0.55, -0.68],
      [-0.22, -0.52],
      [0.12, -0.64],
      [-0.68, -0.12],
      [0.72, 0.28],
      [0.58, 0.62],
      [-0.14, 0.72],
      [0.24, 0.68],
      [-0.82, 0.14],
    ];

    // Shared geometries hoisted out of loop
    const postGeo = new THREE.CylinderGeometry(0.08, 0.12, 1.3, 6);
    const lanternGeo = new THREE.OctahedronGeometry(0.24);
    const sailGeo = new THREE.ConeGeometry(0.24, 0.75, 3);
    const hullGeo = new THREE.CylinderGeometry(0.26, 0.18, 0.18, 6);

    for (let i = 0; i < seedSpots.length; i++) {
      const [nx, nz] = seedSpots[i];
      const pos = this.mapToWorld(nx, nz);

      // Guarantee zero collision with any territory pedestal or summit across all 8 maps
      const tooCloseToNode = this.pathPoints.some(
        (np) => Math.hypot(np.x - pos.x, np.z - pos.z) < 2.65
      );
      if (tooCloseToNode) continue;

      const prop = new THREE.Group();

      if (pos.y < 0.35) {
        // Spawn aquatic lantern buoy / sailboat instead of skipping water spots
        prop.position.set(pos.x, 0.28, pos.z);
        const hull = new THREE.Mesh(hullGeo, darkMat);
        const sail = new THREE.Mesh(sailGeo, accentMat);
        sail.position.y = 0.45;
        hull.castShadow = true;
        sail.castShadow = true;
        prop.add(hull, sail);
        this.scene.add(prop);
        continue;
      }

      prop.position.copy(pos);

      if (id === 'intimate-relationships') {
        const post = new THREE.Mesh(postGeo, stoneMat);
        post.position.y = 0.65;
        post.castShadow = true;
        const lantern = new THREE.Mesh(lanternGeo, accentMat);
        lantern.position.y = 1.45;
        lantern.castShadow = true;
        prop.add(post, lantern);
      } else if (id === 'family-interaction') {
        if (i % 3 === 0) {
          const house = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.65), stoneMat);
          house.position.y = 0.28;
          house.castShadow = true;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.5, 4), accentMat);
          roof.position.y = 0.78;
          roof.rotation.y = Math.PI / 4;
          roof.castShadow = true;
          prop.add(house, roof);
        } else {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.55, 6), darkMat);
          trunk.position.y = 0.27;
          trunk.castShadow = true;
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45), leafMat);
          crown.position.y = 0.78;
          crown.castShadow = true;
          prop.add(trunk, crown);
        }
      } else if (id === 'friendships') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 12), stoneMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.08;
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 6), accentMat);
        flame.position.y = 0.35;
        flame.castShadow = true;
        prop.add(ring, flame);
      } else if (id === 'job-career') {
        const h = 1.1 + (i % 3) * 0.45;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.55, h, 0.55), darkMat);
        tower.position.y = h / 2;
        tower.castShadow = true;
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.6), accentMat);
        beacon.position.y = h;
        prop.add(tower, beacon);
      } else if (id === 'education-creative') {
        const obelisk = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 5), stoneMat);
        obelisk.position.y = 0.7;
        obelisk.castShadow = true;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 8, 24), accentMat);
        ring.position.y = 2.05;
        this.rotatingProps.push(ring);
        prop.add(obelisk, ring);
      } else if (id === 'self-care') {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.4, 6), darkMat);
        trunk.position.y = 0.2;
        trunk.castShadow = true;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 6), pineMat);
        c1.position.y = 0.72;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.65, 6), pineMat);
        c2.position.y = 1.15;
        c2.castShadow = true;
        prop.add(trunk, c1, c2);
      } else if (id === 'civic-responsibility') {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.35, 10), marbleMat);
        col.position.y = 0.68;
        col.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), accentMat);
        cap.position.y = 1.4;
        prop.add(col, cap);
      } else if (id === 'regulating-temptations') {
        const bastion = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.45, 6), darkMat);
        bastion.position.y = 0.72;
        bastion.castShadow = true;
        const ward = new THREE.Mesh(lanternGeo, accentMat);
        ward.position.y = 1.65;
        this.rotatingProps.push(ward);
        prop.add(bastion, ward);
      }

      this.scene.add(prop);
    }
  }

  private buildHeroSummitStructure(
    coreMat: THREE.MeshStandardMaterial,
    secondaryHex: string
  ): THREE.Group {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.35 });
    const secMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(secondaryHex),
      emissive: new THREE.Color(secondaryHex),
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });

    const id = this.dimension.id;
    if (id === 'civic-responsibility') {
      // Harbor Lighthouse with rotating sweeping beam
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 2.2, 10), stone);
      tower.position.y = 1.1;
      tower.castShadow = true;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), coreMat);
      lamp.position.y = 2.25;
      const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 3.6, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(secondaryHex),
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beamCone.rotation.z = Math.PI / 2;
      beamCone.position.set(1.8, 2.25, 0);
      const spinner = new THREE.Group();
      spinner.add(beamCone);
      this.rotatingProps.push(spinner);
      g.add(tower, lamp, spinner);
    } else if (id === 'education-creative') {
      // Celestial Armillary Observatory
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), stone);
      dome.position.y = 0.55;
      dome.castShadow = true;
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.05, 8, 28), secMat);
      r1.position.y = 2.05;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 24), coreMat);
      r2.position.y = 2.05;
      r2.rotation.x = Math.PI / 3;
      this.rotatingProps.push(r1, r2);
      g.add(dome, r1, r2);
    } else if (id === 'regulating-temptations') {
      // Crenellated Watchtower Bastion
      const keep = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 1.1), stone);
      keep.position.y = 0.95;
      keep.castShadow = true;
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), coreMat);
      crown.position.y = 2.05;
      this.rotatingProps.push(crown);
      g.add(keep, crown);
    } else if (id === 'intimate-relationships') {
      // Twin-Arch Sanctuary
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 8, 20, Math.PI), secMat);
      arch.position.y = 0.6;
      arch.castShadow = true;
      const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), coreMat);
      heart.position.y = 1.15;
      this.rotatingProps.push(heart);
      g.add(arch, heart);
    } else {
      // Sovereign Citadel Spire
      const keep = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 1.35, 6), stone);
      keep.position.y = 0.85;
      keep.castShadow = true;
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.52), coreMat);
      spire.position.y = 1.85;
      this.rotatingProps.push(spire);
      g.add(keep, spire);
    }

    return g;
  }

  private buildNodes() {
    const { theme, questions, summitName, summitPos } = this.dimension;

    const allPoints: { name: string; pos: [number, number]; isSummit: boolean }[] = [
      ...questions.map((q) => ({
        name: q.territoryName,
        pos: q.mapPos,
        isSummit: false,
      })),
      { name: summitName, pos: summitPos, isSummit: true },
    ];

    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.4,
    });
    const hitGeo = new THREE.SphereGeometry(1.45, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const ringGeo = new THREE.RingGeometry(0.84, 1.08, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.08, 0.34, 4.4, 12, 1, true);

    allPoints.forEach((pt, index) => {
      const worldPos = this.mapToWorld(pt.pos[0], pt.pos[1]);
      this.pathPoints.push(worldPos);

      const group = new THREE.Group();
      group.position.copy(worldPos);

      const pedGeo = pt.isSummit
        ? new THREE.CylinderGeometry(0.95, 1.2, 0.55, 8)
        : new THREE.CylinderGeometry(0.55, 0.72, 0.35, 8);
      const pedestal = new THREE.Mesh(pedGeo, pedMat);
      pedestal.position.y = pt.isSummit ? 0.28 : 0.18;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      group.add(pedestal);

      const coreMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.accent),
        emissive: new THREE.Color(theme.accent),
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.35,
      });

      if (pt.isSummit) {
        const hero = this.buildHeroSummitStructure(coreMat, theme.accentSecondary);
        group.add(hero);
      } else {
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.58, 6), coreMat);
        core.position.y = 0.62;
        core.castShadow = true;
        group.add(core);
      }

      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(theme.accentSecondary),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        })
      );
      ring.position.y = pt.isSummit ? 2.55 : 1.45;
      ring.renderOrder = 2;
      ring.visible = index === 0;
      group.add(ring);

      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(theme.accent),
          transparent: true,
          opacity: index === 0 ? 0.34 : 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 2.3;
      beam.renderOrder = 6;
      group.add(beam);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.9;
      hitMesh.userData = { nodeIndex: index };
      group.add(hitMesh);
      this.hitTargets.push(hitMesh);

      const labelHandle = createNodeLabelSprite(
        pt.name,
        pt.isSummit ? theme.accentSecondary : theme.accent,
        pt.isSummit
      );
      labelHandle.sprite.position.y = pt.isSummit ? 3.1 : 2.15;
      labelHandle.sprite.userData = { nodeIndex: index };
      (labelHandle.sprite.material as THREE.SpriteMaterial).opacity = index === 0 ? 1 : 0;
      labelHandle.sprite.visible = index === 0;
      group.add(labelHandle.sprite);
      this.hitTargets.push(labelHandle.sprite);

      if (pt.isSummit) {
        group.visible = false;
      }

      this.scene.add(group);
      this.nodes.push({
        index,
        isSummit: pt.isSummit,
        position: worldPos,
        group,
        hitMesh,
        ring,
        beam,
        coreMat,
        labelHandle,
        revealStrength: index === 0 ? 1 : 0,
      });
    });
  }

  private buildTrails() {
    const { theme } = this.dimension;
    for (let i = 0; i < this.pathPoints.length - 1; i++) {
      const a = this.pathPoints[i];
      const b = this.pathPoints[i + 1];
      const perp = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize();
      const archSign = i % 2 === 0 ? 1 : -1;

      // 12 terrain-hugging sample points so roads never clip ridges
      const pts: THREE.Vector3[] = [];
      const steps = 11;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const p = new THREE.Vector3().lerpVectors(a, b, u);
        p.addScaledVector(perp, Math.sin(u * Math.PI) * 1.15 * archSign);
        p.y = getTerrainHeight(theme.terrainStyle, p.x, p.z) + 0.16;
        pts.push(p);
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.13, 8, false);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme.trailColor),
        emissive: new THREE.Color(theme.trailColor),
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0,
      });

      const mesh = new THREE.Mesh(tubeGeo, mat);
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.trailSegments.push({ mesh, material: mat });
    }
  }

  private buildParticles() {
    const count = this.reducedMotion ? 30 : 85;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * MAP_SIZE;
      positions[i * 3 + 1] = Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * MAP_SIZE;
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 0.25 + Math.random() * 0.45;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERT,
        fragmentShader: PARTICLE_FRAG,
        uniforms: this.particleUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    points.renderOrder = 6;
    this.scene.add(points);
  }

  public setProgress(unlockedCount: number, activeIndex: number, allCompleted: boolean) {
    const prevUnlocked = this.unlockedCount;
    this.unlockedCount = unlockedCount;
    this.activeIndex = activeIndex;
    this.allCompleted = allCompleted;

    const targetNodeIdx = allCompleted
      ? this.nodes.length - 1
      : Math.min(activeIndex, this.nodes.length - 1);

    if (this.pathPoints[targetNodeIdx]) {
      this.scoutFrom.copy(this.scoutGroup.position);
      this.scoutTo.copy(this.pathPoints[targetNodeIdx]);
      this.scoutProgress =
        this.reducedMotion || prevUnlocked === unlockedCount ? 1 : 0;
    }

    if (allCompleted) {
      this.focusAnchor.set(0, 0.8, 0);
      this.targetOrbitDist = 31;
    } else if (this.pathPoints[targetNodeIdx]) {
      this.focusAnchor.copy(this.pathPoints[targetNodeIdx]);
      this.targetOrbitDist = 22.5;
    }
  }

  public nudgeOrbit(dYaw: number, dPitch: number, dZoom = 0) {
    this.orbitYaw += dYaw;
    this.orbitPitch = Math.max(0.38, Math.min(1.22, this.orbitPitch + dPitch));
    if (dZoom !== 0) {
      this.targetOrbitDist = Math.max(14, Math.min(40, this.targetOrbitDist + dZoom));
    }
  }

  private getUnlockedHitIndex(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    for (const h of hits) {
      const idx = h.object.userData.nodeIndex as number | undefined;
      if (idx !== undefined && (idx < this.unlockedCount || this.allCompleted)) {
        return idx;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size === 1) {
      this.primaryPointerId = e.pointerId;
      this.didPinch = false;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointer = { x: e.clientX, y: e.clientY };
    } else if (this.activePointers.size === 2) {
      this.didPinch = true;
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = this.lastPinchDist - dist;
        this.lastPinchDist = dist;
        this.targetOrbitDist = Math.max(14, Math.min(40, this.targetOrbitDist + delta * 0.045));
        return;
      }

      if (e.pointerId === this.primaryPointerId) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        this.orbitYaw -= dx * 0.006;
        this.orbitPitch = Math.max(0.38, Math.min(1.22, this.orbitPitch + dy * 0.005));
      }
      return;
    }

    // Hover cursor feedback over unlocked 3D nodes & labels
    if (e.pointerType === 'mouse' && e.target === this.renderer.domElement) {
      const hovered = this.getUnlockedHitIndex(e.clientX, e.clientY);
      this.renderer.domElement.style.cursor = hovered !== null ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const wasTapCandidate =
      !this.didPinch &&
      e.pointerId === this.primaryPointerId &&
      this.activePointers.size === 1;
    this.activePointers.delete(e.pointerId);

    if (this.activePointers.size === 1) {
      // Seamlessly hand off orbiting to the remaining finger after pinch ends
      const [remId, remPos] = Array.from(this.activePointers.entries())[0];
      this.primaryPointerId = remId;
      this.lastPointer = { ...remPos };
    } else if (this.activePointers.size === 0) {
      this.primaryPointerId = null;
      this.didPinch = false;
    }

    if (wasTapCandidate && e.type === 'pointerup') {
      const moved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (moved < 6) {
        const hitIdx = this.getUnlockedHitIndex(e.clientX, e.clientY);
        if (hitIdx !== null) {
          this.callbacks.onNodeClick(hitIdx);
        }
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.targetOrbitDist = Math.max(
      14,
      Math.min(40, this.targetOrbitDist + e.deltaY * 0.015)
    );
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.particleUniforms.uPixelRatio.value = dpr;
  };

  private onVisibilityChange = () => {
    this.paused = document.hidden;
    if (!this.paused && !this.disposed && !this.contextLost) {
      this.lastTimestamp = performance.now();
      this.rafId = requestAnimationFrame(this.animate);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.rafId);
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.animate);
  };

  private animate = (now: number) => {
    if (this.disposed || this.paused || this.contextLost) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, Math.max(0, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    const motionScale = this.reducedMotion ? 0.15 : 1.0;
    this.elapsed += dt * motionScale;
    const t = this.elapsed;

    this.waterUniforms.uTime.value = t;
    this.fogUniforms.uTime.value = t;
    this.particleUniforms.uTime.value = t;

    const targetGlobalClear = this.allCompleted ? 1.0 : 0.0;
    this.fogUniforms.uGlobalClear.value +=
      (targetGlobalClear - this.fogUniforms.uGlobalClear.value) * dt * 2.2;

    for (const p of this.rotatingProps) {
      p.rotation.y += dt * 0.75 * motionScale;
    }

    const totalSteps = Math.max(1, this.dimension.questions.length);
    const completionRatio = this.allCompleted
      ? 1
      : Math.max(0, (this.unlockedCount - 1) / totalSteps);
    this.worldEvolution.update(t, dt, completionRatio, this.reducedMotion);

    // Scout march animation
    if (this.scoutProgress < 1) {
      this.scoutProgress = Math.min(1, this.scoutProgress + dt * 1.15);
      const eased = 1 - Math.pow(1 - this.scoutProgress, 3);
      this.scoutGroup.position.lerpVectors(this.scoutFrom, this.scoutTo, eased);
      this.scoutGroup.position.y += Math.sin(eased * Math.PI) * 0.9;
    } else {
      this.scoutGroup.position.y =
        this.scoutTo.y + (this.reducedMotion ? 0 : Math.sin(t * 2.8) * 0.1);
    }
    this.scoutGroup.rotation.y = this.reducedMotion ? 0 : Math.sin(t * 1.5) * 0.25;

    // Update node visuals & world-space Fog of War reveal uniforms
    this.nodes.forEach((node, idx) => {
      const isUnlocked = this.allCompleted || idx < this.unlockedCount;
      const isActive = !this.allCompleted && idx === this.activeIndex;
      const isSummitUnlocked = node.isSummit && this.allCompleted;

      if (node.isSummit) {
        node.group.visible = isSummitUnlocked;
      }

      const targetReveal = isUnlocked ? 1.0 : 0.0;
      node.revealStrength += (targetReveal - node.revealStrength) * dt * 2.4;
      if (this.fogUniforms.uRevealed.value[idx]) {
        this.fogUniforms.uRevealed.value[idx].w = node.revealStrength;
      }

      const labelMat = node.labelHandle.sprite.material as THREE.SpriteMaterial;
      const targetLabelOp = isUnlocked ? 1 : 0.0;
      labelMat.opacity += (targetLabelOp - labelMat.opacity) * dt * 4;
      node.labelHandle.sprite.visible = labelMat.opacity > 0.04;

      node.ring.visible = isActive || isSummitUnlocked;
      if (node.ring.visible) {
        const s = this.reducedMotion ? 1.05 : 1 + Math.sin(t * 4.2) * 0.16;
        node.ring.scale.set(s, s, 1);
      }

      const beamMat = node.beam.material as THREE.MeshBasicMaterial;
      const targetBeam = isActive || isSummitUnlocked ? 0.36 : isUnlocked ? 0.11 : 0;
      beamMat.opacity += (targetBeam - beamMat.opacity) * dt * 3.5;

      node.coreMat.emissiveIntensity =
        isActive || isSummitUnlocked
          ? 0.95 + (this.reducedMotion ? 0 : Math.sin(t * 4) * 0.25)
          : isUnlocked
          ? 0.45
          : 0.05;
    });

    // Progressive trail reveal
    this.trailSegments.forEach((seg, idx) => {
      const revealed = this.allCompleted || idx < this.unlockedCount - 1;
      const targetOp = revealed ? 0.95 : 0;
      seg.material.opacity += (targetOp - seg.material.opacity) * dt * 2.6;
      seg.mesh.visible = seg.material.opacity > 0.02;
    });

    // Smooth camera orbit & camera-relative HUD offset interpolation
    const desiredLookAt = this.computeHudOffsetTarget(this.focusAnchor);
    this.currentLookAt.lerp(desiredLookAt, dt * 3.4);
    this.orbitDist += (this.targetOrbitDist - this.orbitDist) * dt * 3.4;

    const camX =
      this.currentLookAt.x +
      Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
    const camY =
      this.currentLookAt.y + Math.sin(this.orbitPitch) * this.orbitDist;
    const camZ =
      this.currentLookAt.z +
      Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.currentLookAt);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('wheel', this.onWheel);
    el.removeEventListener('webglcontextlost', this.onContextLost);
    el.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    disposeSceneResources(this.scene);
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
