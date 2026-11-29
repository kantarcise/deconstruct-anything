import * as THREE from 'three';
import { CampaignDimension, DimensionId } from '../types/campaign';
import { getTerrainHeight } from './terrain';

export interface LightingProfile {
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiIntensity: number;
  rimIntensity: number;
  /** 0 = rising sparks/lanterns, 1 = falling snow/mist, 2 = orbital stardust, 3 = gentle breeze drift */
  particleMode: number;
}

export function getLightingProfile(id: DimensionId): LightingProfile {
  switch (id) {
    case 'intimate-relationships':
      // Candlelit rose-gold dusk
      return {
        sunColor: 0xffb7a3,
        sunIntensity: 1.45,
        sunPos: [-16, 18, 16],
        hemiSky: 0xfde2e4,
        hemiIntensity: 0.85,
        rimIntensity: 4.2,
        particleMode: 0,
      };
    case 'family-interaction':
      // Golden afternoon orchard sun
      return {
        sunColor: 0xffe4a8,
        sunIntensity: 1.85,
        sunPos: [18, 24, 14],
        hemiSky: 0xfef3c7,
        hemiIntensity: 0.98,
        rimIntensity: 3.0,
        particleMode: 3,
      };
    case 'friendships':
      // Warm coral harbor sunset
      return {
        sunColor: 0xffa88a,
        sunIntensity: 1.7,
        sunPos: [-18, 15, -14],
        hemiSky: 0xffedd5,
        hemiIntensity: 0.92,
        rimIntensity: 3.8,
        particleMode: 0,
      };
    case 'job-career':
      // Crisp industrial forge skylight
      return {
        sunColor: 0xe0f2fe,
        sunIntensity: 1.75,
        sunPos: [16, 30, 12],
        hemiSky: 0xbae6fd,
        hemiIntensity: 0.82,
        rimIntensity: 4.0,
        particleMode: 0,
      };
    case 'education-creative':
      // Starry midnight moonlight
      return {
        sunColor: 0xc4b5fd,
        sunIntensity: 1.25,
        sunPos: [-14, 28, -16],
        hemiSky: 0xddd6fe,
        hemiIntensity: 0.72,
        rimIntensity: 4.8,
        particleMode: 2,
      };
    case 'self-care':
      // Crisp alpine morning sunlight
      return {
        sunColor: 0xf0fdfa,
        sunIntensity: 1.8,
        sunPos: [14, 26, 18],
        hemiSky: 0xccfbf1,
        hemiIntensity: 1.05,
        rimIntensity: 2.8,
        particleMode: 1,
      };
    case 'civic-responsibility':
      // Bright marble coastal afternoon
      return {
        sunColor: 0xfffbeb,
        sunIntensity: 1.9,
        sunPos: [20, 28, 16],
        hemiSky: 0xdbeafe,
        hemiIntensity: 0.95,
        rimIntensity: 3.4,
        particleMode: 3,
      };
    case 'regulating-temptations':
      // Stormy obsidian twilight
      return {
        sunColor: 0xfca5a5,
        sunIntensity: 1.2,
        sunPos: [-16, 22, 12],
        hemiSky: 0x94a3b8,
        hemiIntensity: 0.65,
        rimIntensity: 5.0,
        particleMode: 0,
      };
  }
}

export function buildCustomAvatar(dimension: CampaignDimension): THREE.Group {
  const { id, theme } = dimension;
  const g = new THREE.Group();

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.accent),
    emissive: new THREE.Color(theme.accent),
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  const secMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.accentSecondary),
    emissive: new THREE.Color(theme.accentSecondary),
    emissiveIntensity: 0.5,
    roughness: 0.3,
    metalness: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.4 });

  if (id === 'intimate-relationships') {
    // Floating warm sky lantern
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.72, 8), accentMat);
    body.position.y = 1.05;
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.22, 8), secMat);
    cap.position.y = 1.5;
    g.add(body, cap);
  } else if (id === 'family-interaction') {
    // Warm hearth torch-lantern
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.75, 6), darkMat);
    base.position.y = 0.4;
    base.castShadow = true;
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), secMat);
    flame.position.y = 1.1;
    g.add(base, flame);
  } else if (id === 'friendships') {
    // Tiny glowing sailboat
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.22, 0.24, 6), darkMat);
    hull.position.y = 0.22;
    hull.castShadow = true;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), secMat);
    mast.position.y = 0.9;
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.98, 3), accentMat);
    sail.position.set(0.1, 0.95, 0);
    sail.castShadow = true;
    g.add(hull, mast, sail);
  } else if (id === 'job-career') {
    // Golden surveyor's compass beacon
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 24), secMat);
    ring.position.y = 1.45;
    ring.castShadow = true;
    const needle = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), accentMat);
    needle.scale.set(0.55, 1.45, 0.55);
    needle.position.y = 1.45;
    g.add(ring, needle);
  } else if (id === 'education-creative') {
    // Orbiting celestial astrolabe orb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), secMat);
    orb.position.y = 1.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 8, 24), accentMat);
    ring.position.y = 1.6;
    ring.rotation.x = Math.PI / 3;
    g.add(orb, ring);
  } else if (id === 'self-care') {
    // Calm floating lotus / breath orb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 12), accentMat);
    orb.position.y = 1.45;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 24), secMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 1.2;
    g.add(orb, halo);
  } else if (id === 'civic-responsibility') {
    // Harbor beacon standard
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.5, 8), darkMat);
    pole.position.y = 0.75;
    pole.castShadow = true;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), secMat);
    beacon.position.y = 1.6;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.36), accentMat);
    banner.material.side = THREE.DoubleSide;
    banner.position.set(0.35, 1.22, 0);
    g.add(pole, beacon, banner);
  } else {
    // Regulating Temptations: Disciplined shield-ward sentinel
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.95, 6), darkMat);
    pillar.position.y = 0.5;
    pillar.castShadow = true;
    const shield = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), secMat);
    shield.scale.set(1, 1.25, 0.45);
    shield.position.y = 1.25;
    shield.castShadow = true;
    const wardRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 8, 20), accentMat);
    wardRing.rotation.x = Math.PI / 2;
    wardRing.position.y = 1.45;
    g.add(pillar, shield, wardRing);
  }

  const light = new THREE.PointLight(new THREE.Color(theme.accentSecondary), 2.5, 9.5);
  light.position.y = 1.35;
  g.add(light);

  return g;
}

export interface WorldEvolutionHandle {
  update: (time: number, dt: number, progress: number, reducedMotion: boolean) => void;
}

/**
 * Builds dimension-specific 3D environmental storytelling elements that visibly
 * transform / heal / assemble as the user answers questions (progress 0 -> 1).
 */
export function buildWorldEvolution(
  dimension: CampaignDimension,
  scene: THREE.Scene
): WorldEvolutionHandle {
  const { id, theme } = dimension;
  const accentColor = new THREE.Color(theme.accent);
  const secColor = new THREE.Color(theme.accentSecondary);

  if (id === 'intimate-relationships') {
    // A 5-plank glowing stone bridge spanning the central Twin Shores channel
    // positioned strictly above terrain height and clear of Tidewatch Point
    const planks: { mesh: THREE.Mesh; targetY: number }[] = [];
    const plankGeo = new THREE.BoxGeometry(1.05, 0.22, 1.45);
    const plankMat = new THREE.MeshStandardMaterial({
      color: secColor,
      emissive: accentColor,
      emissiveIntensity: 0.38,
      roughness: 0.4,
      metalness: 0.3,
    });

    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(plankGeo, plankMat);
      const x = -5.6 + i * 1.18;
      const z = -0.6 + i * 0.25;
      const groundY = getTerrainHeight(theme.terrainStyle, x, z);
      const archY = Math.max(groundY + 0.34, 1.25 + Math.sin((i / 4) * Math.PI) * 0.45);
      m.position.set(x, -1.2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      planks.push({ mesh: m, targetY: archY });
    }

    return {
      update: (_t, dt, progress) => {
        const builtCount = Math.round(progress * 5);
        planks.forEach((p, idx) => {
          const desiredY = idx < builtCount ? p.targetY : -0.9;
          p.mesh.position.y += (desiredY - p.mesh.position.y) * dt * 3.5;
          p.mesh.visible = p.mesh.position.y > -0.75;
        });
      },
    };
  }

  if (id === 'family-interaction') {
    // Golden orchard blossom lanterns around the central homestead that bloom as progress grows
    const blooms: { mesh: THREE.Mesh; baseScale: number }[] = [];
    const bloomMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const geo = new THREE.DodecahedronGeometry(0.32);

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const x = Math.cos(ang) * 4.2;
      const z = Math.sin(ang) * 4.2;
      const y = getTerrainHeight(theme.terrainStyle, x, z) + 0.9;
      const m = new THREE.Mesh(geo, bloomMat);
      m.position.set(x, y, z);
      m.scale.setScalar(0.01);
      scene.add(m);
      blooms.push({ mesh: m, baseScale: 0.8 + (i % 2) * 0.3 });
    }

    return {
      update: (t, dt, progress, reducedMotion) => {
        blooms.forEach((b, i) => {
          const unlocked = progress >= (i + 1) / 6;
          const target = unlocked
            ? b.baseScale * (reducedMotion ? 1 : 1 + Math.sin(t * 2 + i) * 0.1)
            : 0.01;
          const cur = b.mesh.scale.x + (target - b.mesh.scale.x) * dt * 3.5;
          b.mesh.scale.setScalar(cur);
          b.mesh.visible = cur > 0.05;
        });
      },
    };
  }

  if (id === 'friendships') {
    // 4 small glowing sailboats gliding gently around the archipelago harbor
    const boats: { group: THREE.Group; radius: number; speed: number; phase: number }[] = [];
    const hullGeo = new THREE.CylinderGeometry(0.28, 0.18, 0.16, 6);
    const sailGeo = new THREE.ConeGeometry(0.28, 0.72, 3);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const sailMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.45,
    });

    for (let i = 0; i < 4; i++) {
      const bg = new THREE.Group();
      const hull = new THREE.Mesh(hullGeo, hullMat);
      const sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.y = 0.44;
      bg.add(hull, sail);
      scene.add(bg);
      boats.push({
        group: bg,
        radius: 13.8 + i * 1.15,
        speed: (i % 2 === 0 ? 1 : -1) * (0.12 + i * 0.025),
        phase: (i * Math.PI) / 2,
      });
    }

    return {
      update: (t, _dt, progress, reducedMotion) => {
        const activeBoats = Math.max(1, Math.round(progress * boats.length));
        boats.forEach((b, idx) => {
          b.group.visible = idx < activeBoats;
          const ang = b.phase + (reducedMotion ? 0 : t * b.speed);
          b.group.position.set(
            Math.cos(ang) * b.radius,
            0.34 + (reducedMotion ? 0 : Math.sin(t * 2.5 + idx) * 0.05),
            Math.sin(ang) * b.radius
          );
          b.group.rotation.y = -ang;
        });
      },
    };
  }

  if (id === 'job-career') {
    // 3D bronze mechanical gears embedded on the forge slopes that spin faster with momentum
    const gears: { mesh: THREE.Mesh; dir: number }[] = [];
    const gearMat = new THREE.MeshStandardMaterial({
      color: secColor,
      emissive: secColor,
      emissiveIntensity: 0.25,
      metalness: 0.75,
      roughness: 0.35,
    });
    const gearSpots: [number, number, number][] = [
      [-6.5, -2.5, 1.35],
      [5.5, 4.5, 1.6],
      [1.2, -7.2, 1.2],
    ];

    gearSpots.forEach(([x, z, r], idx) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 6, 10), gearMat);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, getTerrainHeight(theme.terrainStyle, x, z) + 0.62, z);
      m.castShadow = true;
      scene.add(m);
      gears.push({ mesh: m, dir: idx % 2 === 0 ? 1 : -1 });
    });

    return {
      update: (_t, dt, progress, reducedMotion) => {
        const speed = reducedMotion ? 0 : 0.35 + progress * 1.4;
        gears.forEach((g) => {
          g.mesh.rotation.z += dt * speed * g.dir;
        });
      },
    };
  }

  if (id === 'education-creative') {
    // Suspended 3D constellation star-lines floating in the midnight sky above the observatory
    const starCoords: [number, number, number][] = [
      [-7, 6.2, -5],
      [-2, 7.1, -6],
      [4, 6.6, -4],
      [7, 5.8, 2],
      [2, 7.4, 5],
      [-5, 6.4, 4],
    ];
    const lineMat = new THREE.LineBasicMaterial({
      color: secColor,
      transparent: true,
      opacity: 0.25,
    });
    const pts = starCoords.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    pts.push(pts[0].clone());
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
    scene.add(line);

    const starMat = new THREE.MeshBasicMaterial({ color: secColor });
    const starGeo = new THREE.OctahedronGeometry(0.22);
    const stars = starCoords.map(([x, y, z]) => {
      const s = new THREE.Mesh(starGeo, starMat);
      s.position.set(x, y, z);
      scene.add(s);
      return s;
    });

    return {
      update: (t, _dt, progress, reducedMotion) => {
        lineMat.opacity = 0.12 + progress * 0.65;
        stars.forEach((s, i) => {
          const pulse = reducedMotion ? 1 : 0.85 + Math.sin(t * 2.5 + i) * 0.25;
          s.scale.setScalar(pulse * (0.6 + progress * 0.6));
        });
      },
    };
  }

  if (id === 'self-care') {
    // Serene concentric expanding breath-ripples on the central alpine mirror lake
    const ripples: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
    const ringGeo = new THREE.RingGeometry(0.9, 1.05, 36);
    ringGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: secColor,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(ringGeo, mat);
      m.position.set(0, 0.32, 0);
      scene.add(m);
      ripples.push({ mesh: m, mat, phase: i / 3 });
    }

    return {
      update: (t, _dt, progress, reducedMotion) => {
        ripples.forEach((r) => {
          const cycle = reducedMotion ? 0.45 : (t * 0.22 + r.phase) % 1;
          // Stay strictly within the central alpine mirror lake shoreline (r <= 2.55)
          const scale = 0.6 + cycle * (1.7 + progress * 0.25);
          r.mesh.scale.set(scale, 1, scale);
          r.mat.opacity = Math.sin(cycle * Math.PI) * (0.3 + progress * 0.28);
        });
      },
    };
  }

  if (id === 'civic-responsibility') {
    // 5 coastal harbor beacons along the shoreline that ignite sequentially as you clear territories
    const lamps: THREE.MeshStandardMaterial[] = [];
    const postGeo = new THREE.CylinderGeometry(0.08, 0.11, 1.2, 6);
    const bulbGeo = new THREE.SphereGeometry(0.22, 10, 10);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const spots: [number, number][] = [
      [-11.5, 1.5],
      [-7.5, 10.5],
      [-1.5, 9.8],
      [9.5, 4.5],
      [10.2, -3.2],
    ];

    spots.forEach(([x, z]) => {
      const y = getTerrainHeight(theme.terrainStyle, x, z);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, y + 0.6, z);
      post.castShadow = true;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: secColor,
        emissive: secColor,
        emissiveIntensity: 0.1,
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, y + 1.3, z);
      scene.add(post, bulb);
      lamps.push(bulbMat);
    });

    return {
      update: (_t, dt, progress) => {
        const litCount = Math.round(progress * lamps.length);
        lamps.forEach((mat, idx) => {
          const target = idx < litCount ? 1.4 : 0.08;
          mat.emissiveIntensity += (target - mat.emissiveIntensity) * dt * 3;
        });
      },
    };
  }

  // Regulating Temptations: Crimson siren hazard rings in the water dim & shrink
  // while disciplined cyan fortress shield walls rise as you answer!
  const sirens: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  const sirenGeo = new THREE.RingGeometry(1.1, 1.45, 28);
  sirenGeo.rotateX(-Math.PI / 2);
  const sirenSpots: [number, number][] = [
    [-7.5, -4.5],
    [6.5, 5.5],
    [-4.5, 8.2],
  ];

  sirenSpots.forEach(([x, z]) => {
    const mat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const m = new THREE.Mesh(sirenGeo, mat);
    // Sit visibly above the actual terrain surface rather than buried underground
    m.position.set(x, getTerrainHeight(theme.terrainStyle, x, z) + 0.16, z);
    m.renderOrder = 2;
    scene.add(m);
    sirens.push({ mesh: m, mat });
  });

  const shieldMat = new THREE.MeshStandardMaterial({
    color: secColor,
    emissive: secColor,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const summitX = dimension.summitPos[0] * 34 * 0.42;
  const summitZ = dimension.summitPos[1] * 34 * 0.42;
  const summitGroundY = getTerrainHeight(theme.terrainStyle, summitX, summitZ);
  const shieldRing = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 1.15, 8, 1, true), shieldMat);
  shieldRing.position.set(summitX, -1.5, summitZ);
  shieldRing.renderOrder = 3;
  scene.add(shieldRing);

  return {
    update: (t, dt, progress, reducedMotion) => {
      const calm = 1 - progress * 0.85;
      sirens.forEach((s, i) => {
        const pulse = reducedMotion ? 1 : 1 + Math.sin(t * 3.5 + i) * 0.16 * calm;
        s.mesh.scale.setScalar(pulse * (0.45 + calm * 0.7));
        s.mat.opacity = 0.58 * calm;
      });
      const targetShieldY = progress > 0.2 ? summitGroundY + 0.65 + progress * 0.35 : -1.5;
      shieldRing.position.y += (targetShieldY - shieldRing.position.y) * dt * 2.8;
      shieldRing.visible = shieldRing.position.y > -0.8;
    },
  };
}
