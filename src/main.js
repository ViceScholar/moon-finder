import { astronomyService } from './services/astronomy.js';
import { sensorService } from './services/sensors.js';
import { arProjector } from './services/ar-projector.js';
import { MoonRenderer } from './components/moon-renderer.js';

class MoonFinderApp {
  constructor() {
    this.canvas = document.getElementById('ar-canvas');
    this.video = document.getElementById('camera-feed');
    this.moonRenderer = new MoonRenderer(this.canvas);

    // DOM Elements
    this.onboardingModal = document.getElementById('onboarding-modal');
    this.phoneModal = document.getElementById('phone-modal');
    this.phoneUrlDisplay = document.getElementById('phone-url-display');
    this.btnStartScan = document.getElementById('btn-start-scan');
    this.btnCameraToggle = document.getElementById('btn-camera-toggle');
    this.btnSwitchCamera = document.getElementById('btn-switch-camera');
    this.btnPhoneConnect = document.getElementById('btn-phone-connect');
    this.btnClosePhoneModal = document.getElementById('btn-close-phone-modal');
    this.btnQuickAlign = document.getElementById('btn-quick-align');
    this.guidanceBanner = document.getElementById('guidance-banner');
    this.guidanceText = document.getElementById('guidance-text');
    this.perimeterArrow = document.getElementById('perimeter-arrow');
    this.topOrientationReadout = document.getElementById('top-orientation-readout');
    this.desktopHelper = document.getElementById('desktop-helper');

    // Permission Diagnostics Chips
    this.chipSecure = document.getElementById('chip-secure');
    this.chipSensor = document.getElementById('chip-sensor');
    this.chipCamera = document.getElementById('chip-camera');
    this.chipGps = document.getElementById('chip-gps');

    // Modal Permission Elements
    this.modalDotSecure = document.getElementById('modal-dot-secure');
    this.modalStatusSecure = document.getElementById('modal-status-secure');
    this.modalDotSensor = document.getElementById('modal-dot-sensor');
    this.modalStatusSensor = document.getElementById('modal-status-sensor');
    this.modalDotCamera = document.getElementById('modal-dot-camera');
    this.modalStatusCamera = document.getElementById('modal-status-camera');
    this.modalDotGps = document.getElementById('modal-dot-gps');
    this.modalStatusGps = document.getElementById('modal-status-gps');

    this.btnRequestSensor = document.getElementById('btn-request-sensor');
    this.btnRequestCamera = document.getElementById('btn-request-camera');
    this.btnRequestGps = document.getElementById('btn-request-gps');

    // Telemetry Elements
    this.phaseBadgeIcon = document.getElementById('phase-badge-icon');
    this.phaseNameEl = document.getElementById('phase-name');
    this.phaseFractionEl = document.getElementById('phase-fraction');
    this.horizonTagEl = document.getElementById('horizon-tag');
    this.valAltitudeEl = document.getElementById('val-altitude');
    this.valAzimuthEl = document.getElementById('val-azimuth');
    this.valDistanceEl = document.getElementById('val-distance');
    this.valSeparationEl = document.getElementById('val-separation');
    this.valRiseEl = document.getElementById('val-rise');
    this.valSetEl = document.getElementById('val-set');

    this.currentTelemetry = null;
    this.lastTelemetryUpdateTime = 0;
    this.isCameraActive = true;
    this.hasGpsAccurate = false;

    this.init();
  }

  init() {
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());

    // Update initial permission diagnostic statuses
    this.updatePermissionDiagnostics();

    // Request GPS Geolocation
    this.initGeolocation();

    // Bind UI Buttons
    this.bindEvents();

    // Setup sensor status listener
    sensorService.onStatusChange((status) => {
      this.updatePermissionDiagnostics();
      if (status.type === 'hardware_active') {
        if (this.desktopHelper) {
          this.desktopHelper.innerHTML = '📱 <strong>Live Hardware Compass & Gyro Active</strong> • Point phone at the sky';
          this.desktopHelper.style.color = '#38bdf8';
        }
      }
    });

    // Populate phone modal URL
    if (this.phoneUrlDisplay) {
      const loc = window.location;
      const portStr = loc.port ? `:${loc.port}` : '';
      this.phoneUrlDisplay.textContent = `${loc.protocol}//${loc.hostname}${portStr}`;
    }

    // Initial Telemetry calculation
    this.updateTelemetry(true);

    // Start Render Loop
    this.startRenderLoop();
  }

  updatePermissionDiagnostics() {
    const isSecure = window.isSecureContext || location.protocol === 'https:' || location.hostname === 'localhost';

    // 1. Connection Security
    if (this.chipSecure) {
      if (isSecure) {
        this.chipSecure.className = 'perm-chip status-ok';
        this.chipSecure.querySelector('.perm-label').textContent = 'HTTPS: OK';
      } else {
        this.chipSecure.className = 'perm-chip status-err';
        this.chipSecure.querySelector('.perm-label').textContent = 'HTTP: Insecure';
      }
    }
    if (this.modalDotSecure && this.modalStatusSecure) {
      if (isSecure) {
        this.modalDotSecure.style.background = '#22c55e';
        this.modalStatusSecure.textContent = 'HTTPS Secure Context Active';
      } else {
        this.modalDotSecure.style.background = '#ef4444';
        this.modalStatusSecure.textContent = 'Insecure HTTP (Sensors & Camera blocked by browser)';
      }
    }

    // 2. Motion / Compass Sensors
    const hasHardwareSensors = sensorService.hasRealSensorData;
    if (this.chipSensor) {
      if (hasHardwareSensors) {
        this.chipSensor.className = 'perm-chip status-ok';
        this.chipSensor.querySelector('.perm-label').textContent = 'Compass: Live';
      } else if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        this.chipSensor.className = 'perm-chip status-warn';
        this.chipSensor.querySelector('.perm-label').textContent = 'Compass: Tap Allow';
      } else {
        this.chipSensor.className = 'perm-chip';
        this.chipSensor.querySelector('.perm-label').textContent = 'Compass: Desktop/Sim';
      }
    }
    if (this.modalDotSensor && this.modalStatusSensor) {
      if (hasHardwareSensors) {
        this.modalDotSensor.style.background = '#22c55e';
        this.modalStatusSensor.textContent = 'Live Hardware Orientation Streaming';
      } else {
        this.modalDotSensor.style.background = '#eab308';
        this.modalStatusSensor.textContent = 'Awaiting permission / movement';
      }
    }

    // 3. Camera
    if (this.chipCamera) {
      if (sensorService.hasCamera) {
        const camLabel = sensorService.currentFacingMode === 'environment' ? 'Rear Cam' : 'Front Cam';
        this.chipCamera.className = 'perm-chip status-ok';
        this.chipCamera.querySelector('.perm-label').textContent = `Camera: ${camLabel}`;
      } else {
        this.chipCamera.className = 'perm-chip status-warn';
        this.chipCamera.querySelector('.perm-label').textContent = 'Camera: Off';
      }
    }
    if (this.modalDotCamera && this.modalStatusCamera) {
      if (sensorService.hasCamera) {
        this.modalDotCamera.style.background = '#22c55e';
        this.modalStatusCamera.textContent = 'Camera feed active';
      } else {
        this.modalDotCamera.style.background = '#eab308';
        this.modalStatusCamera.textContent = 'Ready to request rear camera';
      }
    }

    // 4. GPS
    if (this.chipGps) {
      if (this.hasGpsAccurate) {
        this.chipGps.className = 'perm-chip status-ok';
        this.chipGps.querySelector('.perm-label').textContent = 'GPS: Accurate';
      } else {
        this.chipGps.className = 'perm-chip status-warn';
        this.chipGps.querySelector('.perm-label').textContent = 'GPS: Default (Greenwich)';
      }
    }
    if (this.modalDotGps && this.modalStatusGps) {
      if (this.hasGpsAccurate) {
        this.modalDotGps.style.background = '#22c55e';
        this.modalStatusGps.textContent = `Latitude: ${astronomyService.latitude.toFixed(2)}°, Longitude: ${astronomyService.longitude.toFixed(2)}°`;
      } else {
        this.modalDotGps.style.background = '#eab308';
        this.modalStatusGps.textContent = 'Using default Greenwich coordinates until granted';
      }
    }
  }

  resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    const ctx = this.canvas.getContext('2d');
    ctx.scale(dpr, dpr);
  }

  initGeolocation() {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          this.hasGpsAccurate = true;
          astronomyService.setObserver(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.altitude || 0
          );
          this.updateTelemetry(true);
          this.updatePermissionDiagnostics();
        },
        (err) => {
          console.warn('Geolocation denied or unavailable, using Greenwich default:', err);
          this.hasGpsAccurate = false;
          this.updatePermissionDiagnostics();
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }

  bindEvents() {
    // Start Scan / Permissions (Synchronous entry for iOS permission trigger)
    this.btnStartScan.addEventListener('click', async () => {
      await sensorService.requestOrientationPermission();
      if (this.isCameraActive) {
        await sensorService.startCamera(this.video, 'environment');
      }
      this.onboardingModal.classList.add('hidden');
      this.updatePermissionDiagnostics();
    });

    // Individual Permission Triggers
    if (this.btnRequestSensor) {
      this.btnRequestSensor.addEventListener('click', async () => {
        await sensorService.requestOrientationPermission();
        this.updatePermissionDiagnostics();
      });
    }

    if (this.btnRequestCamera) {
      this.btnRequestCamera.addEventListener('click', async () => {
        await sensorService.startCamera(this.video, 'environment');
        this.updatePermissionDiagnostics();
      });
    }

    if (this.btnRequestGps) {
      this.btnRequestGps.addEventListener('click', () => {
        this.initGeolocation();
      });
    }

    // Camera Toggle
    this.btnCameraToggle.addEventListener('click', async () => {
      this.isCameraActive = !this.isCameraActive;
      this.btnCameraToggle.classList.toggle('active', this.isCameraActive);
      if (this.isCameraActive) {
        await sensorService.startCamera(this.video, 'environment');
        this.video.style.display = 'block';
      } else {
        sensorService.stopCamera();
        this.video.style.display = 'none';
      }
      this.updatePermissionDiagnostics();
    });

    // Switch Camera (Back <-> Front)
    if (this.btnSwitchCamera) {
      this.btnSwitchCamera.addEventListener('click', async () => {
        if (this.isCameraActive) {
          await sensorService.switchCamera();
          this.updatePermissionDiagnostics();
        }
      });
    }

    // Phone Connect Modal
    if (this.btnPhoneConnect) {
      this.btnPhoneConnect.addEventListener('click', () => {
        this.phoneModal.classList.remove('hidden');
      });
    }

    if (this.btnClosePhoneModal) {
      this.btnClosePhoneModal.addEventListener('click', () => {
        this.phoneModal.classList.add('hidden');
      });
    }

    // Quick Align Button (Instantly snaps camera orientation to target)
    this.btnQuickAlign.addEventListener('click', () => {
      if (this.currentTelemetry) {
        sensorService.alignTo(this.currentTelemetry.azimuth, this.currentTelemetry.altitude);
      }
    });

    // Clicking any chip opens diagnostics / phone connect
    if (this.chipSensor) {
      this.chipSensor.addEventListener('click', async () => {
        await sensorService.requestOrientationPermission();
        this.updatePermissionDiagnostics();
      });
    }
  }

  updateTelemetry(force = false) {
    const now = Date.now();
    if (!force && now - this.lastTelemetryUpdateTime < 1000) return;
    this.lastTelemetryUpdateTime = now;

    this.currentTelemetry = astronomyService.getMoonTelemetry(new Date());
    const t = this.currentTelemetry;

    // Update Bottom Sheet UI
    this.phaseBadgeIcon.textContent = t.phaseIcon;
    this.phaseNameEl.textContent = t.phaseName;
    this.phaseFractionEl.textContent = `${t.illuminationPercent}% Illuminated`;

    if (t.isAboveHorizon) {
      this.horizonTagEl.textContent = 'Above Horizon';
      this.horizonTagEl.classList.remove('below');
    } else {
      this.horizonTagEl.textContent = 'Below Horizon';
      this.horizonTagEl.classList.add('below');
    }

    const altSign = t.altitude >= 0 ? '+' : '';
    this.valAltitudeEl.textContent = `${altSign}${t.altitude.toFixed(1)}°`;
    this.valAzimuthEl.textContent = `${Math.round(t.azimuth)}° ${this.compassDirection(t.azimuth)}`;
    this.valDistanceEl.innerHTML = `${Math.round(t.distanceKm / 1000)}k <span class="cell-unit">km</span>`;

    this.valRiseEl.textContent = t.riseTime ? this.formatTime(t.riseTime) : '--:--';
    this.valSetEl.textContent = t.setTime ? this.formatTime(t.setTime) : '--:--';
  }

  compassDirection(deg) {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(((deg % 360) / 22.5)) % 16;
    return dirs[index];
  }

  formatTime(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  startRenderLoop() {
    const ctx = this.canvas.getContext('2d');

    const render = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;

      this.updateTelemetry();
      ctx.clearRect(0, 0, width, height);

      const device = sensorService.orientation;
      const target = this.currentTelemetry;

      if (!target) {
        requestAnimationFrame(render);
        return;
      }

      // Update top orientation pill
      const headRound = Math.round(device.heading).toString().padStart(3, '0');
      const pitchRound = Math.round(device.pitch);
      const pitchSign = pitchRound >= 0 ? '+' : '';
      this.topOrientationReadout.textContent = `${headRound}° ${this.compassDirection(device.heading)} • ${pitchSign}${pitchRound}°`;

      // Project Moon onto screen
      const projection = arProjector.project(target, device, width, height);

      // Render Celestial Horizon line (Altitude = 0°)
      this.renderHorizonLine(ctx, device, width, height);

      // Render Moon and Reticle
      if (projection.isVisibleInFrustum) {
        this.perimeterArrow.style.opacity = '0';

        const moonRadius = Math.max(34, Math.min(65, width * 0.08));
        this.moonRenderer.render({
          x: projection.screenX,
          y: projection.screenY,
          radius: moonRadius,
          phaseDegrees: target.phaseDegrees,
          brightLimbAngle: target.brightLimbAngle,
          glow: true
        });

        this.renderTargetReticle(ctx, projection.screenX, projection.screenY, moonRadius, projection.isLockedOn, projection.angularSeparation);

        if (projection.isLockedOn) {
          this.guidanceBanner.classList.add('locked-on');
          this.guidanceText.innerHTML = `🌕 <strong>MOON ACQUIRED</strong> (${projection.angularSeparation.toFixed(1)}° delta)`;
        } else {
          this.guidanceBanner.classList.remove('locked-on');
          this.guidanceText.textContent = projection.guidance;
        }
      } else {
        this.guidanceBanner.classList.remove('locked-on');
        this.guidanceText.textContent = projection.guidance;

        const guide = projection.perimeterGuide;
        this.perimeterArrow.style.opacity = '1';
        this.perimeterArrow.style.left = `${guide.x}px`;
        this.perimeterArrow.style.top = `${guide.y}px`;
        this.perimeterArrow.style.transform = `translate(-50%, -50%) rotate(${guide.angleDeg + 90}deg)`;
      }

      this.valSeparationEl.textContent = `${projection.angularSeparation.toFixed(0)}°`;
      if (projection.isLockedOn) {
        this.valSeparationEl.style.color = 'var(--cyan-glow)';
      } else {
        this.valSeparationEl.style.color = 'var(--text-primary)';
      }

      requestAnimationFrame(render);
    };

    requestAnimationFrame(render);
  }

  renderHorizonLine(ctx, device, width, height) {
    const deltaAlt = 0 - device.pitch;
    const halfVFovRad = (arProjector.verticalFOV / 2) * (Math.PI / 180);
    const projY = Math.tan(deltaAlt * (Math.PI / 180)) / Math.tan(halfVFovRad);
    const horizonY = (height / 2) - projY * (height / 2);

    if (horizonY >= 0 && horizonY <= height) {
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([6, 6]);
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width, horizonY);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.font = '10px "Space Mono", monospace';
      ctx.fillText('CELESTIAL HORIZON 0°', 16, horizonY - 6);
      ctx.restore();
    }
  }

  renderTargetReticle(ctx, x, y, radius, isLockedOn, angularSep) {
    ctx.save();
    ctx.translate(x, y);

    const color = isLockedOn ? '#00f2fe' : 'rgba(255, 255, 255, 0.65)';
    const bracketDistance = radius + 18 + Math.min(25, angularSep * 3);
    const bracketSize = 14;

    ctx.strokeStyle = color;
    ctx.lineWidth = isLockedOn ? 2.5 : 1.5;

    // Top-Left
    ctx.beginPath();
    ctx.moveTo(-bracketDistance, -bracketDistance + bracketSize);
    ctx.lineTo(-bracketDistance, -bracketDistance);
    ctx.lineTo(-bracketDistance + bracketSize, -bracketDistance);
    ctx.stroke();

    // Top-Right
    ctx.beginPath();
    ctx.moveTo(bracketDistance - bracketSize, -bracketDistance);
    ctx.lineTo(bracketDistance, -bracketDistance);
    ctx.lineTo(bracketDistance, -bracketDistance + bracketSize);
    ctx.stroke();

    // Bottom-Left
    ctx.beginPath();
    ctx.moveTo(-bracketDistance, bracketDistance - bracketSize);
    ctx.lineTo(-bracketDistance, bracketDistance);
    ctx.lineTo(-bracketDistance + bracketSize, bracketDistance);
    ctx.stroke();

    // Bottom-Right
    ctx.beginPath();
    ctx.moveTo(bracketDistance - bracketSize, bracketDistance);
    ctx.lineTo(bracketDistance, bracketDistance);
    ctx.lineTo(bracketDistance, bracketDistance - bracketSize);
    ctx.stroke();

    if (isLockedOn) {
      const now = performance.now() * 0.003;
      const pulseR = radius + 26 + Math.sin(now) * 4;

      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 242, 254, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 6]);
      ctx.stroke();

      ctx.fillStyle = '#00f2fe';
      ctx.font = '700 10px "Space Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED', 0, bracketDistance + 18);
    }

    ctx.restore();
  }
}

// Instantiate on load
window.addEventListener('DOMContentLoaded', () => {
  new MoonFinderApp();
});
