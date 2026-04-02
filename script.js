/* =========================================
   Climate AI Analytics Dashboard Script
   ========================================= */

/* Global state */
let charts = {
    temp: null,
    rain: null,
    aqi: null,
    co2: null,
    forecastTemp: null,
    forecastRain: null,
    forecastAqi: null,
    forecastCo2: null,
    forecastRainVar: null,
    forecastArctic: null
};

let isDarkTheme = true;
let currentUser = null;

const FORECAST_CONFIG = {
    forecastTemp: {
        key: "Temperature_Anomaly_C",
        type: "line",
        chartId: "forecastTempChart",
        label: "Temperature Anomaly (°C)",
        histColor: "#38bdf8",
        predColor: "#93c5fd",
        fillHistorical: true
    },
    forecastRain: {
        key: "Rainfall_mm",
        type: "line",
        chartId: "forecastRainChart",
        label: "Rainfall (mm)",
        histColor: "#22c55e",
        predColor: "#86efac",
        fillHistorical: false
    },
    forecastAqi: {
        key: "AQI",
        type: "line",
        chartId: "forecastAqiChart",
        label: "AQI",
        histColor: "#f97316",
        predColor: "#fdba74",
        fillHistorical: false
    },
    forecastCo2: {
        key: "CO2_Emissions_Gt",
        type: "line",
        chartId: "forecastCo2Chart",
        label: "CO2 Emissions (Gt)",
        histColor: "#a855f7",
        predColor: "#d8b4fe",
        fillHistorical: true
    },
    forecastRainVar: {
        key: "Rainfall_Variability_%",
        type: "line",
        chartId: "forecastRainVarChart",
        label: "Rainfall Variability (%)",
        histColor: "#22d3ee",
        predColor: "#67e8f9",
        fillHistorical: false
    },
    forecastArctic: {
        key: "Arctic_Ice_Extent",
        type: "line",
        chartId: "forecastArcticChart",
        label: "Arctic Ice Extent",
        histColor: "#10b981",
        predColor: "#6ee7b7",
        fillHistorical: false
    }
};

function updateUserProfileUI() {
    const avatarEl = document.getElementById("userAvatar");
    const nameEl = document.getElementById("userName");
    const roleEl = document.getElementById("userRole");
    if (!avatarEl || !nameEl || !roleEl) return;

    if (currentUser && currentUser.name) {
        avatarEl.classList.remove("guest");
        const name = currentUser.name;
        const parts = name.trim().split(/\s+/);
        let initials = "";
        if (parts.length === 1) {
            initials = parts[0].charAt(0).toUpperCase();
        } else {
            initials =
                (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
        }
        avatarEl.textContent = initials || "U";
        nameEl.textContent = name;
        roleEl.textContent = currentUser.email || "Signed in";
    } else {
        avatarEl.classList.add("guest");
        avatarEl.textContent = "";
        nameEl.textContent = "Guest";
        roleEl.textContent = "Not signed in";
    }
}

/* Utility: Format date/time nicely */
function formatDateTime(date) {
    const options = {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    };
    return date.toLocaleString("en-IN", options);
}

/* Loader handling */
function hideLoader() {
    const loader = document.getElementById("loader");
    if (!loader) return;
    loader.classList.add("hidden");
}

/* Live date & time */
function initDateTime() {
    const label = document.getElementById("dateTimeLabel");
    if (!label) return;

    const update = () => {
        const now = new Date();
        label.textContent = formatDateTime(now);
    };

    update();
    setInterval(update, 1000);
}

/* Animated KPI counters */
function initCounters() {
    const counters = document.querySelectorAll(".kpi-value");

    counters.forEach((el) => {
        const target = parseFloat(el.getAttribute("data-target") || "0");
        const decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);
        const duration = 1800; // ms
        let start = null;

        function step(timestamp) {
            if (!start) start = timestamp;
            const progress = Math.min((timestamp - start) / duration, 1);
            const value = target * progress;
            el.textContent = value.toFixed(decimals);

            if (progress < 1) {
                window.requestAnimationFrame(step);
            }
        }

        window.requestAnimationFrame(step);
    });
}

/* Sidebar smooth scrolling + active link highlighting */
function initNavigation() {
    const navLinks = document.querySelectorAll(".nav-link");

    // Smooth scrolling
    navLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const targetId = link.getAttribute("data-target");
            const section = document.getElementById(targetId);
            if (section) {
                section.scrollIntoView({ behavior: "smooth", block: "start" });
            }
            // Close sidebar on mobile
            const sidebar = document.getElementById("sidebar");
            if (sidebar && window.innerWidth <= 960) {
                sidebar.classList.remove("open");
            }
        });
    });

    // Intersection observer for active link
    const sections = document.querySelectorAll("section.dashboard-section");
    const observerOptions = {
        root: null,
        threshold: 0.4
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            const id = entry.target.getAttribute("id");
            const link = document.querySelector(`.nav-link[data-target="${id}"]`);
            if (link && entry.isIntersecting) {
                navLinks.forEach((l) => l.classList.remove("active"));
                link.classList.add("active");
            }
        });
    }, observerOptions);

    sections.forEach((sec) => observer.observe(sec));
}

/* Sidebar mobile toggle */
function initSidebarToggle() {
    const hamburger = document.getElementById("hamburger");
    const sidebar = document.getElementById("sidebar");

    if (!hamburger || !sidebar) return;

    hamburger.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}

/* Theme toggle (light/dark) */
function initThemeToggle() {
    const toggle = document.getElementById("themeToggle");
    if (!toggle) return;

    toggle.addEventListener("click", () => {
        isDarkTheme = !isDarkTheme;
        document.body.classList.toggle("light-theme", !isDarkTheme);

        const label = toggle.querySelector(".toggle-label");
        if (label) {
            label.textContent = isDarkTheme ? "Dark" : "Light";
        }

        applyThemeToCharts();
    });
}

/* Chart.js configuration helpers */
function getChartColors() {
    // Two palettes for dark/light theme
    if (isDarkTheme) {
        return {
            text: "#e5e7eb",
            grid: "rgba(148, 163, 184, 0.25)",
            gridStrong: "rgba(148, 163, 184, 0.32)",
            tempLine: "#38bdf8",
            tempFill: "rgba(56, 189, 248, 0.2)",
            rainBar: "#22c55e",
            aqiLine: "#f97316",
            co2Line: "#a855f7",
            co2Fill: "rgba(168, 85, 247, 0.2)",
            tooltipBg: "rgba(15, 23, 42, 0.95)",
            tooltipBorder: "rgba(148, 163, 184, 0.8)"
        };
    }
    return {
        text: "#111827",
        grid: "rgba(148, 163, 184, 0.4)",
        gridStrong: "rgba(148, 163, 184, 0.5)",
        tempLine: "#0284c7",
        tempFill: "rgba(56, 189, 248, 0.25)",
        rainBar: "#16a34a",
        aqiLine: "#ea580c",
        co2Line: "#7e22ce",
        co2Fill: "rgba(168, 85, 247, 0.24)",
        tooltipBg: "rgba(248, 250, 252, 0.98)",
        tooltipBorder: "rgba(148, 163, 184, 0.9)"
    };
}

/* Create all charts */
function initCharts() {
    const years = [];
    for (let y = 2000; y <= 2025; y++) years.push(y);

    const tempData = years.map((_, idx) => +(-0.1 + idx * 0.05 + (Math.random() - 0.5) * 0.1).toFixed(2));
    const rainData = years.map((_, idx) => +(5 + (idx % 5) * 2 + (Math.random() - 0.5) * 6).toFixed(1));
    const aqiData = years.map((_, idx) => Math.round(70 + idx * 1.5 + (Math.random() - 0.5) * 8));
    const co2Data = years.map((_, idx) => +(25 + idx * 0.45 + (Math.random() - 0.5) * 0.6).toFixed(2));
    const colors = getChartColors();

    const tempCtx = document.getElementById("tempChart").getContext("2d");
    const rainCtx = document.getElementById("rainChart").getContext("2d");
    const aqiCtx = document.getElementById("aqiChart").getContext("2d");
    const co2Ctx = document.getElementById("co2Chart").getContext("2d");

    charts.temp = new Chart(tempCtx, {
        type: "line",
        data: { labels: years, datasets: [{ label: "Global Temp Anomaly (°C)", data: tempData, borderColor: colors.tempLine, backgroundColor: colors.tempFill, tension: 0.35, borderWidth: 2, fill: true, pointRadius: 0, pointHoverRadius: 4 }] },
        options: createChartOptions("°C")
    });
    charts.rain = new Chart(rainCtx, {
        type: "bar",
        data: { labels: years, datasets: [{ label: "Rainfall Variability (%)", data: rainData, backgroundColor: colors.rainBar, borderRadius: 4, barPercentage: 0.7, categoryPercentage: 0.8 }] },
        options: createChartOptions("%")
    });
    charts.aqi = new Chart(aqiCtx, {
        type: "line",
        data: { labels: years, datasets: [{ label: "Urban AQI Trend", data: aqiData, borderColor: colors.aqiLine, backgroundColor: "transparent", tension: 0.35, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4 }] },
        options: createChartOptions("AQI")
    });
    charts.co2 = new Chart(co2Ctx, {
        type: "line",
        data: { labels: years, datasets: [{ label: "Global CO₂ Emissions (Gt)", data: co2Data, borderColor: colors.co2Line, backgroundColor: colors.co2Fill, tension: 0.35, borderWidth: 2, fill: true, pointRadius: 0, pointHoverRadius: 4 }] },
        options: createChartOptions("Gt")
    });

    Object.keys(FORECAST_CONFIG).forEach((chartKey) => {
        const cfg = FORECAST_CONFIG[chartKey];
        const canvas = document.getElementById(cfg.chartId);
        if (!canvas) return;

        charts[chartKey] = new Chart(canvas.getContext("2d"), {
            type: cfg.type,
            data: {
                labels: [],
                datasets: [
                    { label: `${cfg.label} (Historical)`, data: [], borderColor: cfg.histColor, backgroundColor: `${cfg.histColor}44`, tension: 0.35, borderWidth: 2, fill: cfg.fillHistorical, pointRadius: 0, pointHoverRadius: 4 },
                    { label: `${cfg.label} (Predicted)`, data: [], borderColor: cfg.predColor, backgroundColor: `${cfg.predColor}44`, tension: 0.35, borderWidth: 2, borderDash: [6, 6], fill: false, pointRadius: 2, pointHoverRadius: 4 }
                ]
            },
            options: createChartOptions(cfg.label)
        });
    });
}

function updateForecastCharts(payload) {
    const historicalYears = payload.historical.years || [];
    const forecastYears = payload.forecast.years || [];
    const labels = historicalYears.concat(forecastYears);

    Object.keys(FORECAST_CONFIG).forEach((chartKey) => {
        const cfg = FORECAST_CONFIG[chartKey];
        const chart = charts[chartKey];
        if (!chart) return;

        const historicalValues = payload.historical.metrics[cfg.key] || [];
        const forecastValues = payload.forecast.metrics[cfg.key] || [];

        const historicalSeries = historicalValues.concat(new Array(forecastYears.length).fill(null));
        const forecastSeries = new Array(historicalYears.length).fill(null).concat(forecastValues);

        chart.data.labels = labels;
        chart.data.datasets[0].data = historicalSeries;
        chart.data.datasets[1].data = forecastSeries;
        chart.update();
    });
}

async function initCountryTrends() {
    const countrySelect = document.getElementById("forecastCountrySelect");
    const status = document.getElementById("forecastStatus");
    if (!countrySelect || !status) return;

    try {
        const response = await fetch("/api/countries");
        const data = await response.json();
        if (!response.ok || !data.ok || !Array.isArray(data.countries)) {
            throw new Error("Failed to load countries.");
        }

        countrySelect.innerHTML = "";
        const defaultOption = document.createElement("option");
        defaultOption.value = "";
        defaultOption.textContent = "Select country";
        countrySelect.appendChild(defaultOption);
        data.countries.forEach((country) => {
            const option = document.createElement("option");
            option.value = country;
            option.textContent = country;
            countrySelect.appendChild(option);
        });
        status.textContent = "Select a country to see 25-year history + 5-year prediction.";

        const loadCountry = async (country) => {
            const trendResponse = await fetch(`/api/trends?country=${encodeURIComponent(country)}&years=5`);
            const trendData = await trendResponse.json();
            if (!trendResponse.ok || !trendData.ok) {
                throw new Error(trendData.detail || trendData.message || "Failed to load country trends.");
            }
            updateForecastCharts(trendData);
            status.textContent = `${trendData.country}: historical 25 years + predicted next 5 years`;
        };

        countrySelect.addEventListener("change", async (e) => {
            const country = e.target.value;
            if (!country) {
                status.textContent = "Select a country to see 25-year history + 5-year prediction.";
                return;
            }
            status.textContent = "Loading selected country trends...";
            try {
                await loadCountry(country);
            } catch (err) {
                console.error(err);
                status.textContent = "Could not load country prediction for this selection.";
            }
        });
    } catch (err) {
        console.error("Country trend initialization failed:", err);
        status.textContent = "Country forecast unavailable in static mode. Run backend on :5000.";
        countrySelect.innerHTML = '<option value="">Backend not connected</option>';
    }
}

/* Shared chart options for dark/light theme */
function createChartOptions(yLabel) {
    const colors = getChartColors();
    return {
        responsive: true,
        // Keep a slimmer, fixed aspect ratio so charts are not too tall
        maintainAspectRatio: true,
        aspectRatio: 2.1,
        interaction: {
            mode: "index",
            intersect: false
        },
        plugins: {
            legend: {
                labels: {
                    color: colors.text,
                    font: { size: 11 }
                }
            },
            tooltip: {
                backgroundColor: colors.tooltipBg,
                borderColor: colors.tooltipBorder,
                borderWidth: 1,
                padding: 10,
                titleColor: isDarkTheme ? "#f9fafb" : "#111827",
                bodyColor: isDarkTheme ? "#e5e7eb" : "#1f2937",
                displayColors: true,
                callbacks: {
                    label: (ctx) => {
                        const label = ctx.dataset.label || "";
                        const value = ctx.parsed.y;
                        return ` ${label}: ${value} ${yLabel}`;
                    }
                }
            }
        },
        scales: {
            x: {
                grid: {
                    color: colors.grid,
                    drawBorder: false
                },
                ticks: {
                    color: colors.text,
                    maxRotation: 0,
                    autoSkipPadding: 8
                }
            },
            y: {
                grid: {
                    color: colors.gridStrong,
                    drawBorder: false
                },
                ticks: {
                    color: colors.text
                }
            }
        },
        animation: {
            duration: 900,
            easing: "easeOutQuad"
        }
    };
}

/* Update charts when theme changes */
function applyThemeToCharts() {
    const colors = getChartColors();

    Object.values(charts).forEach((chartInstance) => {
        if (!chartInstance) return;

        const opts = chartInstance.options;

        // Update legend and tooltip colors
        opts.plugins.legend.labels.color = colors.text;
        opts.plugins.tooltip.backgroundColor = colors.tooltipBg;
        opts.plugins.tooltip.borderColor = colors.tooltipBorder;
        opts.plugins.tooltip.titleColor = isDarkTheme ? "#f9fafb" : "#111827";
        opts.plugins.tooltip.bodyColor = isDarkTheme ? "#e5e7eb" : "#1f2937";

        // Update scales
        opts.scales.x.grid.color = colors.grid;
        opts.scales.y.grid.color = colors.gridStrong;
        opts.scales.x.ticks.color = colors.text;
        opts.scales.y.ticks.color = colors.text;

        chartInstance.update();
    });
}

/* ML Prediction simulation */
function initPrediction() {
    const runBtn = document.getElementById("runPredictionBtn");
    const exportBtn = document.getElementById("exportReportBtn");
    const tempLabel = document.getElementById("predictedTemp");
    const confidenceLabel = document.getElementById("confidenceLabel");
    const confidenceBar = document.getElementById("confidenceBar");
    const status = document.getElementById("predictionStatus");

    if (!runBtn || !exportBtn) return;

    // Initial fill for progress bar
    confidenceBar.style.width = "87%";

    runBtn.addEventListener("click", () => {
        // Button press animation
        runBtn.classList.add("btn-pressed");
        setTimeout(() => runBtn.classList.remove("btn-pressed"), 150);

        // Prevent multiple runs
        if (runBtn.disabled) return;

        runBtn.disabled = true;
        runBtn.textContent = "Running...";
        status.textContent = "Running Azure ML pipeline (simulated)...";

        // Simulate progress
        let progress = 0;
        const interval = setInterval(() => {
            progress += 10;
            const width = Math.min(progress, 100);
            confidenceBar.style.width = width + "%";
        }, 180);

        // After delay, update metrics
        setTimeout(() => {
            clearInterval(interval);

            // Randomized but realistic changes based on last CO2 trend
            const baseTemp = parseFloat(tempLabel.textContent || "1.3");
            const delta = (Math.random() - 0.3) * 0.15;
            const newTemp = (baseTemp + delta).toFixed(2);

            const newConfidence = Math.floor(82 + Math.random() * 10);

            tempLabel.textContent = newTemp;
            confidenceLabel.textContent = newConfidence + "%";
            confidenceBar.style.width = newConfidence + "%";

            status.textContent = "Prediction updated · based on latest simulated climate signals";
            runBtn.disabled = false;
            runBtn.textContent = "Run Prediction";
        }, 2100);
    });

    /* Export: simulated PDF (text-based) */
    exportBtn.addEventListener("click", () => {
        exportBtn.classList.add("btn-pressed");
        setTimeout(() => exportBtn.classList.remove("btn-pressed"), 150);

        const temp = document.getElementById("predictedTemp").textContent;
        const confidence = document.getElementById("confidenceLabel").textContent;

        const report = [
            "Climate AI Analytics Dashboard - Dummy Report",
            "=============================================",
            "",
            `Predicted Global Temperature Anomaly (next year): ${temp} °C`,
            `Model Confidence: ${confidence}`,
            "",
            "Note: This is a simulated report generated for internship demonstration.",
            "In production, reports would be generated from Power BI / Azure Synapse pipelines."
        ].join("\n");

        const blob = new Blob([report], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");
        a.href = url;
        a.download = "Climate_AI_Dashboard_Report.pdf";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        URL.revokeObjectURL(url);
    });
}

/* Random anomaly data generator */
function generateAnomalies() {
    const tbody = document.getElementById("anomalyTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";

    const locations = [
        "Arctic Ocean",
        "Amazon Basin",
        "Sahara Edge",
        "South Asia",
        "Central Europe",
        "Pacific Northwest",
        "Eastern Australia",
        "West Africa"
    ];

    const numRows = 7;

    for (let i = 0; i < numRows; i++) {
        const year = 2015 + Math.floor(Math.random() * 11);
        const location = locations[Math.floor(Math.random() * locations.length)];
        const spike = +(1.3 + Math.random() * 3.5).toFixed(2);

        let riskLevel, riskClass, riskLabel;
        if (spike < 2) {
            riskLevel = "Low";
            riskClass = "risk-low";
            riskLabel = "Low";
        } else if (spike < 3) {
            riskLevel = "Medium";
            riskClass = "risk-medium";
            riskLabel = "Medium";
        } else {
            riskLevel = "High";
            riskClass = "risk-high";
            riskLabel = "High";
        }

        const tr = document.createElement("tr");

        tr.innerHTML = `
            <td>${year}</td>
            <td>${location}</td>
            <td>${spike}</td>
            <td>
                <span class="risk-pill ${riskClass}">
                    ${riskLabel} risk
                </span>
            </td>
        `;

        tbody.appendChild(tr);
    }
}

/* Refresh anomalies button */
function initAnomalyRefresh() {
    const btn = document.getElementById("refreshAnomaliesBtn");
    if (!btn) return;

    btn.addEventListener("click", () => {
        btn.classList.add("btn-pressed");
        setTimeout(() => btn.classList.remove("btn-pressed"), 150);

        generateAnomalies();
    });
}

/* ===========================
   Authentication (frontend)
   =========================== */

function initAuth() {
    const backdrop = document.getElementById("authBackdrop");
    const modal = document.getElementById("authModal");
    const toggleBtn = document.getElementById("authToggleBtn");
    const toggleLabel = document.getElementById("authToggleLabel");
    const closeBtn = document.getElementById("authCloseBtn");
    const tabs = document.querySelectorAll(".auth-tab");
    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");
    const authStatus = document.getElementById("authStatus");
    const authHeading = document.getElementById("authHeading");
    const authSubheading = document.getElementById("authSubheading");
    const forgotPwBtn = document.getElementById("forgotPwBtn");
    const continueGuestBtn = document.getElementById("continueGuestBtn");
    const loginPwToggle = document.getElementById("loginPwToggle");
    const registerPwToggle = document.getElementById("registerPwToggle");
    const loginSubmitBtn = document.getElementById("loginSubmitBtn");
    const registerSubmitBtn = document.getElementById("registerSubmitBtn");

    if (!backdrop || !modal || !toggleBtn || !closeBtn || !loginForm || !registerForm || !authStatus) {
        return;
    }

    function setAuthStatus(message, type) {
        authStatus.textContent = message || "";
        authStatus.classList.remove("success", "error");
        if (type) {
            authStatus.classList.add(type);
        }
    }

    function openModal(defaultTab) {
        backdrop.classList.add("open");
        backdrop.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");
        setAuthStatus("", null);
        if (defaultTab === "register") {
            switchTab("register");
        } else {
            switchTab("login");
        }
        // focus first input for the chosen tab
        setTimeout(() => {
            const focusEl =
                defaultTab === "register"
                    ? document.getElementById("registerName")
                    : document.getElementById("loginEmail");
            if (focusEl) focusEl.focus();
        }, 0);
    }

    function closeModal() {
        backdrop.classList.remove("open");
        backdrop.setAttribute("aria-hidden", "true");
        document.body.classList.remove("modal-open");
    }

    function switchTab(tabName) {
        tabs.forEach((btn) => {
            btn.classList.toggle("active", btn.getAttribute("data-auth-tab") === tabName);
            btn.setAttribute("aria-selected", btn.classList.contains("active") ? "true" : "false");
        });
        loginForm.classList.toggle("active", tabName === "login");
        registerForm.classList.toggle("active", tabName === "register");
        if (authHeading && authSubheading) {
            if (tabName === "register") {
                authHeading.textContent = "Create your account";
                authSubheading.textContent = "Register to save your workspace.";
            } else {
                authHeading.textContent = "Welcome back";
                authSubheading.textContent = "Use your email to continue.";
            }
        }
    }

    // Load saved session if present
    const storedUser = localStorage.getItem("climate_user");
    if (storedUser) {
        try {
            currentUser = JSON.parse(storedUser);
            toggleLabel.textContent = "Sign out";
        } catch {
            currentUser = null;
        }
    }
    updateUserProfileUI();

    toggleBtn.addEventListener("click", () => {
        if (currentUser) {
            // Sign out
            currentUser = null;
            localStorage.removeItem("climate_user");
            localStorage.removeItem("climate_token");
            toggleLabel.textContent = "Sign in";
            updateUserProfileUI();
        } else {
            openModal("login");
        }
    });

    closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) {
            closeModal();
        }
    });

    tabs.forEach((btn) => {
        btn.addEventListener("click", () => {
            const tabName = btn.getAttribute("data-auth-tab");
            switchTab(tabName);
            setAuthStatus("", null);
        });
    });

    // Optional close actions
    if (continueGuestBtn) {
        continueGuestBtn.addEventListener("click", () => {
            closeModal();
        });
    }

    // Forgot password (demo UX only)
    if (forgotPwBtn) {
        forgotPwBtn.addEventListener("click", () => {
            setAuthStatus("Password reset is not enabled in this demo. Please register a new account.", "error");
        });
    }

    function wirePasswordToggle(toggleButton, inputId) {
        if (!toggleButton) return;
        toggleButton.addEventListener("click", () => {
            const input = document.getElementById(inputId);
            if (!input) return;
            const isPassword = input.getAttribute("type") === "password";
            input.setAttribute("type", isPassword ? "text" : "password");
            toggleButton.textContent = isPassword ? "Hide" : "Show";
            toggleButton.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
        });
    }

    wirePasswordToggle(loginPwToggle, "loginPassword");
    wirePasswordToggle(registerPwToggle, "registerPassword");

    async function authRequest(path, payload) {
        setAuthStatus("Connecting to server...", null);
        try {
            const response = await fetch(path, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });
            const data = await response.json();
            if (!response.ok || !data.ok) {
                const message = data.message || "Request failed.";
                throw new Error(message);
            }
            return data;
        } catch (err) {
            setAuthStatus(err.message || "Network error.", "error");
            throw err;
        }
    }

    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;
        if (!email || !password) {
            setAuthStatus("Please provide both email and password.", "error");
            return;
        }
        try {
            if (loginSubmitBtn) {
                loginSubmitBtn.disabled = true;
                loginSubmitBtn.textContent = "Signing in...";
            }
            const data = await authRequest("/api/login", { email, password });
            currentUser = data.user;
            localStorage.setItem("climate_user", JSON.stringify(data.user));
            localStorage.setItem("climate_token", data.token);
            toggleLabel.textContent = "Sign out";
            updateUserProfileUI();
            setAuthStatus("Login successful.", "success");
            setTimeout(closeModal, 700);
        } catch {
            // Error already shown in authStatus
        } finally {
            if (loginSubmitBtn) {
                loginSubmitBtn.disabled = false;
                loginSubmitBtn.textContent = "Sign in";
            }
        }
    });

    registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("registerName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        if (!name || !email || !password) {
            setAuthStatus("Please fill all fields.", "error");
            return;
        }
        if (password.length < 6) {
            setAuthStatus("Password must be at least 6 characters.", "error");
            return;
        }
        try {
            if (registerSubmitBtn) {
                registerSubmitBtn.disabled = true;
                registerSubmitBtn.textContent = "Creating...";
            }
            const data = await authRequest("/api/register", { name, email, password });
            currentUser = data.user;
            localStorage.setItem("climate_user", JSON.stringify(data.user));
            localStorage.setItem("climate_token", data.token);
            toggleLabel.textContent = "Sign out";
            updateUserProfileUI();
            setAuthStatus("Account created. You are now logged in.", "success");
            setTimeout(closeModal, 800);
        } catch {
            // Error already shown in authStatus
        } finally {
            if (registerSubmitBtn) {
                registerSubmitBtn.disabled = false;
                registerSubmitBtn.textContent = "Create account";
            }
        }
    });
}

/* Initialize all animations and logic on DOMContentLoaded */
document.addEventListener("DOMContentLoaded", () => {
    initDateTime();
    initCounters();
    initNavigation();
    initSidebarToggle();
    initThemeToggle();
    initPrediction();
    initAnomalyRefresh();
    generateAnomalies();
    initAuth();
    initCharts();
    initCountryTrends();

    // reveal sections after small delay for fade-in
    const sections = document.querySelectorAll(".dashboard-section");
    sections.forEach((sec, idx) => {
        sec.style.animationDelay = `${0.05 * idx}s`;
    });
});

/* Hide loader after window load (ensures fonts & charts ready) */
window.addEventListener("load", () => {
    setTimeout(hideLoader, 700);
});

