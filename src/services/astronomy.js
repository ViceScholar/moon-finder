import * as Astronomy from './astronomy-engine.js';

/**
 * Astronomical calculation service providing topocentric Moon coordinates,
 * live phase details, realistic illumination geometry, and rise/set times.
 */
export class AstronomyService {
  constructor() {
    // Default fallback coordinates (Greenwich) if GPS is pending
    this.latitude = 51.4769;
    this.longitude = -0.0005;
    this.elevation = 45; // meters
  }

  setObserver(lat, lon, elevation = 0) {
    this.latitude = lat;
    this.longitude = lon;
    this.elevation = elevation;
  }

  getObserver() {
    return new Astronomy.Observer(this.latitude, this.longitude, this.elevation);
  }

  /**
   * Get full Moon telemetry for a specific date/time (defaults to now)
   */
  getMoonTelemetry(date = new Date()) {
    const observer = this.getObserver();

    // 1. Topocentric Equator coordinates (RA, Dec, Distance)
    const eq = Astronomy.Equator('Moon', date, observer, true, true);

    // 2. Horizontal coordinates (Azimuth, Altitude) with atmospheric refraction
    const hor = Astronomy.Horizon(date, observer, eq.ra, eq.dec, 'normal');

    // 3. Moon Phase and Illumination
    const phaseDeg = Astronomy.MoonPhase(date);
    const illum = Astronomy.Illumination('Moon', date);

    // 4. Sun position to determine exact bright-limb tilt (which direction the crescent faces)
    const sunEq = Astronomy.Equator('Sun', date, observer, true, true);
    const sunHor = Astronomy.Horizon(date, observer, sunEq.ra, sunEq.dec, 'normal');

    // Calculate position angle of bright limb in local sky coordinates
    // dx = (SunAz - MoonAz) * cos(MoonAlt), dy = (SunAlt - MoonAlt)
    const dAz = (sunHor.azimuth - hor.azimuth) * (Math.PI / 180);
    const mAltRad = hor.altitude * (Math.PI / 180);
    const sAltRad = sunHor.altitude * (Math.PI / 180);
    const dx = Math.sin(dAz) * Math.cos(sAltRad);
    const dy = Math.cos(mAltRad) * Math.sin(sAltRad) - Math.sin(mAltRad) * Math.cos(sAltRad) * Math.cos(dAz);
    const brightLimbAngleRad = Math.atan2(dx, dy); // 0 = straight up, positive = clockwise / right

    // 5. Phase Name & Description
    const phaseInfo = this.getPhaseName(phaseDeg);

    // 6. Rise and Set times
    const riseSet = this.getRiseSet(date, observer);

    // Distance in km (1 AU = 149,597,870.7 km)
    const distanceKm = Math.round(eq.dist * 149597870.7);

    return {
      date,
      azimuth: hor.azimuth,     // 0 to 360 deg (0 = North, 90 = East, 180 = South, 270 = West)
      altitude: hor.altitude,   // -90 to +90 deg (positive = above horizon, negative = below)
      isAboveHorizon: hor.altitude > -0.5, // visible above horizon (accounting for refraction & lunar radius)
      distanceKm,
      phaseDegrees: phaseDeg,
      phaseFraction: illum.phase_fraction, // 0.0 to 1.0 (e.g. 0.52 = 52% illuminated)
      illuminationPercent: Math.round(illum.phase_fraction * 100),
      phaseName: phaseInfo.name,
      phaseIcon: phaseInfo.icon,
      phaseCategory: phaseInfo.category,
      brightLimbAngle: brightLimbAngleRad, // radians
      mag: illum.mag,
      riseTime: riseSet.rise,
      setTime: riseSet.set,
      nextEvent: riseSet.nextEvent
    };
  }

  /**
   * Determine moon phase name and icon from phase angle (0° to 360°)
   */
  getPhaseName(phaseDeg) {
    // 0 = New Moon, 90 = First Quarter, 180 = Full Moon, 270 = Third Quarter
    const deg = (phaseDeg % 360 + 360) % 360;

    if (deg >= 355 || deg < 5) {
      return { name: 'New Moon', icon: '🌑', category: 'new' };
    } else if (deg >= 5 && deg < 85) {
      return { name: 'Waxing Crescent', icon: '🌒', category: 'waxing_crescent' };
    } else if (deg >= 85 && deg < 95) {
      return { name: 'First Quarter', icon: '🌓', category: 'first_quarter' };
    } else if (deg >= 95 && deg < 175) {
      return { name: 'Waxing Gibbous', icon: '🌔', category: 'waxing_gibbous' };
    } else if (deg >= 175 && deg < 185) {
      return { name: 'Full Moon', icon: '🌕', category: 'full' };
    } else if (deg >= 185 && deg < 265) {
      return { name: 'Waning Gibbous', icon: '🌖', category: 'waning_gibbous' };
    } else if (deg >= 265 && deg < 275) {
      return { name: 'Third Quarter', icon: '🌗', category: 'third_quarter' };
    } else {
      return { name: 'Waning Crescent', icon: '🌘', category: 'waning_crescent' };
    }
  }

  /**
   * Get next Moonrise and Moonset
   */
  getRiseSet(date, observer) {
    try {
      const nextRise = Astronomy.SearchRiseSet('Moon', observer, +1, date, 2);
      const nextSet = Astronomy.SearchRiseSet('Moon', observer, -1, date, 2);

      const riseDate = nextRise ? nextRise.date : null;
      const setDate = nextSet ? nextSet.date : null;

      let nextEvent = null;
      if (riseDate && setDate) {
        if (riseDate < setDate) {
          nextEvent = { type: 'rise', date: riseDate };
        } else {
          nextEvent = { type: 'set', date: setDate };
        }
      } else if (riseDate) {
        nextEvent = { type: 'rise', date: riseDate };
      } else if (setDate) {
        nextEvent = { type: 'set', date: setDate };
      }

      return {
        rise: riseDate,
        set: setDate,
        nextEvent
      };
    } catch (e) {
      console.warn('Could not compute rise/set:', e);
      return { rise: null, set: null, nextEvent: null };
    }
  }

  /**
   * Generates a 24-hour arc trajectory of the Moon for the current day
   */
  getTrajectoryArc(startDate = new Date(), steps = 24) {
    const observer = this.getObserver();
    const points = [];
    const baseTime = new Date(startDate);
    baseTime.setHours(baseTime.getHours() - 12); // Start 12 hours ago to 12 hours ahead

    for (let i = 0; i <= steps; i++) {
      const t = new Date(baseTime.getTime() + i * (24 / steps) * 3600 * 1000);
      const eq = Astronomy.Equator('Moon', t, observer, true, true);
      const hor = Astronomy.Horizon(t, observer, eq.ra, eq.dec, 'normal');
      points.push({
        time: t,
        azimuth: hor.azimuth,
        altitude: hor.altitude,
        isCurrent: Math.abs(t.getTime() - startDate.getTime()) < (12 / steps) * 3600 * 1000
      });
    }

    return points;
  }
}

export const astronomyService = new AstronomyService();
