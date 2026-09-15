/**
 * AR Projector Engine.
 * Converts celestial spherical coordinates (Azimuth, Altitude)
 * relative to camera view vector (Heading, Pitch, Roll) into 2D viewport coordinates.
 * Computes off-screen perimeter guidance vectors and lock-on state.
 */
export class ARProjector {
  constructor() {
    // Typical mobile camera field of view in portrait mode
    this.horizontalFOV = 62; // degrees
    this.verticalFOV = 78;   // degrees
    this.lockOnThreshold = 3.8; // degrees of angular separation for lock-on
  }

  setFOV(hFov, vFov) {
    this.horizontalFOV = hFov;
    this.verticalFOV = vFov;
  }

  /**
   * Project celestial target onto screen
   *
   * @param {Object} target - { azimuth, altitude } in degrees
   * @param {Object} camera - { heading, pitch, roll } in degrees
   * @param {number} viewWidth - Screen width in px
   * @param {number} viewHeight - Screen height in px
   */
  project(target, camera, viewWidth, viewHeight) {
    // 1. Calculate delta Azimuth (accounting for 360° wrap-around)
    let deltaAz = target.azimuth - camera.heading;
    while (deltaAz < -180) deltaAz += 360;
    while (deltaAz > 180) deltaAz -= 360;

    // 2. Calculate delta Altitude
    const deltaAlt = target.altitude - camera.pitch;

    // 3. Exact spherical angular separation (great-circle distance)
    const tAltRad = target.altitude * (Math.PI / 180);
    const cAltRad = camera.pitch * (Math.PI / 180);
    const dAzRad = deltaAz * (Math.PI / 180);

    const cosAngle = Math.sin(tAltRad) * Math.sin(cAltRad) +
                     Math.cos(tAltRad) * Math.cos(cAltRad) * Math.cos(dAzRad);
    // Clamp to [-1, 1] to avoid Math.acos NaN
    const clampedCos = Math.max(-1, Math.min(1, cosAngle));
    const angularSeparation = Math.acos(clampedCos) * (180 / Math.PI);

    // 4. Check if target is in front of the camera (within 90° hemisphere)
    const isInFront = Math.abs(deltaAz) < 90;

    // 5. Projected 2D screen coordinates
    // Using tangent projection for camera perspective
    const halfHFovRad = (this.horizontalFOV / 2) * (Math.PI / 180);
    const halfVFovRad = (this.verticalFOV / 2) * (Math.PI / 180);

    const projX = Math.tan(deltaAz * (Math.PI / 180)) / Math.tan(halfHFovRad);
    const projY = Math.tan(deltaAlt * (Math.PI / 180)) / Math.tan(halfVFovRad);

    const screenX = (viewWidth / 2) + projX * (viewWidth / 2);
    const screenY = (viewHeight / 2) - projY * (viewHeight / 2); // invert Y for screen space

    const isVisibleInFrustum = isInFront &&
      screenX >= 0 && screenX <= viewWidth &&
      screenY >= 0 && screenY <= viewHeight;

    const isLockedOn = angularSeparation <= this.lockOnThreshold;

    // 6. Perimeter guidance indicator (for when target is outside frustum)
    const perimeterGuide = this.calculatePerimeterPosition(
      deltaAz,
      deltaAlt,
      viewWidth,
      viewHeight
    );

    // 7. Human-friendly turn directions
    const guidance = this.getGuidanceText(deltaAz, deltaAlt);

    return {
      screenX,
      screenY,
      isVisibleInFrustum,
      isLockedOn,
      angularSeparation,
      deltaAzimuth: deltaAz,
      deltaAltitude: deltaAlt,
      perimeterGuide,
      guidance
    };
  }

  /**
   * Calculates the position on the screen border to place the guidance arrow
   */
  calculatePerimeterPosition(deltaAz, deltaAlt, width, height) {
    const cx = width / 2;
    const cy = height / 2;
    const margin = 48; // Margin from screen edge in px

    // Direction vector in screen space (X: right positive, Y: down positive)
    const dirX = deltaAz;
    const dirY = -deltaAlt; // Invert altitude so positive altitude (sky) goes upwards (-Y)

    // Angle of target vector relative to screen center
    const angle = Math.atan2(dirY, dirX);

    // Ray-box intersection with screen rect bounded by margins
    const halfW = Math.max(20, cx - margin);
    const halfH = Math.max(20, cy - margin);

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    let t = Infinity;
    if (Math.abs(cosA) > 1e-6) {
      const tx = (cosA > 0 ? halfW : -halfW) / cosA;
      if (tx > 0 && Math.abs(tx * sinA) <= halfH + 0.5) {
        t = tx;
      }
    }
    if (Math.abs(sinA) > 1e-6) {
      const ty = (sinA > 0 ? halfH : -halfH) / sinA;
      if (ty > 0 && Math.abs(ty * cosA) <= halfW + 0.5 && ty < t) {
        t = ty;
      }
    }

    if (!isFinite(t)) t = Math.min(halfW, halfH);

    return {
      x: cx + cosA * t,
      y: cy + sinA * t,
      angleRad: angle,
      angleDeg: angle * (180 / Math.PI)
    };
  }

  /**
   * Generates actionable verbal cue: "Turn 45° Left • Tilt 20° Up"
   */
  getGuidanceText(deltaAz, deltaAlt) {
    const parts = [];

    // Horizontal guidance
    const absAz = Math.round(Math.abs(deltaAz));
    if (absAz > 3) {
      const dir = deltaAz > 0 ? 'Right' : 'Left';
      parts.push(`Turn ${absAz}° ${dir}`);
    }

    // Vertical guidance
    const absAlt = Math.round(Math.abs(deltaAlt));
    if (absAlt > 3) {
      const dir = deltaAlt > 0 ? 'Up' : 'Down';
      parts.push(`Tilt ${absAlt}° ${dir}`);
    }

    if (parts.length === 0) {
      return 'Target Locked';
    }

    return parts.join(' • ');
  }
}

export const arProjector = new ARProjector();
