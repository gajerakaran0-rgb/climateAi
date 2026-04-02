# Climate AI Analytics Dashboard

Simple, single‑page **Climate Change Analytics Dashboard** with:

- Dark, modern frontend (`index.html`, `style.css`, `script.js`)
- Charts powered by Chart.js
- Login / Register flow backed by a small **FastAPI + SQLite** backend (`backend/app.py`)

This project is meant as an internship/demo app, not production code.

---

## Prerequisites

- **Python 3.10+** installed and on your PATH
- **PowerShell** or Command Prompt on Windows
- No external database is required – the backend uses a local **SQLite** file.

---

## 1. Clone / open the project

Place all files in a folder such as:

```text
C:\Users\DELL\OneDrive\Documents\internship\project
```

From here on, paths will assume this project root.

---

## 2. Create and activate the virtual environment

Open **PowerShell** and run:

```powershell
cd "C:\Users\DELL\OneDrive\Documents\internship\project\backend"

# Create venv (only the first time)
python -m venv myenv

# Activate venv (PowerShell)
.\myenv\Scripts\activate
```

If PowerShell blocks activation because of execution policy, you can either:

```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process
.\myenv\Scripts\activate
```

or use **Command Prompt** instead and run:

```cmd
cd C:\Users\DELL\OneDrive\Documents\internship\project\backend
myenv\Scripts\activate.bat
```

---

## 3. Install backend dependencies

With the virtual environment **activated**:

```powershell
cd "C:\Users\DELL\OneDrive\Documents\internship\project\backend"
pip install -r requirements.txt
```

This installs:

- `fastapi`
- `uvicorn[standard]`

SQLite is built into Python, so no extra install is needed.

---

## 4. Run the FastAPI backend + serve the frontend

Still inside the activated venv and `backend` folder, start the server:

```powershell
python -m uvicorn app:app --reload --port 5000
```

You should see logs similar to:

```text
Uvicorn running on http://127.0.0.1:5000 (Press CTRL+C to quit)
```

Now open your browser and visit:

```text
http://localhost:5000/
```

The backend serves:

- `index.html`, `style.css`, `script.js` from the project root
- `POST /api/register` – create account (stored in `backend/climate_dashboard.db`)
- `POST /api/login` – authenticate user and issue a demo token

---

## 5. Using the dashboard

- Explore charts and climate KPIs on the main page.
- Click **“Sign in”** in the top‑right to:
  - **Register** (full name, email, password)
  - **Login** with existing credentials
- The app stores users in a local SQLite database file:

```text
backend/climate_dashboard.db
```

You can sign out using the same top‑right button; the profile switches back to **Guest / Not signed in**.

---

## 6. Stopping the app

In the terminal where Uvicorn is running, press:

```text
Ctrl + C
```

Then deactivate the virtual environment (optional):

```powershell
deactivate
```

That’s it – you now have a self‑contained climate analytics dashboard with a simple FastAPI/SQLite auth backend.*** End Patch```} ***!
"\n}"/>
