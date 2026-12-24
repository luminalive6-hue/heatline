import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  bankFacade: THREE.CanvasTexture;
  brickWarm: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  glassOffice: THREE.CanvasTexture;
  containerBlue: THREE.CanvasTexture;
  containerRed: THREE.CanvasTexture;
  containerOlive: THREE.CanvasTexture;
  woodCrate: THREE.CanvasTexture;
  plazaTile: THREE.CanvasTexture;
  roadStripe: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  muzzleFlare: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  rockCliff: THREE.CanvasTexture;
  woodSiding: THREE.CanvasTexture;
  corrugatedMetal: THREE.CanvasTexture;
  guardrail: THREE.CanvasTexture;
  chainLink: THREE.CanvasTexture;
  chevronSign: THREE.CanvasTexture;
  highwaySignMain: THREE.CanvasTexture;
  highwaySignFork: THREE.CanvasTexture;
  lodgeSign: THREE.CanvasTexture;
  gaugeCluster: THREE.CanvasTexture;
  markerEnemy: THREE.CanvasTexture;
  markerAlly: THREE.CanvasTexture;
  markerVip: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  terrainGrass: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  barkTex: THREE.CanvasTexture;
  pineBranch: THREE.CanvasTexture;
  mapleLeaf: THREE.CanvasTexture;
  bushFoliage: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  copLivery: THREE.CanvasTexture;
  copQuarterDecal: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  grilleMesh: THREE.CanvasTexture;
  modernGrille: THREE.CanvasTexture;
  headlightLens: THREE.CanvasTexture;
  headlightModern: THREE.CanvasTexture;
  taillightLens: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  brakeRotor: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  leatherDash: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finishTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawNoise(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  alpha: number,
  bright = false
) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const s = 1 + Math.random() * 2.5;
    const v = bright ? 180 + Math.floor(Math.random() * 75) : Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(x, y, s, s);
  }
}

export function createProceduralTextures(maxAnisotropy = 4): ProceduralTextures {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // Asphalt with realistic subtle lane tire-wear streaks & richer mineral speckle
  const [ac, actx] = makeCanvas(512, 512);
  actx.fillStyle = '#2d3238';
  actx.fillRect(0, 0, 512, 512);
  // Subtle darker polished tire tracks along lane paths
  [88, 172, 340, 424].forEach((tx) => {
    const tGrad = actx.createLinearGradient(tx - 24, 0, tx + 24, 0);
    tGrad.addColorStop(0, 'rgba(18,20,24,0)');
    tGrad.addColorStop(0.5, 'rgba(16,18,22,0.34)');
    tGrad.addColorStop(1, 'rgba(18,20,24,0)');
    actx.fillStyle = tGrad;
    actx.fillRect(tx - 24, 0, 48, 512);
  });
  drawNoise(actx, 512, 512, 11000, 0.18, false);
  drawNoise(actx, 512, 512, 6800, 0.1, true);
  // Subtle aggregate tar cracks
  actx.strokeStyle = 'rgba(15,17,20,0.42)';
  actx.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) {
    actx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    actx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 48;
      y += (Math.random() - 0.5) * 56;
      actx.lineTo(x, y);
    }
    actx.stroke();
  }
  const asphalt = track(finishTexture(ac, 14, 14, maxAnisotropy));

  // Sidewalk concrete tiles
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#b4b0a5';
  sctx.fillRect(0, 0, 256, 256);
  drawNoise(sctx, 256, 256, 3500, 0.09, false);
  drawNoise(sctx, 256, 256, 1800, 0.07, true);
  sctx.strokeStyle = '#8b867b';
  sctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    sctx.beginPath();
    sctx.moveTo(i, 0);
    sctx.lineTo(i, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, i);
    sctx.lineTo(256, i);
    sctx.stroke();
  }
  const sidewalk = track(finishTexture(sc, 6, 6, maxAnisotropy));

  // Plaza sandstone tile
  const [pc, pctx] = makeCanvas(256, 256);
  pctx.fillStyle = '#c8beaa';
  pctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const shade = ((row + col) % 2 === 0 ? 1 : -1) * (4 + Math.random() * 8);
      pctx.fillStyle = `rgb(${202 + shade},${190 + shade},${168 + shade})`;
      pctx.fillRect(col * 64 + 2, row * 64 + 2, 60, 60);
    }
  }
  drawNoise(pctx, 256, 256, 2200, 0.06, false);
  const plazaTile = track(finishTexture(pc, 8, 8, maxAnisotropy));

  // Bank limestone facade with classical recessed windows
  const [bc, bctx] = makeCanvas(512, 512);
  bctx.fillStyle = '#d7cfbe';
  bctx.fillRect(0, 0, 512, 512);
  // Horizontal limestone courses
  bctx.strokeStyle = 'rgba(130,120,104,0.38)';
  bctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(512, y);
    bctx.stroke();
  }
  // Tall arched-feel windows
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const x = 24 + c * 124;
      const y = 52 + r * 244;
      bctx.fillStyle = '#8b8374';
      bctx.fillRect(x - 6, y - 6, 86, 162);
      const grad = bctx.createLinearGradient(x, y, x + 74, y + 150);
      grad.addColorStop(0, '#2c4157');
      grad.addColorStop(0.5, '#3b5873');
      grad.addColorStop(1, '#1e2c3c');
      bctx.fillStyle = grad;
      bctx.fillRect(x, y, 74, 150);
      // Mullions
      bctx.strokeStyle = '#c8bfad';
      bctx.lineWidth = 4;
      bctx.beginPath();
      bctx.moveTo(x + 37, y);
      bctx.lineTo(x + 37, y + 150);
      bctx.moveTo(x, y + 50);
      bctx.lineTo(x + 74, y + 50);
      bctx.moveTo(x, y + 100);
      bctx.lineTo(x + 74, y + 100);
      bctx.stroke();
      // Diagonal reflection sheen
      bctx.fillStyle = 'rgba(255,244,214,0.12)';
      bctx.beginPath();
      bctx.moveTo(x, y + 36);
      bctx.lineTo(x + 38, y);
      bctx.lineTo(x + 56, y);
      bctx.lineTo(x, y + 58);
      bctx.closePath();
      bctx.fill();
    }
  }
  drawNoise(bctx, 512, 512, 2400, 0.05, false);
  const bankFacade = track(finishTexture(bc, 2, 1, maxAnisotropy));

  // Warm brick facade
  const [brc, brctx] = makeCanvas(256, 256);
  brctx.fillStyle = '#8b7b6e';
  brctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const offset = row % 2 === 0 ? 0 : 16;
    for (let col = -1; col < 9; col++) {
      const r = 148 + Math.floor(Math.random() * 28);
      const g = 86 + Math.floor(Math.random() * 22);
      const b = 64 + Math.floor(Math.random() * 18);
      brctx.fillStyle = `rgb(${r},${g},${b})`;
      brctx.fillRect(col * 32 + offset + 2, row * 16 + 2, 28, 12);
    }
  }
  drawNoise(brctx, 256, 256, 2000, 0.07, false);
  const brickWarm = track(finishTexture(brc, 3, 2, maxAnisotropy));

  // Concrete wall / parking deck
  const [cc, cctx] = makeCanvas(256, 256);
  cctx.fillStyle = '#9aa0a6';
  cctx.fillRect(0, 0, 256, 256);
  drawNoise(cctx, 256, 256, 3000, 0.1, false);
  drawNoise(cctx, 256, 256, 1500, 0.06, true);
  // Formwork tie holes & panel seams
  cctx.strokeStyle = 'rgba(65,70,76,0.45)';
  cctx.lineWidth = 2;
  cctx.strokeRect(1, 1, 126, 126);
  cctx.strokeRect(129, 1, 126, 126);
  cctx.strokeRect(1, 129, 126, 126);
  cctx.strokeRect(129, 129, 126, 126);
  cctx.fillStyle = 'rgba(55,60,66,0.5)';
  [
    [16, 16], [112, 16], [16, 112], [112, 112],
    [144, 16], [240, 16], [144, 112], [240, 112],
  ].forEach(([x, y]) => {
    cctx.beginPath();
    cctx.arc(x, y, 2.5, 0, Math.PI * 2);
    cctx.fill();
  });
  const concreteWall = track(finishTexture(cc, 2, 1, maxAnisotropy));

  // Modern glass office curtain wall
  const [gc, gctx] = makeCanvas(256, 512);
  gctx.fillStyle = '#253240';
  gctx.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 4; c++) {
      const x = c * 64 + 4;
      const y = r * 64 + 4;
      const warm = Math.random() > 0.72;
      const grad = gctx.createLinearGradient(x, y, x + 56, y + 56);
      if (warm) {
        grad.addColorStop(0, '#c89b60');
        grad.addColorStop(1, '#4c657c');
      } else {
        grad.addColorStop(0, '#496d8c');
        grad.addColorStop(1, '#263a4d');
      }
      gctx.fillStyle = grad;
      gctx.fillRect(x, y, 56, 56);
    }
    // Spandrel bar
    gctx.fillStyle = '#1b242d';
    gctx.fillRect(0, r * 64 + 54, 256, 10);
  }
  const glassOffice = track(finishTexture(gc, 2, 2, maxAnisotropy));

  // Shipping containers
  const makeContainer = (base: string, dark: string, light: string) => {
    const [cv, cx] = makeCanvas(256, 128);
    cx.fillStyle = base;
    cx.fillRect(0, 0, 256, 128);
    for (let x = 0; x < 256; x += 12) {
      cx.fillStyle = dark;
      cx.fillRect(x, 0, 4, 128);
      cx.fillStyle = light;
      cx.fillRect(x + 4, 0, 3, 128);
    }
    cx.fillStyle = dark;
    cx.fillRect(0, 0, 256, 10);
    cx.fillRect(0, 118, 256, 10);
    cx.fillRect(0, 0, 10, 128);
    cx.fillRect(246, 0, 10, 128);
    drawNoise(cx, 256, 128, 900, 0.08, false);
    return track(finishTexture(cv, 1, 1, maxAnisotropy));
  };

  const containerBlue = makeContainer('#295175', '#1b3752', '#3d6f9c');
  const containerRed = makeContainer('#8b342b', '#5e211b', '#ad463b');
  const containerOlive = makeContainer('#4d5f47', '#33402f', '#657c5e');

  // Wooden tactical crate
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#a0794a';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wctx.strokeStyle = 'rgba(65,45,22,0.5)';
    wctx.lineWidth = 2;
    wctx.beginPath();
    wctx.moveTo(0, y);
    wctx.lineTo(256, y);
    wctx.stroke();
  }
  wctx.strokeStyle = '#6c4d2a';
  wctx.lineWidth = 22;
  wctx.strokeRect(11, 11, 234, 234);
  wctx.lineWidth = 14;
  wctx.beginPath();
  wctx.moveTo(18, 18);
  wctx.lineTo(238, 238);
  wctx.stroke();
  drawNoise(wctx, 256, 256, 1200, 0.08, false);
  const woodCrate = track(finishTexture(wc, 1, 1, maxAnisotropy));

  // Road double yellow/dashed center line texture (not used globally; simple stripe)
  const [rs, rsctx] = makeCanvas(64, 64);
  rsctx.fillStyle = '#f2c14e';
  rsctx.fillRect(0, 0, 64, 64);
  const roadStripe = track(finishTexture(rs, 1, 1, maxAnisotropy));

  // Hazard stripe for concrete jersey barriers
  const [hc, hctx] = makeCanvas(128, 64);
  hctx.fillStyle = '#d9d4c7';
  hctx.fillRect(0, 0, 128, 64);
  hctx.fillStyle = '#d97706';
  for (let x = -64; x < 192; x += 32) {
    hctx.beginPath();
    hctx.moveTo(x, 0);
    hctx.lineTo(x + 16, 0);
    hctx.lineTo(x - 16, 64);
    hctx.lineTo(x - 32, 64);
    hctx.closePath();
    hctx.fill();
  }
  const hazardStripe = track(finishTexture(hc, 2, 1, maxAnisotropy));

  // Soft radial contact shadow
  const [shc, shctx] = makeCanvas(128, 128);
  const shg = shctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  shg.addColorStop(0, 'rgba(0,0,0,0.68)');
  shg.addColorStop(0.6, 'rgba(0,0,0,0.32)');
  shg.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = shg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = track(new THREE.CanvasTexture(shc));
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // Muzzle flare sprite
  const [mc, mctx] = makeCanvas(128, 128);
  const mg = mctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  mg.addColorStop(0, 'rgba(255,255,235,1)');
  mg.addColorStop(0.25, 'rgba(255,205,95,0.95)');
  mg.addColorStop(0.55, 'rgba(255,115,24,0.45)');
  mg.addColorStop(1, 'rgba(255,80,10,0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 128, 128);
  // 4-point star spikes
  mctx.fillStyle = 'rgba(255,245,200,0.85)';
  mctx.beginPath();
  mctx.moveTo(64, 2); mctx.lineTo(72, 56); mctx.lineTo(126, 64); mctx.lineTo(72, 72);
  mctx.lineTo(64, 126); mctx.lineTo(56, 72); mctx.lineTo(2, 64); mctx.lineTo(56, 56);
  mctx.closePath();
  mctx.fill();
  const muzzleFlare = track(new THREE.CanvasTexture(mc));
  muzzleFlare.colorSpace = THREE.SRGBColorSpace;

  // Smoke puff
  const [smc, smctx] = makeCanvas(128, 128);
  const smg = smctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  smg.addColorStop(0, 'rgba(235,235,235,0.8)');
  smg.addColorStop(0.5, 'rgba(180,180,180,0.4)');
  smg.addColorStop(1, 'rgba(120,120,120,0)');
  smctx.fillStyle = smg;
  smctx.fillRect(0, 0, 128, 128);
  const smokePuff = track(new THREE.CanvasTexture(smc));
  smokePuff.colorSpace = THREE.SRGBColorSpace;

  // Granite rock cliff texture
  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#6c7072';
  rctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 14) {
    const shade = 85 + Math.floor(Math.random() * 44);
    rctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
    rctx.fillRect(0, y, 256, 12 + Math.random() * 8);
  }
  drawNoise(rctx, 256, 256, 4800, 0.2, false);
  drawNoise(rctx, 256, 256, 2200, 0.14, true);
  rctx.strokeStyle = 'rgba(30,32,34,0.45)';
  rctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    rctx.beginPath();
    let x = Math.random() * 256;
    let y = Math.random() * 256;
    rctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (Math.random() - 0.5) * 60;
      y += 18 + Math.random() * 25;
      rctx.lineTo(x, y);
    }
    rctx.stroke();
  }
  const rockCliff = track(finishTexture(rc, 3, 2, maxAnisotropy));

  // Rustic wooden cabin / lodge siding
  const [ws, wsctx] = makeCanvas(256, 256);
  wsctx.fillStyle = '#6f523b';
  wsctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = -14 + Math.floor(Math.random() * 28);
    wsctx.fillStyle = `rgb(${112 + shade},${82 + shade},${58 + shade})`;
    wsctx.fillRect(0, y, 256, 14);
    wsctx.fillStyle = 'rgba(32,20,12,0.55)';
    wsctx.fillRect(0, y + 14, 256, 2);
  }
  drawNoise(wsctx, 256, 256, 2600, 0.09, false);
  const woodSiding = track(finishTexture(ws, 2, 2, maxAnisotropy));

  // Industrial corrugated metal / grain silo cladding
  const [cm, cmctx] = makeCanvas(256, 256);
  cmctx.fillStyle = '#aeb6bc';
  cmctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    cmctx.fillStyle = 'rgba(65,74,82,0.34)';
    cmctx.fillRect(x, 0, 3, 256);
    cmctx.fillStyle = 'rgba(240,246,252,0.28)';
    cmctx.fillRect(x + 3, 0, 2, 256);
  }
  cmctx.fillStyle = 'rgba(70,74,78,0.22)';
  cmctx.fillRect(0, 82, 256, 3);
  cmctx.fillRect(0, 170, 256, 3);
  drawNoise(cmctx, 256, 256, 1800, 0.07, false);
  const corrugatedMetal = track(finishTexture(cm, 3, 1, maxAnisotropy));

  // Galvanized steel W-beam highway guardrail
  const [gr, grctx] = makeCanvas(256, 64);
  grctx.fillStyle = '#8b959e';
  grctx.fillRect(0, 0, 256, 64);
  const grGrad = grctx.createLinearGradient(0, 0, 0, 64);
  grGrad.addColorStop(0, '#cfd6dc');
  grGrad.addColorStop(0.28, '#66707a');
  grGrad.addColorStop(0.5, '#d2d9df');
  grGrad.addColorStop(0.76, '#5c6670');
  grGrad.addColorStop(1, '#9aa4ad');
  grctx.fillStyle = grGrad;
  grctx.fillRect(0, 0, 256, 64);
  drawNoise(grctx, 256, 64, 900, 0.08, false);
  grctx.fillStyle = 'rgba(40,46,52,0.5)';
  for (let x = 24; x < 256; x += 64) {
    grctx.fillRect(x, 12, 4, 40);
  }
  const guardrail = track(finishTexture(gr, 1, 1, maxAnisotropy));

  // Alpha-masked chain-link fence
  const [cl, clctx] = makeCanvas(128, 128);
  clctx.clearRect(0, 0, 128, 128);
  clctx.strokeStyle = 'rgba(185,194,202,0.85)';
  clctx.lineWidth = 2.4;
  for (let i = -128; i < 256; i += 16) {
    clctx.beginPath();
    clctx.moveTo(i, 0);
    clctx.lineTo(i + 128, 128);
    clctx.stroke();
    clctx.beginPath();
    clctx.moveTo(i + 128, 0);
    clctx.lineTo(i, 128);
    clctx.stroke();
  }
  const chainLink = track(finishTexture(cl, 4, 1, maxAnisotropy));

  // Yellow & black highway curve chevron sign
  const [ch, chctx] = makeCanvas(128, 128);
  chctx.fillStyle = '#facc15';
  chctx.fillRect(0, 0, 128, 128);
  chctx.strokeStyle = '#111827';
  chctx.lineWidth = 6;
  chctx.strokeRect(4, 4, 120, 120);
  chctx.fillStyle = '#111827';
  chctx.beginPath();
  chctx.moveTo(28, 14);
  chctx.lineTo(74, 14);
  chctx.lineTo(106, 64);
  chctx.lineTo(74, 114);
  chctx.lineTo(28, 114);
  chctx.lineTo(60, 64);
  chctx.closePath();
  chctx.fill();
  const chevronSign = track(new THREE.CanvasTexture(ch));
  chevronSign.colorSpace = THREE.SRGBColorSpace;
  chevronSign.anisotropy = maxAnisotropy;

  // Overhead green highway gantry sign (Main)
  const [hs1, hs1ctx] = makeCanvas(512, 160);
  hs1ctx.fillStyle = '#0f5c3e';
  hs1ctx.fillRect(0, 0, 512, 160);
  hs1ctx.strokeStyle = '#f8fafc';
  hs1ctx.lineWidth = 8;
  hs1ctx.strokeRect(10, 10, 492, 140);
  hs1ctx.fillStyle = '#f8fafc';
  hs1ctx.font = 'bold 40px sans-serif';
  hs1ctx.textAlign = 'center';
  hs1ctx.fillText('HWY 95  NORTH', 256, 68);
  hs1ctx.font = 'bold 28px sans-serif';
  hs1ctx.fillStyle = '#fde047';
  hs1ctx.fillText('PINE RIDGE  ·  HELIPAD  1.8 KM', 256, 116);
  const highwaySignMain = track(new THREE.CanvasTexture(hs1));
  highwaySignMain.colorSpace = THREE.SRGBColorSpace;
  highwaySignMain.anisotropy = maxAnisotropy;

  // Overhead green highway gantry sign (Fork Split)
  const [hs2, hs2ctx] = makeCanvas(512, 160);
  hs2ctx.fillStyle = '#0f5c3e';
  hs2ctx.fillRect(0, 0, 512, 160);
  hs2ctx.strokeStyle = '#f8fafc';
  hs2ctx.lineWidth = 8;
  hs2ctx.strokeRect(10, 10, 492, 140);
  hs2ctx.beginPath();
  hs2ctx.moveTo(256, 18);
  hs2ctx.lineTo(256, 142);
  hs2ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  hs2ctx.lineWidth = 4;
  hs2ctx.stroke();
  hs2ctx.fillStyle = '#f8fafc';
  hs2ctx.font = 'bold 34px sans-serif';
  hs2ctx.textAlign = 'center';
  hs2ctx.fillText('MAIN HWY', 132, 62);
  hs2ctx.fillText('BACKROAD', 380, 62);
  hs2ctx.font = 'bold 20px sans-serif';
  hs2ctx.fillStyle = '#fbbf24';
  hs2ctx.fillText('ROCKS · TRAFFIC', 132, 92);
  hs2ctx.fillStyle = '#6ee7b7';
  hs2ctx.fillText('FAST BYPASS LANE', 380, 92);
  hs2ctx.fillStyle = '#fde047';
  hs2ctx.font = 'bold 38px sans-serif';
  hs2ctx.fillText('↙', 132, 134);
  hs2ctx.fillText('↘', 380, 134);
  const highwaySignFork = track(new THREE.CanvasTexture(hs2));
  highwaySignFork.colorSpace = THREE.SRGBColorSpace;
  highwaySignFork.anisotropy = maxAnisotropy;

  // Rustic Pine Ridge Lodge extraction diner sign
  const [ls, lsctx] = makeCanvas(512, 160);
  lsctx.fillStyle = '#3b2416';
  lsctx.fillRect(0, 0, 512, 160);
  lsctx.strokeStyle = '#f59e0b';
  lsctx.lineWidth = 10;
  lsctx.strokeRect(10, 10, 492, 140);
  lsctx.fillStyle = '#fef3c7';
  lsctx.font = 'bold 44px sans-serif';
  lsctx.textAlign = 'center';
  lsctx.fillText('PINE RIDGE LODGE', 256, 74);
  lsctx.fillStyle = '#34d399';
  lsctx.font = 'bold 28px sans-serif';
  lsctx.fillText('EXTRACTION HELIPAD  ↑', 256, 122);
  const lodgeSign = track(new THREE.CanvasTexture(ls));
  lodgeSign.colorSpace = THREE.SRGBColorSpace;
  lodgeSign.anisotropy = maxAnisotropy;

  // Analog dashboard gauge cluster texture (speedometer + tachometer)
  const [gc2, g2ctx] = makeCanvas(256, 96);
  g2ctx.fillStyle = '#11161c';
  g2ctx.fillRect(0, 0, 256, 96);
  [72, 184].forEach((gx, idx) => {
    g2ctx.beginPath();
    g2ctx.arc(gx, 48, 38, 0, Math.PI * 2);
    g2ctx.fillStyle = '#182029';
    g2ctx.fill();
    g2ctx.strokeStyle = '#475569';
    g2ctx.lineWidth = 3;
    g2ctx.stroke();
    for (let a = 0; a <= 10; a++) {
      const ang = Math.PI * 0.75 + (a / 10) * Math.PI * 1.5;
      const r0 = 26;
      const r1 = 33;
      g2ctx.beginPath();
      g2ctx.moveTo(gx + Math.cos(ang) * r0, 48 + Math.sin(ang) * r0);
      g2ctx.lineTo(gx + Math.cos(ang) * r1, 48 + Math.sin(ang) * r1);
      g2ctx.strokeStyle = idx === 1 && a >= 8 ? '#ef4444' : '#e2e8f0';
      g2ctx.lineWidth = a % 2 === 0 ? 2.5 : 1.4;
      g2ctx.stroke();
    }
    const nAng = idx === 0 ? Math.PI * 1.38 : Math.PI * 1.65;
    g2ctx.beginPath();
    g2ctx.moveTo(gx, 48);
    g2ctx.lineTo(gx + Math.cos(nAng) * 26, 48 + Math.sin(nAng) * 26);
    g2ctx.strokeStyle = '#f97316';
    g2ctx.lineWidth = 2.6;
    g2ctx.stroke();
    g2ctx.beginPath();
    g2ctx.arc(gx, 48, 4.5, 0, Math.PI * 2);
    g2ctx.fillStyle = '#cbd5e1';
    g2ctx.fill();
  });
  const gaugeCluster = track(new THREE.CanvasTexture(gc2));
  gaugeCluster.colorSpace = THREE.SRGBColorSpace;
  gaugeCluster.anisotropy = maxAnisotropy;

  // Floating distance team markers (crisp outlined shapes visible against bright sky & forest!)
  const makeTriangleMarker = (fill: string, stroke: string) => {
    const [cv, cx] = makeCanvas(128, 128);
    cx.clearRect(0, 0, 128, 128);
    cx.beginPath();
    cx.moveTo(22, 26);
    cx.lineTo(106, 26);
    cx.lineTo(64, 106);
    cx.closePath();
    cx.fillStyle = fill;
    cx.fill();
    cx.strokeStyle = stroke;
    cx.lineWidth = 8;
    cx.lineJoin = 'round';
    cx.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return track(t);
  };
  const markerEnemy = makeTriangleMarker('#ef4444', '#180505');
  const markerAlly = makeTriangleMarker('#38bdf8', '#061522');

  const [mv, mvctx] = makeCanvas(128, 128);
  mvctx.clearRect(0, 0, 128, 128);
  mvctx.beginPath();
  mvctx.moveTo(64, 14);
  mvctx.lineTo(110, 64);
  mvctx.lineTo(64, 114);
  mvctx.lineTo(18, 64);
  mvctx.closePath();
  mvctx.fillStyle = '#f97316';
  mvctx.fill();
  mvctx.strokeStyle = '#1f0d02';
  mvctx.lineWidth = 8;
  mvctx.lineJoin = 'round';
  mvctx.stroke();
  mvctx.fillStyle = '#fff7ed';
  mvctx.font = 'bold 34px sans-serif';
  mvctx.textAlign = 'center';
  mvctx.textBaseline = 'middle';
  mvctx.fillText('V', 64, 66);
  const markerVip = track(new THREE.CanvasTexture(mv));
  markerVip.colorSpace = THREE.SRGBColorSpace;

  // --- NEW HIGH-FIDELITY PBR BUMP, TERRAIN, BARK, WATER & ALPHA-CUTOUT FOLIAGE ---
  // Asphalt aggregate bump map (grazing sunlight catches real pavement grain!)
  const [ab, abctx] = makeCanvas(256, 256);
  abctx.fillStyle = '#808080';
  abctx.fillRect(0, 0, 256, 256);
  drawNoise(abctx, 256, 256, 12000, 0.35, false);
  drawNoise(abctx, 256, 256, 12000, 0.3, true);
  const asphaltBump = track(finishTexture(ab, 1, 1, maxAnisotropy, false));

  // Rich Pacific Northwest forest-floor grass & pine-needle terrain texture
  const [tg, tgctx] = makeCanvas(512, 512);
  tgctx.fillStyle = '#7e906b';
  tgctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 10 + Math.random() * 34;
    const grad = tgctx.createRadialGradient(x, y, 1, x, y, r);
    const tone = Math.random();
    if (tone < 0.45) {
      grad.addColorStop(0, 'rgba(84,114,66,0.34)');
      grad.addColorStop(1, 'rgba(84,114,66,0)');
    } else if (tone < 0.78) {
      grad.addColorStop(0, 'rgba(148,154,106,0.28)');
      grad.addColorStop(1, 'rgba(148,154,106,0)');
    } else {
      grad.addColorStop(0, 'rgba(102,88,64,0.28)');
      grad.addColorStop(1, 'rgba(102,88,64,0)');
    }
    tgctx.fillStyle = grad;
    tgctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine grass blade strokes
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    tgctx.strokeStyle = Math.random() > 0.45 ? 'rgba(68,94,48,0.45)' : 'rgba(165,175,118,0.35)';
    tgctx.lineWidth = 1.1;
    tgctx.beginPath();
    tgctx.moveTo(x, y);
    tgctx.lineTo(x + (Math.random() - 0.5) * 4, y - 3 - Math.random() * 5);
    tgctx.stroke();
  }
  const terrainGrass = track(finishTexture(tg, 48, 48, maxAnisotropy, true));

  const [tb, tbctx] = makeCanvas(256, 256);
  tbctx.fillStyle = '#808080';
  tbctx.fillRect(0, 0, 256, 256);
  drawNoise(tbctx, 256, 256, 9000, 0.3, false);
  drawNoise(tbctx, 256, 256, 9000, 0.3, true);
  const terrainBump = track(finishTexture(tb, 48, 48, maxAnisotropy, false));

  // Rock strata bump map
  const [rb, rbctx] = makeCanvas(256, 256);
  rbctx.fillStyle = '#7c7c7c';
  rbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 10) {
    const v = 90 + Math.floor(Math.random() * 75);
    rbctx.fillStyle = `rgb(${v},${v},${v})`;
    rbctx.fillRect(0, y, 256, 6 + Math.random() * 8);
  }
  drawNoise(rbctx, 256, 256, 5500, 0.32, false);
  drawNoise(rbctx, 256, 256, 3500, 0.25, true);
  const rockBump = track(finishTexture(rb, 2, 2, maxAnisotropy, false));

  // Conifer tree bark
  const [bk, bkctx] = makeCanvas(128, 256);
  bkctx.fillStyle = '#4f3a2a';
  bkctx.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 6) {
    const d = Math.floor(Math.random() * 24 - 12);
    bkctx.fillStyle = `rgb(${78 + d},${56 + d},${40 + d})`;
    bkctx.fillRect(x, 0, 4, 256);
    bkctx.fillStyle = 'rgba(22,14,8,0.45)';
    bkctx.fillRect(x + 4, 0, 2, 256);
  }
  drawNoise(bkctx, 128, 256, 1600, 0.14, false);
  const barkTex = track(finishTexture(bk, 2, 2, maxAnisotropy, true));

  // Organic alpha-cutout evergreen pine bough texture (full jagged layered conifer silhouette!)
  const [pb, pbctx] = makeCanvas(256, 384);
  pbctx.clearRect(0, 0, 256, 384);
  // Central dark trunk spine
  pbctx.fillStyle = '#3b2c1f';
  pbctx.fillRect(120, 72, 16, 312);
  // Draw ~22 overlapping drooping evergreen branch tiers from bottom to tip
  for (let row = 0; row < 20; row++) {
    const frac = row / 19; // 0 bottom, 1 top
    const cy = 350 - frac * 316;
    const span = (1 - frac * 0.88) * 114 + 14;
    const boughs = Math.max(4, Math.round(12 - frac * 7));
    for (let k = -boughs; k <= boughs; k++) {
      const side = k / boughs;
      const bx = 128 + side * span * (0.72 + Math.random() * 0.34);
      const droop = (Math.abs(side) * 26 + 8) * (1 - frac * 0.45);
      const needleLen = (18 + Math.random() * 14) * (1 - frac * 0.38);
      const g = Math.floor(62 + frac * 36 + (Math.abs(side) * 18) + (Math.random() - 0.5) * 20);
      const r = Math.floor(24 + frac * 18 + (Math.random() - 0.5) * 12);
      const b = Math.floor(28 + frac * 12 + (Math.random() - 0.5) * 10);
      pbctx.strokeStyle = `rgb(${r},${g},${b})`;
      pbctx.lineWidth = 4.5 + Math.random() * 3.5;
      pbctx.lineCap = 'round';
      pbctx.beginPath();
      pbctx.moveTo(128 + side * 8, cy - 6);
      pbctx.quadraticCurveTo(128 + side * span * 0.55, cy + droop * 0.45, bx, cy + droop);
      pbctx.stroke();

      // Fine radiating pine needle sprays along each drooping bough
      const sprays = 7;
      for (let s = 0; s < sprays; s++) {
        const st = s / (sprays - 1);
        const sx = THREE.MathUtils.lerp(128 + side * 8, bx, st);
        const sy = THREE.MathUtils.lerp(cy - 6, cy + droop, st);
        const ang = (Math.random() - 0.5) * 1.4;
        pbctx.strokeStyle = `rgba(${r + 12},${g + 22},${b + 8},0.94)`;
        pbctx.lineWidth = 2.6;
        pbctx.beginPath();
        pbctx.moveTo(sx, sy);
        pbctx.lineTo(sx + Math.sin(ang) * needleLen * 0.75, sy + Math.abs(Math.cos(ang)) * needleLen * 0.65);
        pbctx.stroke();
      }
    }
  }
  const pineBranch = track(new THREE.CanvasTexture(pb));
  pineBranch.colorSpace = THREE.SRGBColorSpace;
  pineBranch.anisotropy = maxAnisotropy;

  // Organic alpha-cutout crimson autumn maple leaf cluster
  const [ml, mlctx] = makeCanvas(256, 256);
  mlctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 165; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * 98;
    const lx = 128 + Math.cos(ang) * rad;
    const ly = 128 + Math.sin(ang) * rad;
    const sz = 11 + Math.random() * 14;
    const huePick = Math.random();
    const col =
      huePick < 0.38
        ? '#9d241b'
        : huePick < 0.68
          ? '#c4421d'
          : huePick < 0.88
            ? '#d96f24'
            : '#6f1814';
    mlctx.save();
    mlctx.translate(lx, ly);
    mlctx.rotate(Math.random() * Math.PI * 2);
    mlctx.fillStyle = col;
    mlctx.beginPath();
    mlctx.moveTo(0, -sz);
    mlctx.lineTo(sz * 0.65, -sz * 0.25);
    mlctx.lineTo(sz * 0.9, sz * 0.25);
    mlctx.lineTo(0, sz * 0.65);
    mlctx.lineTo(-sz * 0.9, sz * 0.25);
    mlctx.lineTo(-sz * 0.65, -sz * 0.25);
    mlctx.closePath();
    mlctx.fill();
    mlctx.restore();
  }
  const mapleLeaf = track(new THREE.CanvasTexture(ml));
  mapleLeaf.colorSpace = THREE.SRGBColorSpace;
  mapleLeaf.anisotropy = maxAnisotropy;

  // Organic alpha-cutout roadside olive shrub cluster
  const [bf, bfctx] = makeCanvas(256, 192);
  bfctx.clearRect(0, 0, 256, 192);
  for (let i = 0; i < 140; i++) {
    const ang = Math.random() * Math.PI * 2;
    const radX = Math.sqrt(Math.random()) * 102;
    const radY = Math.sqrt(Math.random()) * 72;
    const lx = 128 + Math.cos(ang) * radX;
    const ly = 114 + Math.sin(ang) * radY * 0.82;
    if (ly > 186) continue;
    const g = 74 + Math.floor(Math.random() * 44);
    const r = 42 + Math.floor(Math.random() * 28);
    const b = 32 + Math.floor(Math.random() * 18);
    bfctx.fillStyle = `rgb(${r},${g},${b})`;
    bfctx.beginPath();
    bfctx.ellipse(lx, ly, 10 + Math.random() * 12, 7 + Math.random() * 9, Math.random() * Math.PI, 0, Math.PI * 2);
    bfctx.fill();
  }
  const bushFoliage = track(new THREE.CanvasTexture(bf));
  bushFoliage.colorSpace = THREE.SRGBColorSpace;
  bushFoliage.anisotropy = maxAnisotropy;

  // Animated water ripple bump map
  const [wb, wbctx] = makeCanvas(256, 256);
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 10 + Math.random() * 28;
    const ry = 2 + Math.random() * 5;
    wbctx.fillStyle = Math.random() > 0.5 ? 'rgba(215,215,215,0.22)' : 'rgba(55,55,55,0.22)';
    wbctx.beginPath();
    wbctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    wbctx.fill();
  }
  const waterBump = track(finishTexture(wb, 8, 4, maxAnisotropy, false));

  // Iconic Black-and-White Police Interceptor white door panel (gold/blue shield + bold black POLICE lettering)
  const [clv, clvctx] = makeCanvas(1024, 384);
  const doorGrad = clvctx.createLinearGradient(0, 0, 0, 384);
  doorGrad.addColorStop(0, '#f4f7fa');
  doorGrad.addColorStop(0.55, '#eaedf2');
  doorGrad.addColorStop(1, '#d2d8e0');
  clvctx.fillStyle = doorGrad;
  clvctx.fillRect(0, 0, 1024, 384);
  // Subtle realistic lower body crease & road-dust shading near rocker
  clvctx.fillStyle = 'rgba(20,24,30,0.08)';
  clvctx.fillRect(0, 290, 1024, 10);
  clvctx.fillStyle = 'rgba(255,255,255,0.45)';
  clvctx.fillRect(0, 286, 1024, 4);
  // Fine vertical door shut-line seam
  clvctx.fillStyle = 'rgba(15,20,28,0.48)';
  clvctx.fillRect(496, 0, 5, 384);
  // Glossy bottom trim molding strip
  clvctx.fillStyle = '#13171e';
  clvctx.fillRect(0, 356, 1024, 28);
  // Detailed Department Shield Badge on front door
  clvctx.save();
  clvctx.translate(225, 198);
  clvctx.fillStyle = '#111827';
  clvctx.beginPath();
  clvctx.moveTo(0, -108);
  clvctx.lineTo(86, -80);
  clvctx.lineTo(74, 28);
  clvctx.quadraticCurveTo(50, 92, 0, 118);
  clvctx.quadraticCurveTo(-50, 92, -74, 28);
  clvctx.lineTo(-86, -80);
  clvctx.closePath();
  clvctx.fill();
  clvctx.lineWidth = 10;
  clvctx.strokeStyle = '#d4af37';
  clvctx.stroke();
  // Inner navy seal field
  clvctx.fillStyle = '#17345a';
  clvctx.beginPath();
  clvctx.moveTo(0, -86);
  clvctx.lineTo(66, -64);
  clvctx.lineTo(56, 22);
  clvctx.quadraticCurveTo(36, 72, 0, 94);
  clvctx.quadraticCurveTo(-36, 72, -56, 22);
  clvctx.lineTo(-66, -64);
  clvctx.closePath();
  clvctx.fill();
  // Gold central star/seal emblem
  clvctx.fillStyle = '#e5b83b';
  clvctx.beginPath();
  clvctx.arc(0, -4, 34, 0, Math.PI * 2);
  clvctx.fill();
  clvctx.fillStyle = '#17345a';
  clvctx.beginPath();
  clvctx.arc(0, -4, 22, 0, Math.PI * 2);
  clvctx.fill();
  clvctx.fillStyle = '#f8fafc';
  clvctx.font = 'bold 20px sans-serif';
  clvctx.textAlign = 'center';
  clvctx.fillText('METRO', 0, -50);
  clvctx.fillStyle = '#fde68a';
  clvctx.font = 'bold 17px sans-serif';
  clvctx.fillText('95', 0, 2);
  clvctx.restore();
  // Bold iconic black POLICE door lettering
  clvctx.save();
  clvctx.fillStyle = '#0e1217';
  clvctx.textAlign = 'left';
  clvctx.textBaseline = 'middle';
  clvctx.transform(1, 0, -0.14, 1, 0, 0);
  clvctx.font = '900 132px "Arial Black", Impact, sans-serif';
  clvctx.fillText('POLICE', 392, 198);
  clvctx.restore();
  const copLivery = track(new THREE.CanvasTexture(clv));
  copLivery.colorSpace = THREE.SRGBColorSpace;
  copLivery.anisotropy = maxAnisotropy;

  // Transparent rear quarter-panel "911" emergency decal for black police fenders
  const [cq, cqctx] = makeCanvas(256, 128);
  cqctx.clearRect(0, 0, 256, 128);
  cqctx.fillStyle = 'rgba(235,240,248,0.92)';
  cqctx.font = 'bold 20px sans-serif';
  cqctx.textAlign = 'center';
  cqctx.fillText('DIAL', 128, 30);
  cqctx.fillStyle = '#f8fafc';
  cqctx.font = '900 72px "Arial Black", Impact, sans-serif';
  cqctx.fillText('911', 128, 92);
  cqctx.fillStyle = '#ef4444';
  cqctx.fillRect(62, 102, 132, 7);
  const copQuarterDecal = track(new THREE.CanvasTexture(cq));
  copQuarterDecal.colorSpace = THREE.SRGBColorSpace;
  copQuarterDecal.anisotropy = maxAnisotropy;

  // Photorealistic radial grooved tire tread + bump map
  const [trc, trctx] = makeCanvas(256, 256);
  const [trb, trbctx] = makeCanvas(256, 256);
  trctx.fillStyle = '#181b20';
  trctx.fillRect(0, 0, 256, 256);
  trbctx.fillStyle = '#404040';
  trbctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 22) {
    // Raised rubber tread blocks
    trctx.fillStyle = '#252930';
    trbctx.fillStyle = '#e0e0e0';
    [10, 62, 114, 166, 212].forEach((x, idx) => {
      const w = idx === 4 ? 32 : 40;
      const off = idx % 2 === 0 ? 0 : 10;
      trctx.fillRect(x, (y + off) % 256, w, 15);
      trbctx.fillRect(x, (y + off) % 256, w, 15);
    });
  }
  // Circumferential rain grooves
  [54, 106, 158, 206].forEach((gx) => {
    trctx.fillStyle = '#0d0f12';
    trctx.fillRect(gx, 0, 6, 256);
    trbctx.fillStyle = '#121212';
    trbctx.fillRect(gx, 0, 6, 256);
  });
  const tireTread = track(finishTexture(trc, 1, 2, maxAnisotropy, true));
  const tireTreadBump = track(finishTexture(trb, 1, 2, maxAnisotropy, false));

  // Dark metallic honeycomb automotive grille mesh
  const [grc, grilleCtx] = makeCanvas(256, 128);
  grilleCtx.fillStyle = '#0b0e12';
  grilleCtx.fillRect(0, 0, 256, 128);
  grilleCtx.strokeStyle = '#38404a';
  grilleCtx.lineWidth = 3;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 18; col++) {
      const cx = col * 16 + (row % 2 === 0 ? 0 : 8);
      const cy = row * 14;
      grilleCtx.beginPath();
      grilleCtx.moveTo(cx + 4, cy);
      grilleCtx.lineTo(cx + 12, cy);
      grilleCtx.lineTo(cx + 16, cy + 7);
      grilleCtx.lineTo(cx + 12, cy + 14);
      grilleCtx.lineTo(cx + 4, cy + 14);
      grilleCtx.lineTo(cx, cy + 7);
      grilleCtx.closePath();
      grilleCtx.stroke();
    }
  }
  const grilleMesh = track(finishTexture(grc, 2, 1, maxAnisotropy, true));

  // Sleek modern sedan trapezoidal chrome-louvered lower grille (Malibu-style front fascia!)
  const [mgc, mgt] = makeCanvas(512, 160);
  mgt.fillStyle = '#0c0f14';
  mgt.fillRect(0, 0, 512, 160);
  // Recessed dark mesh backing
  mgt.strokeStyle = '#202630';
  mgt.lineWidth = 2;
  for (let x = 0; x < 512; x += 14) {
    mgt.beginPath();
    mgt.moveTo(x, 0);
    mgt.lineTo(x, 160);
    mgt.stroke();
  }
  // Crisp horizontal bright chrome louver bars
  [30, 68, 106, 140].forEach((ly) => {
    const barGrad = mgt.createLinearGradient(0, ly - 5, 0, ly + 6);
    barGrad.addColorStop(0, '#f8fafc');
    barGrad.addColorStop(0.5, '#94a3b8');
    barGrad.addColorStop(1, '#334155');
    mgt.fillStyle = barGrad;
    mgt.fillRect(10, ly - 4, 492, 9);
  });
  // Bright outer chrome frame trim
  mgt.strokeStyle = '#e2e8f0';
  mgt.lineWidth = 8;
  mgt.strokeRect(4, 4, 504, 152);
  const modernGrille = track(new THREE.CanvasTexture(mgc));
  modernGrille.colorSpace = THREE.SRGBColorSpace;
  modernGrille.anisotropy = maxAnisotropy;

  // Classic Interceptor halogen reflector headlight with amber corner turn signal
  const [hlc, hlctx] = makeCanvas(256, 96);
  hlctx.fillStyle = '#b9c4d1';
  hlctx.fillRect(0, 0, 256, 96);
  // Fluted chrome reflector background
  for (let x = 0; x < 200; x += 12) {
    hlctx.fillStyle = x % 24 === 0 ? '#eef2f7' : '#a8b3c0';
    hlctx.fillRect(x, 6, 10, 84);
  }
  const hlGrad = hlctx.createRadialGradient(104, 48, 4, 104, 48, 44);
  hlGrad.addColorStop(0, '#ffffff');
  hlGrad.addColorStop(0.45, '#fff3c4');
  hlGrad.addColorStop(0.85, '#cbd5e1');
  hlGrad.addColorStop(1, '#64748b');
  hlctx.fillStyle = hlGrad;
  hlctx.beginPath();
  hlctx.arc(104, 48, 44, 0, Math.PI * 2);
  hlctx.fill();
  // Amber outer turn-signal corner lens
  const ambGrad = hlctx.createLinearGradient(192, 0, 252, 0);
  ambGrad.addColorStop(0, '#f59e0b');
  ambGrad.addColorStop(0.6, '#d97706');
  ambGrad.addColorStop(1, '#92400e');
  hlctx.fillStyle = ambGrad;
  hlctx.fillRect(192, 8, 56, 80);
  hlctx.strokeStyle = '#334155';
  hlctx.lineWidth = 6;
  hlctx.strokeRect(3, 3, 250, 90);
  const headlightLens = track(new THREE.CanvasTexture(hlc));
  headlightLens.colorSpace = THREE.SRGBColorSpace;
  headlightLens.anisotropy = maxAnisotropy;

  // Modern sleek dark-housing projector headlight with sharp LED DRL eyebrow
  const [hlm, hlmctx] = makeCanvas(256, 84);
  hlmctx.fillStyle = '#0e131b';
  hlmctx.fillRect(0, 0, 256, 84);
  const proj = hlmctx.createRadialGradient(96, 42, 4, 96, 42, 32);
  proj.addColorStop(0, '#ffffff');
  proj.addColorStop(0.4, '#e0f2fe');
  proj.addColorStop(0.75, '#475569');
  proj.addColorStop(1, '#0f172a');
  hlmctx.fillStyle = proj;
  hlmctx.beginPath();
  hlmctx.arc(96, 42, 32, 0, Math.PI * 2);
  hlmctx.fill();
  hlmctx.fillStyle = '#f8fafc';
  hlmctx.fillRect(8, 66, 200, 8);
  hlmctx.fillStyle = '#f59e0b';
  hlmctx.fillRect(212, 16, 36, 52);
  const headlightModern = track(new THREE.CanvasTexture(hlm));
  headlightModern.colorSpace = THREE.SRGBColorSpace;
  headlightModern.anisotropy = maxAnisotropy;

  // Multi-element sculpted LED taillight strip
  const [tlc, tlctx] = makeCanvas(256, 96);
  tlctx.fillStyle = '#1e0b0d';
  tlctx.fillRect(0, 0, 256, 96);
  tlctx.fillStyle = '#dc2626';
  tlctx.fillRect(12, 16, 232, 26);
  tlctx.fillStyle = '#ff4d4d';
  tlctx.fillRect(18, 22, 148, 14);
  tlctx.fillStyle = '#f59e0b';
  tlctx.fillRect(178, 22, 56, 14);
  tlctx.fillStyle = '#f1f5f9';
  tlctx.fillRect(18, 56, 86, 16);
  tlctx.fillStyle = '#b91c1c';
  tlctx.fillRect(114, 54, 124, 20);
  const taillightLens = track(new THREE.CanvasTexture(tlc));
  taillightLens.colorSpace = THREE.SRGBColorSpace;
  taillightLens.anisotropy = maxAnisotropy;

  // Realistic stamped alpine license plate
  const [lpc, lpctx] = makeCanvas(256, 128);
  lpctx.fillStyle = '#eef2f6';
  lpctx.fillRect(0, 0, 256, 128);
  lpctx.strokeStyle = '#1e3a5f';
  lpctx.lineWidth = 8;
  lpctx.strokeRect(4, 4, 248, 120);
  lpctx.fillStyle = '#1d4ed8';
  lpctx.fillRect(8, 8, 240, 26);
  lpctx.fillStyle = '#f8fafc';
  lpctx.font = 'bold 16px sans-serif';
  lpctx.textAlign = 'center';
  lpctx.fillText('CASCADE · STATE', 128, 27);
  lpctx.fillStyle = '#0f172a';
  lpctx.font = 'bold 50px monospace';
  lpctx.fillText('95-HLV', 128, 92);
  const licensePlate = track(new THREE.CanvasTexture(lpc));
  licensePlate.colorSpace = THREE.SRGBColorSpace;
  licensePlate.anisotropy = maxAnisotropy;

  // Cross-drilled metallic brake rotor
  const [brc2, brctx2] = makeCanvas(256, 256);
  brctx2.fillStyle = '#707882';
  brctx2.beginPath();
  brctx2.arc(128, 128, 120, 0, Math.PI * 2);
  brctx2.fill();
  brctx2.strokeStyle = '#9aa3ad';
  brctx2.lineWidth = 3;
  for (let r = 56; r <= 112; r += 8) {
    brctx2.beginPath();
    brctx2.arc(128, 128, r, 0, Math.PI * 2);
    brctx2.stroke();
  }
  brctx2.fillStyle = '#262b33';
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    for (const rr of [70, 92, 108]) {
      brctx2.beginPath();
      brctx2.arc(128 + Math.cos(ang + rr * 0.01) * rr, 128 + Math.sin(ang + rr * 0.01) * rr, 3.2, 0, Math.PI * 2);
      brctx2.fill();
    }
  }
  brctx2.fillStyle = '#313740';
  brctx2.beginPath();
  brctx2.arc(128, 128, 46, 0, Math.PI * 2);
  brctx2.fill();
  const brakeRotor = track(new THREE.CanvasTexture(brc2));
  brakeRotor.colorSpace = THREE.SRGBColorSpace;
  brakeRotor.anisotropy = maxAnisotropy;

  // Linear asphalt roughness map (polished darker tire tracks reflect sunlight, coarse aggregate stays matte!)
  const [arc, arctx] = makeCanvas(512, 512);
  arctx.fillStyle = '#cfcfcf';
  arctx.fillRect(0, 0, 512, 512);
  drawNoise(arctx, 512, 512, 8500, 0.22, true);
  drawNoise(arctx, 512, 512, 6500, 0.18, false);
  [88, 172, 340, 424].forEach((tx) => {
    const rGrad = arctx.createLinearGradient(tx - 28, 0, tx + 28, 0);
    rGrad.addColorStop(0, 'rgba(90,90,90,0)');
    rGrad.addColorStop(0.5, 'rgba(82,82,82,0.68)');
    rGrad.addColorStop(1, 'rgba(90,90,90,0)');
    arctx.fillStyle = rGrad;
    arctx.fillRect(tx - 28, 0, 56, 512);
  });
  // Subtle damp/tar glossy patches
  for (let i = 0; i < 8; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const pr = 22 + Math.random() * 44;
    const pg = arctx.createRadialGradient(px, py, 2, px, py, pr);
    pg.addColorStop(0, 'rgba(65,65,65,0.48)');
    pg.addColorStop(1, 'rgba(65,65,65,0)');
    arctx.fillStyle = pg;
    arctx.beginPath();
    arctx.arc(px, py, pr, 0, Math.PI * 2);
    arctx.fill();
  }
  const asphaltRoughness = track(finishTexture(arc, 14, 14, maxAnisotropy, false));

  // Fine-grain charcoal automotive leather / soft-touch dashboard texture + bump
  const [ldc, ldctx] = makeCanvas(256, 256);
  const [lbc, lbctx] = makeCanvas(256, 256);
  ldctx.fillStyle = '#181c22';
  ldctx.fillRect(0, 0, 256, 256);
  lbctx.fillStyle = '#707070';
  lbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 0.8 + Math.random() * 1.4;
    const d = 18 + Math.floor(Math.random() * 22);
    ldctx.fillStyle = `rgba(${d},${d + 2},${d + 5},0.55)`;
    ldctx.fillRect(x, y, r, r);
    const bv = 95 + Math.floor(Math.random() * 90);
    lbctx.fillStyle = `rgba(${bv},${bv},${bv},0.6)`;
    lbctx.fillRect(x, y, r, r);
  }
  // Subtle tailored dashboard seam & stitch line
  ldctx.strokeStyle = '#0e1116';
  ldctx.lineWidth = 2;
  ldctx.beginPath();
  ldctx.moveTo(0, 128);
  ldctx.lineTo(256, 128);
  ldctx.stroke();
  ldctx.setLineDash([5, 5]);
  ldctx.strokeStyle = 'rgba(180,190,205,0.28)';
  ldctx.lineWidth = 1.5;
  ldctx.beginPath();
  ldctx.moveTo(0, 120);
  ldctx.lineTo(256, 120);
  ldctx.stroke();
  ldctx.setLineDash([]);
  const leatherDash = track(finishTexture(ldc, 2, 2, maxAnisotropy, true));
  const leatherBump = track(finishTexture(lbc, 2, 2, maxAnisotropy, false));

  return {
    asphalt,
    sidewalk,
    bankFacade,
    brickWarm,
    concreteWall,
    glassOffice,
    containerBlue,
    containerRed,
    containerOlive,
    woodCrate,
    plazaTile,
    roadStripe,
    hazardStripe,
    contactShadow,
    muzzleFlare,
    smokePuff,
    rockCliff,
    woodSiding,
    corrugatedMetal,
    guardrail,
    chainLink,
    chevronSign,
    highwaySignMain,
    highwaySignFork,
    lodgeSign,
    gaugeCluster,
    markerEnemy,
    markerAlly,
    markerVip,
    asphaltBump,
    terrainGrass,
    terrainBump,
    rockBump,
    barkTex,
    pineBranch,
    mapleLeaf,
    bushFoliage,
    waterBump,
    copLivery,
    copQuarterDecal,
    tireTread,
    tireTreadBump,
    grilleMesh,
    modernGrille,
    headlightLens,
    headlightModern,
    taillightLens,
    licensePlate,
    brakeRotor,
    asphaltRoughness,
    leatherDash,
    leatherBump,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
