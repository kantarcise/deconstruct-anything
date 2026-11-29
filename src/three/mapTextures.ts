import * as THREE from 'three';
import { CampaignDimension, DimensionId } from '../types/campaign';
import { getTerrainHeight, MAP_SIZE } from './terrain';

// Cache deterministic CPU-side canvases per dimension so repeat visits are instant
const mapCanvasCache = new Map<DimensionId, HTMLCanvasElement>();
const bumpCanvasCache = new Map<DimensionId, HTMLCanvasElement>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.38;
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? r * 1.15 : r * 0.72;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
    ctx.stroke();
  }

  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.16, 0);
    ctx.lineTo(0, r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawThemeMotifs(
  ctx: CanvasRenderingContext2D,
  id: DimensionId,
  accent: string,
  secondary: string
) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;

  if (id === 'intimate-relationships') {
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 2.5;
    const spots = [
      [260, 280],
      [760, 320],
      [480, 740],
      [790, 740],
    ];
    for (const [x, y] of spots) {
      ctx.beginPath();
      ctx.arc(x - 16, y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 16, y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = secondary;
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(512, 512, 160 + i * 75, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  } else if (id === 'family-interaction') {
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 2;
    for (let r = 120; r <= 440; r += 64) {
      ctx.beginPath();
      ctx.ellipse(512, 512, r * 1.15, r * 0.82, 0.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    const trees = [
      [230, 260],
      [760, 250],
      [280, 770],
      [730, 760],
    ];
    ctx.strokeStyle = secondary;
    for (const [x, y] of trees) {
      ctx.beginPath();
      ctx.moveTo(x, y + 26);
      ctx.lineTo(x, y - 16);
      ctx.moveTo(x, y);
      ctx.lineTo(x - 16, y - 14);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 16, y - 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y - 18, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (id === 'friendships') {
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(140, 680);
    ctx.bezierCurveTo(340, 420, 620, 620, 860, 240);
    ctx.stroke();
    ctx.setLineDash([]);

    const camps = [
      [250, 320],
      [750, 360],
      [512, 740],
      [340, 690],
    ];
    for (const [x, y] of camps) {
      ctx.strokeStyle = secondary;
      ctx.beginPath();
      ctx.arc(x, y, 28, 0, Math.PI * 2);
      ctx.stroke();
      for (let a = 0; a < 8; a++) {
        const ang = (a * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(ang) * 32, y + Math.sin(ang) * 32);
        ctx.lineTo(x + Math.cos(ang) * 42, y + Math.sin(ang) * 42);
        ctx.stroke();
      }
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(x, y - 2, 13, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
  } else if (id === 'job-career') {
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 1024; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(1024, i);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = secondary;
    const gears = [
      [260, 290, 38],
      [322, 332, 24],
      [770, 720, 44],
    ];
    for (const [x, y, r] of gears) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      for (let t = 0; t < 10; t++) {
        const a = (t * Math.PI * 2) / 10;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        ctx.lineTo(x + Math.cos(a) * (r + 9), y + Math.sin(a) * (r + 9));
        ctx.stroke();
      }
    }
  } else if (id === 'education-creative') {
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.8;
    const stars = [
      [180, 220],
      [290, 170],
      [390, 260],
      [310, 340],
      [710, 210],
      [820, 290],
      [760, 390],
      [240, 760],
      [360, 810],
      [440, 720],
    ];
    ctx.strokeStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(180, 220);
    ctx.lineTo(290, 170);
    ctx.lineTo(390, 260);
    ctx.lineTo(310, 340);
    ctx.closePath();
    ctx.moveTo(710, 210);
    ctx.lineTo(820, 290);
    ctx.lineTo(760, 390);
    ctx.moveTo(240, 760);
    ctx.lineTo(360, 810);
    ctx.lineTo(440, 720);
    ctx.stroke();

    for (const [sx, sy] of stars) {
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(512, 512, 260, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(512, 512, 340, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'self-care') {
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 2.2;
    for (let row = 180; row <= 860; row += 130) {
      ctx.beginPath();
      for (let x = 80; x <= 940; x += 12) {
        const y = row + Math.sin(x * 0.018 + row) * 24;
        if (x === 80) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = secondary;
    for (let r = 60; r <= 220; r += 40) {
      ctx.beginPath();
      ctx.arc(512, 512, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (id === 'civic-responsibility') {
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 2;
    ctx.strokeStyle = secondary;
    for (let a = 0; a < 12; a++) {
      const ang = (a * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.moveTo(780, 240);
      ctx.lineTo(780 + Math.cos(ang) * 190, 240 + Math.sin(ang) * 190);
      ctx.stroke();
    }
    ctx.strokeStyle = accent;
    for (let r = 90; r <= 310; r += 55) {
      ctx.beginPath();
      ctx.arc(460, 560, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (id === 'regulating-temptations') {
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 2.5;
    const hazards = [
      [240, 280],
      [760, 740],
      [290, 770],
    ];
    for (const [x, y] of hazards) {
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(x, y, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 24, y - 24);
      ctx.lineTo(x + 24, y + 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 14);
      ctx.lineTo(x + 12, y - 14);
      ctx.lineTo(x - 12, y + 14);
      ctx.lineTo(x + 12, y + 14);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.strokeStyle = secondary;
    ctx.globalAlpha = 0.28;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(512, 512, 320, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(740, 210);
    ctx.lineTo(785, 225);
    ctx.lineTo(778, 278);
    ctx.lineTo(740, 302);
    ctx.lineTo(702, 278);
    ctx.lineTo(695, 225);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

export function createCampaignMapTextures(dimension: CampaignDimension): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  let colorCanvas = mapCanvasCache.get(dimension.id);
  let bumpCanvas = bumpCanvasCache.get(dimension.id);

  if (!colorCanvas || !bumpCanvas) {
    const size = 1024;
    const bumpSize = 256;
    colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const ctx = colorCanvas.getContext('2d')!;

    bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = bumpSize;
    bumpCanvas.height = bumpSize;
    const bCtx = bumpCanvas.getContext('2d')!;

    const { theme } = dimension;
    const cWater = new THREE.Color(theme.waterColor);
    const cBase = new THREE.Color(theme.terrainBase);
    const cHigh = new THREE.Color(theme.terrainHigh);
    const cTemp = new THREE.Color();

    // Render height-synced topographic shading & bump map at 256x256, then upscale smoothly
    const heightImg = bCtx.createImageData(bumpSize, bumpSize);
    const tintCanvas = document.createElement('canvas');
    tintCanvas.width = bumpSize;
    tintCanvas.height = bumpSize;
    const tCtx = tintCanvas.getContext('2d')!;
    const tintImg = tCtx.createImageData(bumpSize, bumpSize);

    for (let py = 0; py < bumpSize; py++) {
      const z = (py / (bumpSize - 1) - 0.5) * MAP_SIZE;
      for (let px = 0; px < bumpSize; px++) {
        const x = (px / (bumpSize - 1) - 0.5) * MAP_SIZE;
        const h = getTerrainHeight(theme.terrainStyle, x, z);
        const normH = Math.min(1, Math.max(0, (h - 0.12) / 2.35));

        // Color ramp strictly follows actual 3D elevation
        if (normH < 0.14) {
          cTemp.lerpColors(cWater, cBase, normH / 0.14);
        } else {
          cTemp.lerpColors(cBase, cHigh, (normH - 0.14) / 0.86);
        }

        // Crisp elevation contour lines directly aligned with 3D height
        const contour = Math.abs(((h * 3.0) % 1) - 0.5);
        const contourHighlight = contour < 0.032 && h > 0.35 ? 1.14 : 1.0;

        const idx = (py * bumpSize + px) * 4;
        tintImg.data[idx] = Math.min(255, Math.round(cTemp.r * 255 * contourHighlight));
        tintImg.data[idx + 1] = Math.min(255, Math.round(cTemp.g * 255 * contourHighlight));
        tintImg.data[idx + 2] = Math.min(255, Math.round(cTemp.b * 255 * contourHighlight));
        tintImg.data[idx + 3] = 255;

        const bv = Math.round(normH * 255);
        heightImg.data[idx] = bv;
        heightImg.data[idx + 1] = bv;
        heightImg.data[idx + 2] = bv;
        heightImg.data[idx + 3] = 255;
      }
    }

    tCtx.putImageData(tintImg, 0, 0);
    bCtx.putImageData(heightImg, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tintCanvas, 0, 0, size, size);

    // Deterministic parchment grain
    const rand = seededRand(dimension.id.length * 9973);
    ctx.save();
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.048)';
      ctx.fillRect(x, y, r, r);
    }
    ctx.restore();

    // Theme-specific cartographic motifs & emblems
    drawThemeMotifs(ctx, dimension.id, theme.accent, theme.accentSecondary);

    // Antique gilded cartography border
    ctx.save();
    ctx.strokeStyle = theme.accentSecondary;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 26, size - 52, size - 52);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(38, 38, size - 76, size - 76);
    ctx.restore();

    drawCompassRose(ctx, 132, size - 132, 54, theme.accentSecondary);

    mapCanvasCache.set(dimension.id, colorCanvas);
    bumpCanvasCache.set(dimension.id, bumpCanvas);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.needsUpdate = true;

  return { map, bump };
}

export interface NodeLabelHandle {
  sprite: THREE.Sprite;
  redraw: () => void;
}

export function createNodeLabelSprite(
  title: string,
  accentHex: string,
  isSummit = false
): NodeLabelHandle {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const redraw = () => {
    ctx.clearRect(0, 0, 512, 128);
    const padX = 24;
    ctx.fillStyle = isSummit
      ? 'rgba(18, 14, 24, 0.92)'
      : 'rgba(10, 14, 22, 0.86)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = isSummit ? 4 : 2.5;

    ctx.beginPath();
    ctx.roundRect(padX, 24, 512 - padX * 2, 76, 22);
    ctx.fill();
    ctx.stroke();

    ctx.font = isSummit
      ? '700 26px "Cinzel", Georgia, serif'
      : '600 24px "Inter", sans-serif';
    ctx.fillStyle = '#fbf8f1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 63, 430);
    tex.needsUpdate = true;
  };

  redraw();

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.8, 1.2, 1);
  sprite.renderOrder = 10;

  return { sprite, redraw };
}
