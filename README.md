# 🌬️ AirAware — Understand, Monitor & Plan Around Air Quality

### 🚀 [**Open Live App (AirAware)**](https://gauripatole111.github.io/airaware/)

---

## 💡 The Problem
People often don't know the air quality around them, what pollutants are in the air, how it affects *their* specific health needs, or when it will be safest to go outside. **AirAware** turns raw environmental data into clear, actionable daily guidance.

## ✨ Features
- **📍 Auto-Location + City Search:** Detects the user's location via browser Geolocation, with fast global city search (including multi-city disambiguation) as a backup.
- **📊 Live Air Quality Dashboard:** Displays the official **US AQI** score alongside color-coded levels for **PM2.5, PM10, NO₂, SO₂, CO, and O₃** (`µg/m³`).
- **📈 24-Hour AQI Forecast:** Interactive **Chart.js** line chart predicting air quality over the next 24 hours.
- **🌿 Best Time to Go Out:** Automatically finds and highlights the cleanest **3-hour window** in the next 24 hours.
- **🩺 Personalized Health Advice:** Tailored safety tips based on current US AQI and user profile (*General Public, Children, Elderly, Asthma/Respiratory, Outdoor Exerciser*).
- **📚 Learn About Pollutants:** Simple explanations of each pollutant's **typical** common sources and health effects.
- **⚠️ Unhealthy Air Alert Banner:** Automatically warns users when US AQI exceeds safe thresholds (`> 100`).
- **🌗 Light & Dark Mode + Mobile Friendly:** Responsive layout with persistent theme switching and graceful error handling (denied GPS, unknown city, network issues).

## 🛠️ Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Charts:** [Chart.js](https://www.chartjs.org/)
- **APIs (Free & Keyless):** [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) & [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api)
- **Scale Used:** US EPA Air Quality Index (**US AQI**)

## ▶️ Run Locally
1. Clone or download this repository.
2. Open the folder in VS Code and run `index.html` with **Live Server** (or run `python -m http.server 8000` and open `http://localhost:8000`).
