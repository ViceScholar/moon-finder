/**
 * Sensor and Hardware Integration Service.
 * Manages Rear/Front Camera feed with device enumeration,
 * Device Orientation (Compass/Gyro/Magnetometer) with Generic Sensor API fallback,
 * and low-pass smoothing filter.
 */
export class SensorService {
  constructor() {
    this.hasCamera = false;
    this.isCalibrated = false;
    this.hasRealSensorData = false;
    this.videoElement = null;
    this.wakeLock = null;
    this.currentFacingMode = 'environment';
    this.videoDevices = [];
    this.currentDeviceIndex = 0;

    // Smoothed orientation state (camera pointing vector in 3D space)
    this.orientation = {
      heading: 0,  // 0-360 deg: 0 = North, 90 = East, 180 = South, 270 = West
      pitch: 0,    // -90 to +90 deg: 0 = horizon, +90 = zenith, -90 = ground
      roll: 0      // -180 to +180 deg
    };

    // Raw targets before smoothing
    this.rawOrientation = {
      heading: 0,
      pitch: 0,
      roll: 0
    };

    this.smoothing = 0.22;
    this.listeners = [];
    this.statusListeners = [];
    this.isListeningToDevice = false;

    // Auto-bind device sensors & simulator
    this.bindOrientationEvents();
    this.initDesktopSimulator();
  }

  onOrientationChange(cb) {
    this.listeners.push(cb);
  }

  onStatusChange(cb) {
    this.statusListeners.push(cb);
  }

  notifyListeners() {
    for (const cb of this.listeners) {
      cb(this.orientation, this.rawOrientation);
    }
  }

  notifyStatus(status) {
    for (const cb of this.statusListeners) {
      cb(status);
    }
  }

  /**
   * Enumerate all video input devices to explicitly target the rear camera
   */
  async enumerateCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.videoDevices = devices.filter(d => d.kind === 'videoinput');
      return this.videoDevices;
    } catch (e) {
      console.warn('Could not enumerate cameras:', e);
      return [];
    }
  }

  /**
   * Request Back/Rear Camera explicitly
   */
  async startCamera(videoEl, preferredFacing = 'environment') {
    this.videoElement = videoEl;
    this.currentFacingMode = preferredFacing;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.warn('Camera API not available in this browser');
      return false;
    }

    // Stop any existing streams first
    this.stopCamera();

    await this.enumerateCameras();

    // Strategy 1: Find device with 'back' or 'rear' in label or capabilities
    let targetDeviceId = null;
    if (this.videoDevices.length > 0) {
      if (preferredFacing === 'environment') {
        const backCam = this.videoDevices.find(d => {
          const l = (d.label || '').toLowerCase();
          return l.includes('back') || l.includes('rear') || l.includes('environment') || l.includes('0');
        }) || this.videoDevices[this.videoDevices.length - 1]; // Back cameras are typically listed last on mobile

        if (backCam && backCam.deviceId) {
          targetDeviceId = backCam.deviceId;
          this.currentDeviceIndex = this.videoDevices.indexOf(backCam);
        }
      } else {
        const frontCam = this.videoDevices.find(d => {
          const l = (d.label || '').toLowerCase();
          return l.includes('front') || l.includes('user') || l.includes('selfie');
        }) || this.videoDevices[0];

        if (frontCam && frontCam.deviceId) {
          targetDeviceId = frontCam.deviceId;
          this.currentDeviceIndex = this.videoDevices.indexOf(frontCam);
        }
      }
    }

    // Attempt cascade from exact back camera to generic
    const attemptConstraints = [];

    if (targetDeviceId) {
      attemptConstraints.push({
        video: { deviceId: { exact: targetDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
    }

    if (preferredFacing === 'environment') {
      attemptConstraints.push({
        video: { facingMode: { exact: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
      attemptConstraints.push({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
    } else {
      attemptConstraints.push({
        video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
    }

    attemptConstraints.push({ video: true, audio: false });

    for (const constraints of attemptConstraints) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        this.videoElement.srcObject = stream;
        await this.videoElement.play();
        this.hasCamera = true;
        // Re-enumerate to get device labels now that permission is granted
        await this.enumerateCameras();
        return true;
      } catch (err) {
        // Try next constraint
      }
    }

    console.warn('All camera constraint attempts failed');
    this.hasCamera = false;
    return false;
  }

  /**
   * Cycle / Switch between available cameras (Back <-> Front)
   */
  async switchCamera() {
    if (!this.videoElement) return;
    if (this.videoDevices.length > 1) {
      this.currentDeviceIndex = (this.currentDeviceIndex + 1) % this.videoDevices.length;
      const nextDevice = this.videoDevices[this.currentDeviceIndex];
      try {
        this.stopCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: nextDevice.deviceId } },
          audio: false
        });
        this.videoElement.srcObject = stream;
        await this.videoElement.play();
        this.hasCamera = true;
        return;
      } catch (e) {
        console.warn('Could not switch to specific device, toggling facing mode:', e);
      }
    }

    // Fallback: toggle facing mode
    const newFacing = this.currentFacingMode === 'environment' ? 'user' : 'environment';
    await this.startCamera(this.videoElement, newFacing);
  }

  stopCamera() {
    if (this.videoElement && this.videoElement.srcObject) {
      const tracks = this.videoElement.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.videoElement.srcObject = null;
      this.hasCamera = false;
    }
  }

  /**
   * Request Device Orientation permission (iOS 13+ & Android)
   */
  async requestOrientationPermission() {
    // 1. iOS 13+ Safari Permission
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const permissionState = await DeviceOrientationEvent.requestPermission();
        if (permissionState === 'granted') {
          this.bindOrientationEvents();
          this.requestWakeLock();
          return true;
        } else {
          this.notifyStatus({ type: 'denied', message: 'Orientation permission denied' });
          return false;
        }
      } catch (e) {
        console.warn('iOS orientation permission error:', e);
      }
    }

    // 2. Generic Sensor API (Modern Android Chromium)
    this.initGenericSensors();

    // 3. Standard Window Events
    this.bindOrientationEvents();
    this.requestWakeLock();
    return true;
  }

  /**
   * Generic Sensor API for Android devices with high-precision absolute orientation
   */
  initGenericSensors() {
    if ('AbsoluteOrientationSensor' in window) {
      try {
        const sensor = new window.AbsoluteOrientationSensor({ frequency: 60 });
        sensor.addEventListener('reading', () => {
          if (!sensor.quaternion) return;
          const [x, y, z, w] = sensor.quaternion;

          // Convert quaternion to Euler angles
          // Pitch (x-axis rotation)
          const sinPitch = 2 * (w * x - y * z);
          let pitchDeg = 0;
          if (Math.abs(sinPitch) >= 1) {
            pitchDeg = (sinPitch > 0 ? 90 : -90);
          } else {
            pitchDeg = Math.asin(sinPitch) * (180 / Math.PI);
          }

          // Yaw / Compass heading (z-axis rotation)
          const sinYaw = 2 * (w * z + x * y);
          const cosYaw = 1 - 2 * (y * y + z * z);
          let headingDeg = (Math.atan2(sinYaw, cosYaw) * (180 / Math.PI) + 360) % 360;

          const screenAngle = this.getScreenOrientationAngle();
          if (screenAngle) {
            headingDeg = (headingDeg + screenAngle + 360) % 360;
          }

          if (!this.hasRealSensorData) {
            this.hasRealSensorData = true;
            this.notifyStatus({ type: 'hardware_active', message: '📱 Hardware Sensors Active' });
          }

          this.rawOrientation.heading = headingDeg;
          this.rawOrientation.pitch = Math.max(-90, Math.min(90, pitchDeg));
          this.isCalibrated = true;
        });

        sensor.addEventListener('error', (event) => {
          console.warn('Generic AbsoluteOrientationSensor error:', event.error);
        });

        sensor.start();
      } catch (e) {
        console.warn('Could not initialize AbsoluteOrientationSensor:', e);
      }
    }
  }

  bindOrientationEvents() {
    if (this.isListeningToDevice) return;
    this.isListeningToDevice = true;

    const handler = (e) => this.handleOrientation(e);

    // Android absolute orientation
    window.addEventListener('deviceorientationabsolute', handler, true);
    // Standard orientation (iOS webkitCompassHeading or fallback)
    window.addEventListener('deviceorientation', handler, true);

    this.startSmoothingLoop();
  }

  getScreenOrientationAngle() {
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
      return window.screen.orientation.angle;
    }
    if (typeof window.orientation === 'number') {
      return window.orientation;
    }
    return 0;
  }

  handleOrientation(e) {
    let hasHeading = false;
    let heading = 0;
    let pitch = 0;
    let roll = 0;

    // 1. Heading (Compass direction 0-360)
    if (e.webkitCompassHeading !== undefined && e.webkitCompassHeading !== null) {
      // iOS Safari provides true compass heading directly (0 = North)
      heading = Number(e.webkitCompassHeading);
      hasHeading = !isNaN(heading);
    } else if (e.alpha !== null && e.alpha !== undefined) {
      // Android: alpha is counter-clockwise, convert to clockwise compass
      heading = (360 - Number(e.alpha)) % 360;
      hasHeading = !isNaN(heading);
    }

    // 2. Pitch & Roll (Phone tilt)
    if (e.beta !== null && e.beta !== undefined) {
      pitch = 90 - Number(e.beta);
    }

    if (e.gamma !== null && e.gamma !== undefined) {
      roll = Number(e.gamma);
    }

    if (!hasHeading && (e.beta === null || e.beta === undefined)) return;

    if (!this.hasRealSensorData) {
      this.hasRealSensorData = true;
      this.notifyStatus({ type: 'hardware_active', message: '📱 Hardware Sensors Active' });
    }

    const screenAngle = this.getScreenOrientationAngle();
    if (screenAngle && hasHeading) {
      heading = (heading + screenAngle + 360) % 360;
    }

    this.rawOrientation.heading = (heading + 360) % 360;
    this.rawOrientation.pitch = Math.max(-90, Math.min(90, pitch));
    this.rawOrientation.roll = roll;
    this.isCalibrated = true;
  }

  startSmoothingLoop() {
    if (this.smoothingLoopStarted) return;
    this.smoothingLoopStarted = true;

    const update = () => {
      // Smooth heading with 360° angular wrap-around
      let diff = this.rawOrientation.heading - this.orientation.heading;
      while (diff < -180) diff += 360;
      while (diff > 180) diff -= 360;
      this.orientation.heading = (this.orientation.heading + diff * this.smoothing + 360) % 360;

      // Smooth pitch
      this.orientation.pitch += (this.rawOrientation.pitch - this.orientation.pitch) * this.smoothing;
      this.orientation.roll += (this.rawOrientation.roll - this.orientation.roll) * this.smoothing;

      this.notifyListeners();
      requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
  }

  async requestWakeLock() {
    if ('wakeLock' in navigator) {
      try {
        this.wakeLock = await navigator.wakeLock.request('screen');
      } catch (err) {
        console.warn('Wake lock not granted:', err);
      }
    }
  }

  initDesktopSimulator() {
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    window.addEventListener('mousedown', (e) => {
      if (this.hasRealSensorData) return;
      if (e.target.closest('button, .hud-card, .sheet, input, .modal-card, a')) return;
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging || this.hasRealSensorData) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      this.rawOrientation.heading = (this.rawOrientation.heading - dx * 0.25 + 360) % 360;
      this.rawOrientation.pitch = Math.max(-90, Math.min(90, this.rawOrientation.pitch + dy * 0.25));
    });

    window.addEventListener('mouseup', () => {
      isDragging = false;
    });

    // Touch dragging fallback for mobile devices if sensors are blocked in browser settings
    window.addEventListener('touchstart', (e) => {
      if (this.hasRealSensorData) return;
      if (e.target.closest('button, .hud-card, .sheet, input, .modal-card, a')) return;
      if (e.touches.length === 1) {
        isDragging = true;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      }
    });

    window.addEventListener('touchmove', (e) => {
      if (!isDragging || this.hasRealSensorData) return;
      if (e.touches.length === 1) {
        const dx = e.touches[0].clientX - lastX;
        const dy = e.touches[0].clientY - lastY;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;

        this.rawOrientation.heading = (this.rawOrientation.heading - dx * 0.35 + 360) % 360;
        this.rawOrientation.pitch = Math.max(-90, Math.min(90, this.rawOrientation.pitch + dy * 0.35));
      }
    });

    window.addEventListener('touchend', () => {
      isDragging = false;
    });

    window.addEventListener('keydown', (e) => {
      if (this.hasRealSensorData) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      const step = 4;
      if (e.key === 'ArrowLeft') {
        this.rawOrientation.heading = (this.rawOrientation.heading - step + 360) % 360;
      } else if (e.key === 'ArrowRight') {
        this.rawOrientation.heading = (this.rawOrientation.heading + step) % 360;
      } else if (e.key === 'ArrowUp') {
        this.rawOrientation.pitch = Math.min(90, this.rawOrientation.pitch + step);
      } else if (e.key === 'ArrowDown') {
        this.rawOrientation.pitch = Math.max(-90, this.rawOrientation.pitch - step);
      }
    });

    this.startSmoothingLoop();
  }

  alignTo(targetHeading, targetPitch) {
    this.rawOrientation.heading = (targetHeading + 360) % 360;
    this.rawOrientation.pitch = targetPitch;
  }
}

export const sensorService = new SensorService();
