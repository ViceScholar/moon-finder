# 🌕 Lunar Sight • AR Moon Finder

> An Augmented Reality (AR) web application that tracks the Moon's real-time astronomical position and directs your camera straight to it in the sky, complete with photorealistic live phase rendering and sci-fi targeting HUD.

---

## ✨ Features

- **🔭 NASA-Grade Ephemeris Math:** Computes topocentric horizontal coordinates (Azimuth, Altitude, Right Ascension, Declination, Distance, and Rise/Set times) using high-precision orbital equations based on your live GPS coordinates and UTC time.
- **🧭 360° Perimeter Directional Guidance:** Intelligent off-screen guidance arrow dynamically calculates the shortest rotational path ($\Delta\text{Azimuth}, \Delta\text{Altitude}$) to steer you to the Moon.
- **📱 Multi-Source Hardware Sensor Tracking:**
  - **Generic Sensor API (`AbsoluteOrientationSensor`)**: High-frequency 60Hz quaternion orientation for modern Android.
  - **iOS Compass (`webkitCompassHeading`)**: Hardware True North compass integration for iOS Safari.
  - **Android Absolute (`deviceorientationabsolute`)**: Absolute True North azimuth tracking.
- **📷 Rear (Environment) Camera with Switcher:** Automatically selects the device's rear camera with one-tap lens switching (Back $\leftrightarrow$ Front).
- **🎨 Photorealistic Canvas Moon Renderer:** Procedurally shades the Moon's disc matching today's exact illumination fraction and calculates the tilt of the bright limb relative to the Sun.
- **🔒 Built-in Local HTTPS:** Automated SSL configuration via `@vitejs/plugin-basic-ssl` to ensure mobile browsers grant Camera & Motion Sensor access over local Wi-Fi.
- **📊 Live Permission & Sensor Diagnostic Bar:** Real-time HUD chips and interactive permission checklist to monitor connection security, sensor feeds, camera status, and GPS accuracy.
- **💻 Desktop Simulation Mode:** Mouse dragging and keyboard arrow keys for testing without physical mobile hardware.

---

## 🚀 Quick Start

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (version 18 or higher)
- A smartphone (iOS or Android) connected to the same Wi-Fi network for mobile AR testing.

### 2. Installation
Clone the repository and install dependencies:

```bash
git clone https://github.com/YOUR_USERNAME/moon-finder-ar.git
cd moon-finder-ar
npm install
```

### 3. Run Dev Server
Start the local HTTPS server:

```bash
npm run dev
```

The terminal will display both your local and network URLs:
```text
  ➜  Local:   https://localhost:5173/
  ➜  Network: https://192.168.x.x:5173/
```

---

## 📱 Testing on Your Phone

1. Ensure your phone and computer are on the **same Wi-Fi network**.
2. Open the **`https://192.168.x.x:5173`** Network URL in your mobile browser (**Safari** on iOS or **Chrome** on Android).
3. **Accept the Certificate Warning:** Tap *"Advanced" ➔ "Proceed / Accept Certificate"* (standard for local self-signed dev certificates).
4. Tap **"Start AR Tracking"** and allow **Motion/Orientation**, **Camera**, and **Location** permissions.
5. Move and tilt your phone around: the camera feed will display the sky and guide you to the Moon.

---

## 🛠️ Tech Stack

| Component | Technology | Purpose |
| :--- | :--- | :--- |
| **Core Logic** | Vanilla JavaScript (ES Modules) | High performance without framework overhead |
| **Styling** | Vanilla CSS | Futuristic glassmorphism, responsive HUD, glowing reticles |
| **Astronomy Engine** | `astronomy-engine` | High-precision celestial ephemeris calculations |
| **Rendering** | HTML5 Canvas 2D API | Procedural photorealistic moon crater shading & phase geometry |
| **Sensor API** | DeviceOrientation & Generic Sensor API | 60Hz gyroscope, accelerometer, and digital magnetometer reading |
| **Camera Feed** | WebRTC `navigator.mediaDevices.getUserMedia` | Hardware rear camera video stream |
| **Dev Server** | Vite + `@vitejs/plugin-basic-ssl` | Fast HMR with native local HTTPS certificate generation |

---

## 🌐 Production Deployment

For public hosting with automatic HTTPS (required for sensors & camera):

### Deploy to Vercel
```bash
npm install -g vercel
vercel
```

### Deploy to Netlify
```bash
npm run build
# Deploy the dist/ folder to Netlify
```

---

## 📄 License
MIT License. Free for personal, open-source, and educational use.
