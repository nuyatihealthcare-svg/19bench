import * as THREE from 'three';

export interface TissueTextureSet {
  muscleColor: THREE.CanvasTexture;
  muscleBump: THREE.CanvasTexture;
  boneColor: THREE.CanvasTexture;
  boneBump: THREE.CanvasTexture;
  organBump: THREE.CanvasTexture;
  cartilageColor: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(canvas: HTMLCanvasElement, isColor: boolean, repeat = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates lightweight procedural PBR textures (albedo + bump) for distinct anatomical tissue
 * classes matching the reference layered atlas look (striated muscle, porous ivory bone,
 * capillary-textured viscera, and translucent hyaline cartilage).
 */
export function createTissueTextures(): TissueTextureSet {
  const size = 256;

  // 1. Striated Skeletal Muscle (fibrous terracotta-crimson bundles + deep myofibril grooves)
  const [mcCanvas, mc] = makeCanvas(size);
  const [mbCanvas, mb] = makeCanvas(size);
  mc.fillStyle = '#a83c2b';
  mc.fillRect(0, 0, size, size);
  mb.fillStyle = '#808080';
  mb.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    const wave = Math.sin(x * 0.42) * 0.5 + 0.5;
    const fine = Math.sin(x * 1.9 + 0.7) * 0.5 + 0.5;
    const shade = 0.65 * wave + 0.35 * fine;
    const r = Math.round(138 + shade * 82);
    const g = Math.round(42 + shade * 46);
    const b = Math.round(28 + shade * 30);
    mc.fillStyle = `rgb(${r},${g},${b})`;
    mc.fillRect(x, 0, 2, size);

    const h = Math.round(60 + shade * 175);
    mb.fillStyle = `rgb(${h},${h},${h})`;
    mb.fillRect(x, 0, 2, size);
  }
  // Subtle fascia streaks
  for (let i = 0; i < 18; i++) {
    const y = (i * 37) % size;
    mc.strokeStyle = 'rgba(245, 200, 180, 0.14)';
    mc.lineWidth = 1.2;
    mc.beginPath();
    mc.moveTo(0, y);
    mc.bezierCurveTo(size * 0.3, y + 6, size * 0.7, y - 6, size, y);
    mc.stroke();
  }

  // 2. Porous Weathered Ivory Bone (periosteal mottling + hairline trabecular fissures)
  const [bcCanvas, bc] = makeCanvas(size);
  const [bbCanvas, bb] = makeCanvas(size);
  bc.fillStyle = '#d7c6ab';
  bc.fillRect(0, 0, size, size);
  bb.fillStyle = '#888888';
  bb.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = (i * 97.3) % size;
    const y = (i * 53.7) % size;
    const r = 1.5 + (i % 7) * 1.4;
    const dark = i % 3 === 0;
    bc.fillStyle = dark ? 'rgba(130, 108, 82, 0.14)' : 'rgba(246, 236, 218, 0.18)';
    bc.beginPath();
    bc.arc(x, y, r, 0, Math.PI * 2);
    bc.fill();

    bb.fillStyle = dark ? 'rgba(40,40,40,0.28)' : 'rgba(210,210,210,0.22)';
    bb.beginPath();
    bb.arc(x, y, r, 0, Math.PI * 2);
    bb.fill();
  }
  for (let i = 0; i < 14; i++) {
    const sx = (i * 43) % size;
    const sy = (i * 71) % size;
    bc.strokeStyle = 'rgba(84, 66, 48, 0.28)';
    bc.lineWidth = 0.8;
    bc.beginPath();
    bc.moveTo(sx, sy);
    bc.lineTo(sx + 18, sy + (i % 2 === 0 ? 11 : -9));
    bc.lineTo(sx + 32, sy + 4);
    bc.stroke();
  }

  // 3. Visceral Organ Micro-lobule & Capillary Bump Map
  const [obCanvas, ob] = makeCanvas(size);
  ob.fillStyle = '#808080';
  ob.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {
    const x = (i * 61.9) % size;
    const y = (i * 89.1) % size;
    const r = 3 + (i % 8) * 1.6;
    const g = ob.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, 'rgba(210,210,210,0.34)');
    g.addColorStop(1, 'rgba(80,80,80,0)');
    ob.fillStyle = g;
    ob.beginPath();
    ob.arc(x, y, r, 0, Math.PI * 2);
    ob.fill();
  }

  // 4. Translucent Hyaline Cartilage (cool alabaster-cyan satin gradient)
  const [ccCanvas, cc] = makeCanvas(size);
  const grad = cc.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#c8dfe3');
  grad.addColorStop(0.5, '#e2f1f4');
  grad.addColorStop(1, '#9fc2c9');
  cc.fillStyle = grad;
  cc.fillRect(0, 0, size, size);

  const muscleColor = finalizeTex(mcCanvas, true, 2);
  const muscleBump = finalizeTex(mbCanvas, false, 2);
  const boneColor = finalizeTex(bcCanvas, true, 1.5);
  const boneBump = finalizeTex(bbCanvas, false, 1.5);
  const organBump = finalizeTex(obCanvas, false, 2);
  const cartilageColor = finalizeTex(ccCanvas, true, 1);

  return {
    muscleColor,
    muscleBump,
    boneColor,
    boneBump,
    organBump,
    cartilageColor,
    dispose: () => {
      muscleColor.dispose();
      muscleBump.dispose();
      boneColor.dispose();
      boneBump.dispose();
      organBump.dispose();
      cartilageColor.dispose();
    },
  };
}
