/**
 * Photorealistic Canvas Moon Renderer.
 * Simulates real lunar phase (crescent, quarter, gibbous, full),
 * terminator curve geometry, lunar maria/craters, and sky-relative tilt.
 */
export class MoonRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.textureCanvas = document.createElement('canvas');
    this.textureCanvas.width = 300;
    this.textureCanvas.height = 300;
    this.hasBuiltTexture = false;
    this.buildLunarTexture();
  }

  /**
   * Pre-renders procedural lunar maria (seas), craters, and surface details
   * to give the simulated moon realistic depth and recognizable surface features.
   */
  buildLunarTexture() {
    const tCtx = this.textureCanvas.getContext('2d');
    const w = this.textureCanvas.width;
    const h = this.textureCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 4;

    tCtx.clearRect(0, 0, w, h);

    // 1. Base lunar regolith gradient (silvery-grey, brighter in highlands)
    const baseGrad = tCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
    baseGrad.addColorStop(0, '#f0ede6');
    baseGrad.addColorStop(0.7, '#dcd8cf');
    baseGrad.addColorStop(1, '#aba79f');

    tCtx.beginPath();
    tCtx.arc(cx, cy, r, 0, Math.PI * 2);
    tCtx.fillStyle = baseGrad;
    tCtx.fill();

    // Clip all features to the lunar disc
    tCtx.save();
    tCtx.beginPath();
    tCtx.arc(cx, cy, r, 0, Math.PI * 2);
    tCtx.clip();

    // 2. Procedural Lunar Maria (Dark basaltic plains: Oceanus Procellarum, Mare Tranquillitatis, Mare Imbrium)
    const maria = [
      { x: cx - 45, y: cy - 25, rx: 55, ry: 45, angle: 0.2, alpha: 0.38 }, // Oceanus Procellarum
      { x: cx - 20, y: cy - 50, rx: 35, ry: 25, angle: -0.1, alpha: 0.35 }, // Mare Imbrium
      { x: cx + 35, y: cy - 10, rx: 30, ry: 22, angle: 0.3, alpha: 0.40 },  // Mare Serenitatis
      { x: cx + 45, y: cy + 12, rx: 32, ry: 24, angle: -0.2, alpha: 0.42 }, // Mare Tranquillitatis
      { x: cx + 55, y: cy + 38, rx: 25, ry: 18, angle: 0.1, alpha: 0.36 },  // Mare Fecunditatis
      { x: cx - 35, y: cy + 30, rx: 28, ry: 20, angle: 0.4, alpha: 0.34 },  // Mare Nubium
      { x: cx - 15, y: cy + 20, rx: 22, ry: 15, angle: -0.3, alpha: 0.30 }, // Mare Cognitum
      { x: cx + 65, y: cy - 28, rx: 18, ry: 18, angle: 0, alpha: 0.45 }     // Mare Crisium (isolated oval)
    ];

    maria.forEach(m => {
      tCtx.save();
      tCtx.translate(m.x, m.y);
      tCtx.rotate(m.angle);
      const mGrad = tCtx.createRadialGradient(0, 0, 0, 0, 0, m.rx);
      mGrad.addColorStop(0, `rgba(45, 48, 55, ${m.alpha})`);
      mGrad.addColorStop(0.7, `rgba(60, 65, 75, ${m.alpha * 0.7})`);
      mGrad.addColorStop(1, 'rgba(100, 105, 115, 0)');

      tCtx.beginPath();
      tCtx.scale(1, m.ry / m.rx);
      tCtx.arc(0, 0, m.rx, 0, Math.PI * 2);
      tCtx.fillStyle = mGrad;
      tCtx.fill();
      tCtx.restore();
    });

    // 3. Prominent impact craters & bright ray systems (Tycho, Copernicus, Kepler)
    // Tycho in south with bright rays
    const tychoX = cx - 12;
    const tychoY = cy + 70;
    const rayGrad = tCtx.createRadialGradient(tychoX, tychoY, 0, tychoX, tychoY, 120);
    rayGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    rayGrad.addColorStop(0.1, 'rgba(255, 255, 255, 0.25)');
    rayGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    tCtx.fillStyle = rayGrad;
    tCtx.beginPath();
    tCtx.arc(tychoX, tychoY, 120, 0, Math.PI * 2);
    tCtx.fill();

    // Copernicus crater
    const copX = cx - 25;
    const copY = cy - 10;
    const copGrad = tCtx.createRadialGradient(copX, copY, 0, copX, copY, 35);
    copGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    copGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    tCtx.fillStyle = copGrad;
    tCtx.beginPath();
    tCtx.arc(copX, copY, 35, 0, Math.PI * 2);
    tCtx.fill();

    // Crater rims
    const craters = [
      { x: tychoX, y: tychoY, r: 6 },
      { x: copX, y: copY, r: 8 },
      { x: cx - 45, y: cy - 8, r: 5 }, // Kepler
      { x: cx + 18, y: cy - 40, r: 5 }, // Aristoteles
      { x: cx + 22, y: cy + 42, r: 6 }  // Theophilus
    ];

    craters.forEach(c => {
      tCtx.beginPath();
      tCtx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      tCtx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      tCtx.lineWidth = 1.2;
      tCtx.stroke();

      tCtx.beginPath();
      tCtx.arc(c.x + 0.5, c.y + 0.5, c.r - 1.5, 0, Math.PI * 2);
      tCtx.fillStyle = 'rgba(40, 42, 48, 0.4)';
      tCtx.fill();
    });

    // 4. Lunar Limb Darkening (subtle falloff at edge)
    const limbGrad = tCtx.createRadialGradient(cx, cy, r * 0.75, cx, cy, r);
    limbGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    limbGrad.addColorStop(0.9, 'rgba(15, 18, 25, 0.25)');
    limbGrad.addColorStop(1, 'rgba(10, 12, 18, 0.65)');
    tCtx.fillStyle = limbGrad;
    tCtx.beginPath();
    tCtx.arc(cx, cy, r, 0, Math.PI * 2);
    tCtx.fill();

    tCtx.restore();
    this.hasBuiltTexture = true;
  }

  /**
   * Renders the Moon with exact live phase and tilt.
   *
   * @param {Object} options
   * @param {number} options.x - Center X on canvas
   * @param {number} options.y - Center Y on canvas
   * @param {number} options.radius - Render radius in pixels
   * @param {number} options.phaseDegrees - 0 to 360 (0=New, 90=First Quarter, 180=Full, 270=Third Quarter)
   * @param {number} options.brightLimbAngle - Tilt of the bright limb in radians (direction to Sun)
   * @param {boolean} options.glow - Whether to render ethereal moonlight glow
   */
  render({ x, y, radius = 50, phaseDegrees = 120, brightLimbAngle = 0, glow = true }) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);

    // Rotate so the crescent tilts realistically matching the sky
    // If brightLimbAngle is provided, rotate by (brightLimbAngle - Math.PI / 2)
    // because standard drawing puts the bright limb on the right (phase 0..180)
    ctx.rotate(brightLimbAngle - Math.PI / 2);

    // 1. Ethereal Lunar Aura / Glow
    if (glow) {
      const phaseNorm = 1 - Math.abs(180 - phaseDegrees) / 180; // 0 at new, 1 at full
      const glowR = radius * (1.8 + phaseNorm * 0.8);
      const aura = ctx.createRadialGradient(0, 0, radius * 0.8, 0, 0, glowR);
      aura.addColorStop(0, `rgba(220, 235, 255, ${0.15 + phaseNorm * 0.25})`);
      aura.addColorStop(0.5, `rgba(160, 200, 255, ${0.05 + phaseNorm * 0.12})`);
      aura.addColorStop(1, 'rgba(100, 150, 255, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Base Dark Moon Disk (Earthshine / unilluminated side)
    // Even the dark side of the moon is faintly visible against deep space (Earthshine)
    const earthshineGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    earthshineGrad.addColorStop(0, 'rgba(25, 28, 38, 0.95)');
    earthshineGrad.addColorStop(1, 'rgba(12, 14, 20, 0.98)');
    ctx.fillStyle = earthshineGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle edge rim for the dark side so user can see moon outline in AR
    ctx.strokeStyle = 'rgba(140, 170, 210, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 3. Render Illuminated Phase with Precise Terminator Geometry
    // Normalize phase: 0 = New, 180 = Full, 360 = New
    const phase = (phaseDegrees % 360 + 360) % 360;
    const isWaxing = phase < 180; // Waxing: bright side on right; Waning: bright side on left

    // Phase angle in radians for terminator calculation
    // phase = 0: fraction = 0 (New)
    // phase = 90: fraction = 0.5 (Half)
    // phase = 180: fraction = 1.0 (Full)
    // phase = 270: fraction = 0.5 (Half)
    const rad = phase * (Math.PI / 180);
    // semi-minor axis factor of the terminator ellipse: cos(rad)
    // Ranges from +1 (New) to 0 (Quarter) to -1 (Full)
    const termFactor = Math.cos(rad);

    ctx.save();
    // Create illuminated clipping mask
    ctx.beginPath();

    if (isWaxing) {
      // Waxing: Bright side is on the positive X half (right hemisphere: -PI/2 to PI/2)
      ctx.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2, false);
      // Return along the terminator ellipse from +Y to -Y
      // The terminator ellipse has radius x = -radius * termFactor
      const termX = -radius * termFactor;
      ctx.ellipse(0, 0, Math.abs(termX), radius, 0, Math.PI / 2, -Math.PI / 2, termFactor < 0);
    } else {
      // Waning: Bright side is on the negative X half (left hemisphere: PI/2 to 3*PI/2)
      ctx.arc(0, 0, radius, Math.PI / 2, -Math.PI / 2, false);
      // Return along the terminator ellipse from -Y to +Y
      const termX = radius * termFactor;
      ctx.ellipse(0, 0, Math.abs(termX), radius, 0, -Math.PI / 2, Math.PI / 2, termFactor > 0);
    }

    ctx.closePath();
    ctx.clip();

    // Draw the high-resolution pre-rendered lunar texture inside the illuminated mask
    ctx.drawImage(this.textureCanvas, -radius, -radius, radius * 2, radius * 2);

    // Sunlight direct illumination overlay
    const sunGleam = ctx.createLinearGradient(
      isWaxing ? radius : -radius, 0,
      isWaxing ? -radius : radius, 0
    );
    sunGleam.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
    sunGleam.addColorStop(0.7, 'rgba(255, 250, 240, 0.05)');
    sunGleam.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    ctx.fillStyle = sunGleam;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 4. Soft terminator penumbra shadow blur
    // The line between light and shadow on the real moon has soft micro-roughness
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
