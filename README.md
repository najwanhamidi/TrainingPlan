# Evergreen Run Planner

A zero-build, offline-capable running training plan application with both a **GitHub Pages Web App** and a **Native Windows Desktop Counterpart**.

Designed around non-periodized year-round readiness **and** targeted race-day tapering, supporting **10 well-established, research- and textbook-documented training methods**:
1. **NSA+ Evergreen 14-Day Loop (Recommended)** — Sub-T backbone + alternating Weekend Ceiling (`Rønnestad 30/15s` or `Bakken X-Factor`) and Pre-Fatigued 4th-Dimension Durability Long Runs.
2. **Pure Norwegian Singles (NSA)** — Classic 3× weekly 30-min Sub-Threshold sessions + optional biweekly durability long run.
3. **Seiler Classic 80/20 Polarized (`4×8m`)** — Bimodal `<LT1` aerobic volume paired with Stephen Seiler's `4×8 min` Zone 3 HIT intervals.
4. **Polarized `30/15` + Extended `Sub-T` Hybrid** — Strictly Zone 1 easy volume paired with high-density VO2max `30/15s` and an extended `35-min Sub-T` session.
5. **Jack Daniels' `2Q` Running Formula** — Two structured Quality (`Q`) sessions rotating `I`, `R`, `T`, and `M` gears around easy `E`-pace volume.
6. **Tinman Critical Velocity (`CV`) System** — Coach Tom Schwartz's `CV` intervals + fast `200m` mechanics, `Tinman Tempo` / power, and progressive long runs.
7. **Pfitzinger Threshold & Endurance (`LT + MLR`)** — Continuous Lactate Threshold runs, midweek Medium-Long Runs (`MLR`), and fast-finish Endurance Long Runs.
8. **Hansons Cumulative Fatigue (`SOS`)** — Midweek Speed/Strength reps + dedicated Marathon-Pace Tempo + steady moderate Long Run on cumulative legs.
9. **Klaas Lok Easy Interval Method (`EIM` / Souplesse)** — Frequent relaxed aerobic `200m / 400m / 1000m` intervals with generous walk/jog recoveries + aerobic fartlek long run.
10. **Canova / Magness Lactate-Shuttle Over/Unders** — `CV + 200m` economy work + continuous `Sub-T / Steady Float` alternations + alternating Easy / Durability Long Runs.

---

## Core Features
- **LTHR or Manual Heart Rate Zones:** Enter your Lactate Threshold Heart Rate (default `178 bpm`) to auto-calculate all training HR bands (including `Easy`, `Steady`, `MP`, `Sub-T Long/Med/Short`, `LT2`, `CV`, and `Ceiling`), or toggle **Manual** to edit every zone directly.
- **Daniels–Gilbert VDOT Pace Calculator, Manual Paces & Heat/Humidity Adjuster:** Enter any recent race distance & finish time (default `5K` in `19:00`) to calculate VDOT, equivalent race predictions (`5K` to `Marathon`), and all training paces—or switch to **Manual** to input your own paces in `km` or `mi`. Includes a **Running Conditions** selector (`Ideal`, `Warm +3%`, `Hot & Humid +6%`) that slows pace targets while keeping internal LTHR HR caps unchanged.
- **Explicit Recovery Modalities Between Reps & Sets:** Every interval and multi-set workout explicitly specifies whether recovery must be done jogging (`🏃 MUST JOG`), floating (`⚡ MUST FLOAT`), walking/standing (`🚶/🧍 WALK OR STAND`), brisk walking (`🚶 MUST WALK`), jogging/walking (`🚶/🏃 JOG OR WALK`), or any (`✅ ANY: JOG/WALK/STAND`)—with physiological rationale and separate intra-set vs. inter-set instructions.
- **Exclude All Hill Work (Flat-Only Mode):** One-click toggle replaces all uphill sprints and hill combos across every method and alternative with flat-terrain equivalents (flat alactic accelerations, `30/15s`, or flat X-factor combos).
- **Stimulus-Matched Alternatives for Every Single Workout:** Every day (including Rest, Easy, Sub-T, VO2max/Ceiling, CV, Daniels R+T, Over/Unders, MP Tempo, EIM, Long Runs, Deloads, Taper days, and Race Day) includes **4 same-stimulus alternatives** preserving the exact physiological adaptation and time budget. Click any workout card to inspect recovery rules and swap alternatives in-place.
- **Repetition Editing & Research-Backed Dose Sufficiency:** Every repetition-based workout displays a live **Dose Sufficiency** verdict (`Optimal Research Dose`, `Light / Under-dosed`, `Aggressive Overload`, or `Excessive / Recovery Risk`) against literature-backed volume bands (for your `weekdayMin` slot and Deload/Taper scaling). Adjust reps or sets via **− / +** steppers or direct input—for **one specific date** or **Apply to All** matching workouts—and total duration, distance, charts, and exports update automatically.
- **Two Planning Modes:**
  - **Continuous Training:** Generate ongoing plans for any duration in **Weeks (`1–52`)** or **Months (`1–12`)**, with configurable autoregulated micro-deloads (`Every 4w` / `Every 5w` / `Off`) and 4-week HR-Ratchet checkpoints.
  - **Target Pre-Set Race Date:** Set a target race date & distance (`5K`–`Marathon`) with **Suggested Exponential Taper** (`7d` for 5K, `10d` for 10K, `12d` for 15K, `14d` for Half Marathon, `21d` for Marathon) or **Custom Taper Days** (`0–28`), culminating in a Race Day card with 4 pacing strategy options.
- **Workout Logging & Exports:** Check off workouts, record actual HR & notes, view live SVG Volume & Intensity Distribution charts, print/save to PDF, or export to **`.ics`**, **`.csv`**, and **`.json` backup** (including active workout alternatives).

---

## 1. Host on GitHub Pages (Web & Mobile PWA)
No Node.js or build step is required.
1. Push this repository to GitHub (branch `main` or `master`).
2. In your GitHub repo, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions** (the included `.github/workflows/pages.yml` deploys automatically) — *or* choose **Deploy from a branch (`main` / `/root`)**.
4. Open your published URL (`https://<your-username>.github.io/<repo-name>/`). You can also install it as an offline PWA on mobile or desktop.

---

## 2. Run the Windows Desktop App
Double-click **`Launch_Desktop_App.vbs`** (silent launch without a console window) or **`Launch_Desktop_App.bat`**, or run:
```powershell
python desktop/app.py
```
The desktop counterpart:
- Requires **only Python 3** (no external packages needed) and opens in a standalone chromeless app window.
- Automatically saves your settings and workout logs to `desktop/data/app_state.json`.
- Uses native Windows **Save As** dialogs when exporting `.ics`, `.csv`, and `.json` files.

### Optional: Build a Standalone `.exe`
If you want a single-file `EvergreenRunPlanner.exe` (via `uv` + PyInstaller):
```powershell
.\desktop\build_exe.ps1
```
