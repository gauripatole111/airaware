/* =========================================================
   AirAware — Main Application Logic
   Uses Open-Meteo Air Quality API & Geocoding API (no key)
   ========================================================= */

// 1. Grab references to HTML elements we will update
const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const gpsBtn = document.getElementById("gpsBtn");
const themeToggle = document.getElementById("themeToggle");
const citySuggestions = document.getElementById("citySuggestions");
const statusMessage = document.getElementById("statusMessage");
const alertBanner = document.getElementById("alertBanner");
const alertTitle = document.getElementById("alertTitle");
const alertText = document.getElementById("alertText");
const dashboard = document.getElementById("dashboard");

const locationNameEl = document.getElementById("locationName");
const locationMetaEl = document.getElementById("locationMeta");
const aqiValueEl = document.getElementById("aqiValue");
const aqiBadgeEl = document.getElementById("aqiBadge");
const aqiSummaryEl = document.getElementById("aqiSummary");

const bestWindowTimeEl = document.getElementById("bestWindowTime");
const bestWindowAqiEl = document.getElementById("bestWindowAqi");
const bestWindowNoteEl = document.getElementById("bestWindowNote");
const cleanestHoursListEl = document.getElementById("cleanestHoursList");

const pollutantsGridEl = document.getElementById("pollutantsGrid");
const userTypeSelect = document.getElementById("userTypeSelect");
const healthAdviceBox = document.getElementById("healthAdviceBox");
const learnGridEl = document.getElementById("learnGrid");

// Keep track of chart instance and latest data so theme/profile toggles update smoothly
let forecastChart = null;
let latestForecast24h = [];
let latestBestWindowIndices = new Set();
let latestCurrentAqi = null;

// 2. Pollutant reference metadata (typical sources + simple health effects)
const POLLUTANT_INFO = [
  {
    key: "pm2_5",
    label: "PM2.5",
    fullName: "Fine Particulate Matter (≤ 2.5 µm)",
    thresholds: [12, 35.4, 55.4],
    typicalSources: "Typically comes from vehicle exhaust, power plants, wildfires, crop/wood burning, and cooking smoke.",
    healthEffects: "Tiny enough to reach deep into lungs and enter the bloodstream, triggering asthma, coughing, and heart strain."
  },
  {
    key: "pm10",
    label: "PM10",
    fullName: "Coarse Particulate Matter (≤ 10 µm)",
    thresholds: [54, 154, 254],
    typicalSources: "Typically comes from road dust, construction sites, desert dust storms, pollen, and industrial grinding.",
    healthEffects: "Irritates eyes, nose, throat, and upper airways, especially during windy or dusty days."
  },
  {
    key: "nitrogen_dioxide",
    label: "NO₂",
    fullName: "Nitrogen Dioxide",
    thresholds: [40, 100, 200],
    typicalSources: "Typically produced by road traffic (cars, trucks, buses), fuel-burning power plants, and gas stoves.",
    healthEffects: "Inflames lung airways, worsens asthma symptoms, and lowers resistance to respiratory infections."
  },
  {
    key: "sulphur_dioxide",
    label: "SO₂",
    fullName: "Sulfur Dioxide",
    thresholds: [40, 80, 380],
    typicalSources: "Typically released by burning coal or oil in power stations, metal smelting, shipping, and volcanic activity.",
    healthEffects: "Can quickly tighten airways and cause wheezing or shortness of breath, especially in people with asthma."
  },
  {
    key: "carbon_monoxide",
    label: "CO",
    fullName: "Carbon Monoxide",
    thresholds: [4400, 9400, 12400],
    typicalSources: "Typically caused by incomplete fuel burning in vehicles, generators, charcoal grills, and fires.",
    healthEffects: "Reduces oxygen delivery in the blood, causing headaches, dizziness, or fatigue at high levels."
  },
  {
    key: "ozone",
    label: "O₃",
    fullName: "Ground-Level Ozone",
    thresholds: [100, 140, 180],
    typicalSources: "Typically forms in sunlight when traffic and industrial gases react in warm air (not emitted directly).",
    healthEffects: "Causes chest pain, coughing, throat irritation, and reduced lung function—often peaks in sunny afternoons."
  }
];

// 3. Helper: Map a US AQI score to its official category, CSS class, chart color, and summary
function getUsAqiCategory(aqi) {
  if (aqi === null || aqi === undefined || Number.isNaN(aqi)) {
    return {
      label: "Unavailable",
      className: "cat-moderate",
      color: "#64748b",
      summary: "Live US AQI reading is currently unavailable."
    };
  }
  if (aqi <= 50) {
    return {
      label: "Good",
      className: "cat-good",
      color: "#16a34a",
      summary: "Air quality is clean and poses little or no health risk."
    };
  }
  if (aqi <= 100) {
    return {
      label: "Moderate",
      className: "cat-moderate",
      color: "#ca8a04",
      summary: "Acceptable air quality; unusually sensitive people may notice mild symptoms."
    };
  }
  if (aqi <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      className: "cat-sensitive",
      color: "#ea580c",
      summary: "Children, older adults, and people with asthma or heart/lung disease may experience effects."
    };
  }
  if (aqi <= 200) {
    return {
      label: "Unhealthy",
      className: "cat-unhealthy",
      color: "#dc2626",
      summary: "Everyone may begin to feel effects; sensitive groups can face more serious symptoms."
    };
  }
  if (aqi <= 300) {
    return {
      label: "Very Unhealthy",
      className: "cat-very-unhealthy",
      color: "#9333ea",
      summary: "Health alert: risk of health effects is increased for everyone."
    };
  }
  return {
    label: "Hazardous",
    className: "cat-hazardous",
    color: "#881337",
    summary: "Emergency conditions: everyone is likely to be affected."
  };
}

// 4. Helper: Categorize individual pollutant concentration (µg/m³)
function getPollutantCategory(value, thresholds) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return { label: "N/A", className: "cat-moderate", borderColor: "var(--border)" };
  }
  const [goodMax, modMax, sensMax] = thresholds;
  if (value <= goodMax) return { label: "Low", className: "cat-good", borderColor: "var(--aqi-good)" };
  if (value <= modMax) return { label: "Moderate", className: "cat-moderate", borderColor: "var(--aqi-moderate)" };
  if (value <= sensMax) return { label: "Elevated", className: "cat-sensitive", borderColor: "var(--aqi-sensitive)" };
  return { label: "High", className: "cat-unhealthy", borderColor: "var(--aqi-unhealthy)" };
}

// 5. Status & Error Banner Helpers
function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.remove("hidden", "error");
  if (isError) statusMessage.classList.add("error");
}

function hideStatus() {
  statusMessage.classList.add("hidden");
}

// 6. Theme Management (Light / Dark mode saved in localStorage)
function initTheme() {
  const saved = localStorage.getItem("airaware-theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("airaware-theme", theme);
  themeToggle.textContent = theme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";

  if (latestForecast24h.length > 0) {
    renderForecastChart(latestForecast24h, latestBestWindowIndices);
  }
}

themeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
});

// 7. Render Static "Learn" Cards once on startup
function renderLearnSection() {
  learnGridEl.innerHTML = POLLUTANT_INFO.map((p) => `
    <article class="learn-card">
      <h3>${p.label} — ${p.fullName}</h3>
      <p><strong>Typical sources:</strong> ${p.typicalSources}</p>
      <p><strong>Health effects:</strong> ${p.healthEffects}</p>
    </article>
  `).join("");
}

// 8. Fetch Air Quality Data from Open-Meteo
async function fetchAirQuality(lat, lon, displayLabel) {
  showStatus("Loading live air quality and 24-hour forecast...");

  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: "us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone",
    hourly: "us_aqi",
    timezone: "auto",
    forecast_days: "2"
  });

  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Air quality service returned HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.current || !data.hourly || !data.hourly.time) {
      throw new Error("Incomplete air quality data received.");
    }

    hideStatus();
    renderDashboard(data, displayLabel, lat, lon);
  } catch (err) {
    console.error("Air quality fetch error:", err);
    showStatus(
      "Could not load air quality data right now. Please check your internet connection and try again.",
      true
    );
  }
}

// 9. Geocode a City Name using Open-Meteo Geocoding API
async function searchCity(query) {
  const trimmed = query.trim();
  if (!trimmed) {
    showStatus("Please enter a city name to search.", true);
    return;
  }

  showStatus(`Searching for "${trimmed}"...`);
  citySuggestions.classList.add("hidden");

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=5&language=en&format=json`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Geocoding service returned HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!data.results || data.results.length === 0) {
      showStatus(`No city found matching "${trimmed}". Check the spelling or try a larger nearby city.`, true);
      return;
    }

    renderCitySuggestions(data.results);

    const top = data.results[0];
    fetchAirQuality(top.latitude, top.longitude, formatPlaceName(top));
  } catch (err) {
    console.error("City search error:", err);
    showStatus("City search failed. Please check your connection and try again.", true);
  }
}

function formatPlaceName(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(", ");
}

function renderCitySuggestions(results) {
  if (results.length <= 1) {
    citySuggestions.classList.add("hidden");
    return;
  }

  citySuggestions.innerHTML = `<span class="muted">Did you mean:</span>`;
  results.forEach((place, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `suggestion-chip ${index === 0 ? "active" : ""}`;
    btn.textContent = formatPlaceName(place);
    btn.addEventListener("click", () => {
      document.querySelectorAll(".suggestion-chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      fetchAirQuality(place.latitude, place.longitude, formatPlaceName(place));
    });
    citySuggestions.appendChild(btn);
  });

  citySuggestions.classList.remove("hidden");
}

// 10. Detect User Location via Browser Geolocation API
function detectUserLocation() {
  if (!("geolocation" in navigator)) {
    showStatus("Your browser does not support location detection. Please search for a city above.", true);
    return;
  }

  showStatus("Detecting your location...");
  citySuggestions.classList.add("hidden");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      fetchAirQuality(latitude, longitude, "Your Current Location");
    },
    (error) => {
      if (error.code === error.PERMISSION_DENIED) {
        showStatus(
          "Location access was denied. No problem — search for any city above to check its air quality!",
          true
        );
      } else if (error.code === error.TIMEOUT) {
        showStatus("Location request timed out. Please search for your city manually above.", true);
      } else {
        showStatus("Unable to detect your location. Please search for a city above.", true);
      }
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
  );
}

// 11. Render Full Dashboard
function renderDashboard(data, displayLabel, lat, lon) {
  dashboard.classList.remove("hidden");

  const current = data.current;
  const currentAqi = current.us_aqi !== null && current.us_aqi !== undefined ? Math.round(current.us_aqi) : null;
  latestCurrentAqi = currentAqi;

  locationNameEl.textContent = displayLabel;
  locationMetaEl.textContent = `${lat.toFixed(2)}°, ${lon.toFixed(2)}° • Timezone: ${data.timezone || "Local"}`;

  const category = getUsAqiCategory(currentAqi);
  aqiValueEl.textContent = currentAqi !== null ? currentAqi : "--";
  aqiBadgeEl.textContent = category.label;
  aqiBadgeEl.className = `aqi-badge ${category.className}`;
  aqiSummaryEl.textContent = category.summary;

  renderAlertBanner(currentAqi, category);
  renderPollutants(current, data.current_units || {});

  latestForecast24h = extractNext24Hours(data.hourly.time, data.hourly.us_aqi, current.time);
  latestBestWindowIndices = renderBestTimeCard(latestForecast24h);
  renderForecastChart(latestForecast24h, latestBestWindowIndices);
  renderHealthAdvice(currentAqi, userTypeSelect.value);
}

function renderAlertBanner(aqi, category) {
  if (aqi !== null && aqi > 100) {
    alertBanner.classList.remove("hidden", "sensitive");
    if (aqi <= 150) {
      alertBanner.classList.add("sensitive");
      alertTitle.textContent = `Air Quality Warning: ${category.label} (US AQI ${aqi})`;
      alertText.textContent =
        "Sensitive groups (children, older adults, and people with asthma or heart/lung conditions) should reduce prolonged outdoor exertion.";
    } else {
      alertTitle.textContent = `Unhealthy Air Alert: ${category.label} (US AQI ${aqi})`;
      alertText.textContent =
        "Air pollution is unhealthy. Limit outdoor activities, keep windows closed if smoky/hazy, and consider a well-fitting N95/KN95 mask outdoors.";
    }
  } else {
    alertBanner.classList.add("hidden");
  }
}

function renderPollutants(current, units) {
  pollutantsGridEl.innerHTML = POLLUTANT_INFO.map((p) => {
    const rawVal = current[p.key];
    const hasValue = rawVal !== null && rawVal !== undefined && !Number.isNaN(rawVal);
    const formattedVal = hasValue ? Number(rawVal).toFixed(1) : "--";
    const unit = units[p.key] || "µg/m³";
    const cat = getPollutantCategory(hasValue ? Number(rawVal) : null, p.thresholds);

    return `
      <div class="pollutant-card" style="border-top-color: ${cat.borderColor}">
        <div class="pollutant-top">
          <span class="pollutant-name">${p.label}</span>
          <span class="pollutant-pill ${cat.className}">${cat.label}</span>
        </div>
        <div class="pollutant-value">${formattedVal}</div>
        <div class="pollutant-unit">${unit}</div>
      </div>
    `;
  }).join("");
}

function extractNext24Hours(times, aqis, currentTimeStr) {
  const currentHourPrefix = currentTimeStr ? currentTimeStr.slice(0, 13) : "";
  let startIndex = times.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
  if (startIndex === -1) startIndex = 0;

  const slice = [];
  for (let i = startIndex; i < Math.min(startIndex + 24, times.length); i++) {
    const val = aqis[i];
    slice.push({
      isoTime: times[i],
      hourLabel: times[i].slice(11, 16),
      aqi: val !== null && val !== undefined ? Math.round(val) : null
    });
  }
  return slice;
}

function renderBestTimeCard(forecast) {
  const validIndices = forecast
    .map((item, idx) => ({ ...item, idx }))
    .filter((item) => item.aqi !== null);

  if (validIndices.length === 0) {
    bestWindowTimeEl.textContent = "Unavailable";
    bestWindowAqiEl.textContent = "No forecast data";
    bestWindowAqiEl.className = "best-aqi-badge cat-moderate";
    bestWindowNoteEl.textContent = "Hourly forecast is currently unavailable for this location.";
    cleanestHoursListEl.innerHTML = "";
    return new Set();
  }

  let bestStart = 0;
  let bestAvg = Infinity;

  if (forecast.length >= 3) {
    for (let i = 0; i <= forecast.length - 3; i++) {
      const windowSlice = forecast.slice(i, i + 3);
      if (windowSlice.some((h) => h.aqi === null)) continue;
      const avg = (windowSlice[0].aqi + windowSlice[1].aqi + windowSlice[2].aqi) / 3;
      if (avg < bestAvg) {
        bestAvg = avg;
        bestStart = i;
      }
    }
  }

  const bestWindowSet = new Set();
  if (bestAvg !== Infinity) {
    bestWindowSet.add(bestStart);
    bestWindowSet.add(bestStart + 1);
    bestWindowSet.add(bestStart + 2);

    const startHour = forecast[bestStart].hourLabel;
    const endHour = forecast[bestStart + 2].hourLabel;
    const roundedAvg = Math.round(bestAvg);
    const cat = getUsAqiCategory(roundedAvg);

    bestWindowTimeEl.textContent = `${startHour} – ${endHour}`;
    bestWindowAqiEl.textContent = `Avg ${roundedAvg} US AQI • ${cat.label}`;
    bestWindowAqiEl.className = `best-aqi-badge ${cat.className}`;

    if (roundedAvg <= 100) {
      bestWindowNoteEl.textContent = "This 3-hour window has the cleanest predicted air for walks, errands, or outdoor exercise.";
    } else {
      bestWindowNoteEl.textContent = "Air remains elevated over the next 24h; this window is the least polluted if you must go outside.";
    }
  } else {
    const cleanest = validIndices.reduce((min, cur) => (cur.aqi < min.aqi ? cur : min));
    bestWindowSet.add(cleanest.idx);
    const cat = getUsAqiCategory(cleanest.aqi);
    bestWindowTimeEl.textContent = cleanest.hourLabel;
    bestWindowAqiEl.textContent = `${cleanest.aqi} US AQI • ${cat.label}`;
    bestWindowAqiEl.className = `best-aqi-badge ${cat.className}`;
    bestWindowNoteEl.textContent = "Cleanest predicted hour in the upcoming forecast.";
  }

  const topHours = [...validIndices].sort((a, b) => a.aqi - b.aqi).slice(0, 4);
  cleanestHoursListEl.innerHTML = topHours
    .map((h) => `<span class="hour-chip">🌿 ${h.hourLabel} (${h.aqi})</span>`)
    .join("");

  return bestWindowSet;
}

// 12. Render 24-Hour Forecast Chart with Chart.js
function renderForecastChart(forecast, bestIndices) {
  if (typeof Chart === "undefined") {
    return;
  }

  const canvas = document.getElementById("forecastChart");
  const ctx = canvas.getContext("2d");

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const textColor = isDark ? "#cbd5e1" : "#334155";
  const gridColor = isDark ? "rgba(148, 163, 184, 0.15)" : "rgba(15, 23, 42, 0.08)";
  const lineColor = isDark ? "#60a5fa" : "#2563eb";

  const labels = forecast.map((item) => item.hourLabel);
  const values = forecast.map((item) => item.aqi);

  const pointColors = forecast.map((item, idx) =>
    bestIndices.has(idx) ? "#16a34a" : getUsAqiCategory(item.aqi).color
  );
  const pointRadii = forecast.map((_, idx) => (bestIndices.has(idx) ? 6 : 3.5));

  if (forecastChart) {
    forecastChart.destroy();
  }

  forecastChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "US AQI",
          data: values,
          borderColor: lineColor,
          backgroundColor: isDark ? "rgba(96, 165, 250, 0.15)" : "rgba(37, 99, 235, 0.1)",
          fill: true,
          tension: 0.35,
          pointBackgroundColor: pointColors,
          pointBorderColor: pointColors,
          pointRadius: pointRadii,
          pointHoverRadius: 7
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const val = context.parsed.y;
              if (val === null) return "US AQI: Unavailable";
              const cat = getUsAqiCategory(val).label;
              const bestTag = bestIndices.has(context.dataIndex) ? " ⭐ Cleanest window" : "";
              return `US AQI: ${val} (${cat})${bestTag}`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: { color: textColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
          grid: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: { color: textColor },
          grid: { color: gridColor },
          title: { display: true, text: "US AQI", color: textColor }
        }
      }
    }
  });
}

// 13. Personalized Health Advice Generator
function renderHealthAdvice(aqi, userType) {
  if (aqi === null) {
    healthAdviceBox.innerHTML = `<p>Health advice will appear once live US AQI data is available.</p>`;
    return;
  }

  const level = aqi <= 50 ? "low" : aqi <= 100 ? "mod" : aqi <= 150 ? "sens" : "high";

  const adviceByGroup = {
    general: {
      title: "General Public",
      low: ["Enjoy outdoor activities freely.", "Open windows for fresh indoor airflow."],
      mod: ["Normal outdoor plans are fine for most people.", "Take breaks if you notice mild throat irritation."],
      sens: ["Consider moving long outdoor workouts indoors or to the cleanest hours.", "Keep track of changing AQI levels."],
      high: ["Avoid prolonged outdoor exertion and stay indoors when possible.", "Keep windows closed and wear a fitted N95/KN95 mask outdoors."]
    },
    child: {
      title: "Children",
      low: ["Great air quality for outdoor play and school sports.", "No special limits needed."],
      mod: ["Outdoor play is safe; watch for coughing in children with allergies.", "Stay hydrated during active play."],
      sens: ["Shorten intense outdoor recess or sports.", "Schedule outdoor play during the green cleanest window shown on the forecast."],
      high: ["Move playtime and sports indoors.", "Ensure indoor air stays clean and monitor for coughing or wheezing."]
    },
    elderly: {
      title: "Older Adults",
      low: ["Ideal conditions for outdoor walks and light exercise.", "Enjoy fresh air safely."],
      mod: ["Light walks are fine; avoid standing near busy traffic.", "Rest if you feel short of breath."],
      sens: ["Limit strenuous outdoor chores and stay indoors during peak pollution hours.", "Keep routine medications accessible."],
      high: ["Stay indoors with windows closed.", "Avoid outdoor exertion and consult a doctor if chest tightness or dizziness occurs."]
    },
    asthma: {
      title: "Asthma / Respiratory",
      low: ["Good conditions, though still carry your rescue inhaler as usual.", "Safe for normal outdoor routines."],
      mod: ["Keep your rescue inhaler nearby outdoors.", "Avoid smoky or high-traffic roads where pollutants spike."],
      sens: ["Reduce outdoor time and avoid strenuous exertion.", "Follow your asthma action plan and use air purification indoors if available."],
      high: ["Stay indoors and keep rescue medications within reach.", "Wear a well-fitted N95 mask if going outside is unavoidable; seek medical care if symptoms worsen."]
    },
    exerciser: {
      title: "Outdoor Exercisers",
      low: ["Prime conditions for running, cycling, and high-intensity training.", "No restrictions needed."],
      mod: ["Good for workouts; choose parks or routes away from busy roads.", "Switch to lighter pacing if air feels heavy."],
      sens: ["Shift heavy cardio indoors or train only during the cleanest forecast window.", "Reduce workout duration and intensity outdoors."],
      high: ["Move workouts indoors (gym, home cardio, stretching).", "Heavy breathing outdoors draws pollutants deep into the lungs—skip outdoor runs today."]
    }
  };

  const group = adviceByGroup[userType] || adviceByGroup.general;
  const tips = group[level];
  const cat = getUsAqiCategory(aqi);

  healthAdviceBox.innerHTML = `
    <h3>${group.title} • ${cat.label} (US AQI ${aqi})</h3>
    <ul>
      ${tips.map((tip) => `<li>${tip}</li>`).join("")}
    </ul>
  `;
}

// 14. Event Listeners & Startup
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  searchCity(cityInput.value);
});

gpsBtn.addEventListener("click", detectUserLocation);

userTypeSelect.addEventListener("change", () => {
  renderHealthAdvice(latestCurrentAqi, userTypeSelect.value);
});

initTheme();
renderLearnSection();
detectUserLocation();
