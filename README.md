# Evergreen Run Planner

A training-plan generator for runners who **don't periodise** — who train week in, week out and want to be reasonably ready to race whenever a race turns up.

**Live:** https://najwanhamidi.github.io/TrainingPlan/

- 36 documented training methods, each as a rolling microcycle rather than a block
- **Every method labelled for the race distances it is built for** — 800 m through ultra and trail
- 163 interchangeable workouts across 37 stimuli, every recovery prescribed and justified
- Pace zones from **7 race calculators**, heart-rate zones from **6 published systems** — pick any one, the average, a curated suggestion, or enter your own
- Every workout offers alternatives that carry **the same stimulus**, so a swap changes how it feels, never what it trains
- Every recovery states whether to **jog, float, walk or stand** — and why
- Every rep count is checked against a **research-backed dose band** and is editable
- Continuous mode, or count back from a race date with an evidence-based taper
- Works offline as an installable PWA; a desktop launcher is included

---

## Quick start

1. Open the live site, or any local static server (`python3 -m http.server 8000`).
2. Enter a recent race result and your LTHR in the sidebar.
3. Pick the distance you want to race in the sidebar, then a method. The plan appears immediately.
4. Click any session to see its full structure, swap it, or change the reps.

Everything is stored in your browser. Nothing is sent anywhere.

---

## How the zones work

Enter **one** recent race and the app runs it through seven independent calculators — or add an optional **second race** and it fits an eighth model to you personally:

| Model | How it is computed here |
|---|---|
| **VDOT (V.O2)** | Direct port of the Daniels & Gilbert formulas used by vdoto2.com, including the slower-runner adjustment below VDOT 39 |
| **McMillan** | McMillan calculates server-side, so this interpolates between 17 reference results sampled from the official calculator (5K 12:30–50:00); typically within a few seconds |
| **Tinman** | Direct port of Tom Schwartz's Final Surge calculator formulas |
| **Hansons** | Reproduces the Luke Humphrey calculator — exponents 1.08 (≤3 km), 1.07 (2 mi), 1.06 (≥4 km), times truncated to whole seconds |
| **Riegel / RunnersCalc** | T₂ = T₁ × (D₂/D₁)^1.06, with the Pfitzinger LT tool |
| **80/20 Endurance** | Direct port of the 8020endurance.com zone calculator |
| **Cameron** | Dave Cameron's model — more conservative than Riegel over long distances |
| **Two-race** *(optional)* | Fits **your own** distance–time exponent from two races instead of assuming the generic 1.06, plus critical speed and D′. The only model here calibrated to you rather than to a population |

Each model is then asked for the **same thirteen training zones**. Where a model publishes a value it is used directly; where it does not, the value is derived from *that model's own* anchors, never from another model's. The three sub-threshold tiers are set as fixed fractions of each model's own threshold speed, following the 2.0–3.5 mmol lactate ladder of the Norwegian model, so a sub-T pace can never cross that model's own LT2.

You can then train from:

- **Suggested** — each zone taken from the calculator actually built for it (the Zones tab shows the reasoning per row)
- **Average** — the mean of every model that produces a value
- **Any single model** — one column, self-consistent
- **Manual** — your own numbers, seeded from whichever source you had selected

Heart rate works the same way. Each training zone is mapped onto the published zones of Friel (running), Friel (cycling), 80/20, Coggan, COROS or Garmin, so you can see exactly which zone of which system you are being asked to sit in. Where a system is too coarse to resolve a zone (Friel's Z1 covers everything below 85% LTHR), the app says so rather than pretending otherwise.

### The optional second race

Every single-race model has to assume how your pace decays with distance — Riegel's 1.06 exponent, or something equivalent. Give the app a second race at a different distance and it fits **your** exponent instead. A runner whose exponent comes out at 1.08 fades more over distance than the generic model expects, and every generic calculator will have been flattering their marathon predictions.

Critical speed and D′ come from the same fit, but they are only meaningful from efforts of roughly 2–20 minutes. Fitted from, say, a 10 km and a marathon, critical speed collapses towards the marathon asymptote and comes out *slower* than threshold, which is physiologically impossible. The app detects this, refuses to use it for any training zone, reads critical velocity off your personal exponent instead, and says so rather than quietly serving a wrong number.

Entirely optional. Leave it off and nothing changes.

### Sub-threshold tiers scale with fitness

The three sub-T tiers are set as a fraction of each model's own threshold speed. Those fractions were originally calibrated on elite physiology, where the lactate curve is steep and the whole ladder compresses into a few seconds per kilometre — and applying one fixed table to everyone prescribed sub-threshold work that crept closer and closer to threshold as fitness fell, which is exactly how a sub-T session quietly becomes a threshold session.

The offsets are now widened in proportion to how far your threshold pace sits behind the elite reference, with the fastest tier scaled most because it was the most wrong. The result tracks the known shape of the lactate–velocity relationship — roughly 2–4 s/km per mmol for an elite, 5–8 for a well-trained runner, 8–15 for a recreational one:

| Marathon | Threshold | Sub-T short | Sub-T medium | Sub-T long |
|---|---|---|---|---|
| 2:05 | 2:51 | −2 s/km | −4 | −6 |
| 3:15 | 4:21 | −5 | −9 | −13 |
| 4:15 | 5:35 | −8 | −13 | −19 |
| 5:00 | 6:27 | −10 | −16 | −23 |

A useful sanity check falls out of it: for a trained marathoner the sub-T long tier lands on marathon pace, which is right — marathon pace *is* about 2.0–2.5 mmol.

### The thirteen training zones

Recovery · Easy/aerobic · Steady/LT1 · Marathon pace · Sub-T long reps · Sub-T medium reps · Sub-T short reps · Threshold/MLSS · Critical velocity · Interval (3–5 min reps) · vVO₂max (short reps) · Repetition · Strides

Interval pace and vVO₂max pace are separate on purpose. vVO₂max can only be raced for eight or nine minutes, so it suits reps of a minute or less. Reps of three to five minutes use interval pace: what you could race for 12–15 minutes. For a 1:25 half marathoner that is about 3:38/km against 3:30/km.

A few sessions are set by race distance instead of by zone — 800 m pace, 1500 m pace, Horwill's five paces — and use your predicted pace for that distance.

Heat and humidity ease the **paces** and leave the **heart-rate caps** alone, which is the right way round: in the tropics the HR cap is the real target and the watch pace is the casualty.


---

## Which method for which distance

Every method is rated against eight race distances:

| Rating | Meaning |
|---|---|
| **3** | Built for it |
| **2** | Works well |
| **1** | Usable with adjustment |
| blank | Not what it is for — it may build useful fitness, but it will not make you specifically good at that distance |

Distances covered: **800 m · 1500 m/mile · 5 km · 10 km · half marathon · marathon · 50 km and beyond · trail & cross-country**.

The **Which distance?** tab shows the full matrix and a shortlist per distance. The sidebar has a race-distance filter that narrows the method list to what actually fits. In race-target mode the app warns you if the method you have chosen is not aimed at the race you have entered — for example, picking Billat 30/30 for a marathon.

Each method also carries a written note explaining *why* it sits where it does. A few examples:

- **Hansons Cumulative Fatigue** — marathon 3, half 3, 10 km 1, 800 m blank. A marathon method first; short-distance racers find the long run too slow and the speed work too sparse.
- **Billat vVO₂max 30/30** — 1500 m 3, 5 km 3, 10 km 2, half 1. vVO₂max is closest to 3–5 km race speed.
- **Maffetone MAF** — ultra 3, marathon 2, 10 km 1. Low-intensity by design: genuinely useful for ultras and rebuilding, actively unhelpful for racing short.
- **Durability-First** — half 3, marathon 3, ultra 3, 10 km 1. Aimed at the back half of long races; of little use under about an hour.

---

## The methods

36 methods across 16 families. Each one carries its summary, the race distances it suits, what it is best for, why it works, the research behind it, any caution, and its full rolling cycle laid out week by week.

**Sub-threshold** — NSA+ Evergreen (4-week rolling loop), Pure Norwegian Singles, Norwegian Double Threshold, Lactate-Guided Threshold Intervals (LGTIT), Tjelta Sub-Threshold with Uphill Work, Minimalist Sub-T + Strides

**Threshold** — Daniels Threshold / Cruise Intervals

**Polarized** — Seiler 80/20 (4 × 8 min), Rønnestad 30/15 Micro-Intervals, Billat vVO₂max 30/30, HIIT Format Rotation

**Multi-pace / pyramidal** — Daniels 2Q, Tinman Critical Velocity, McMillan All-Round Rotation, Classic Pyramidal Distribution, Polarized/Sub-T Hybrid

**Endurance** — Pfitzinger Threshold & Endurance, Hansons Cumulative Fatigue

**Race-specific** — Canova Percentage-Based Specific Work, Magness Lactate-Shuttle Over/Unders

**Aerobic** — Lydiard Aerobic Model (evergreen form), Klaas Lok Easy Interval Method, Maffetone MAF Base, Fartlek System

**Middle distance** — Horwill Five-Pace / Multi-Tier, Iglói Short-Interval Sets, Gerschler–Reindell Heart-Rate Intervals, Middle-Distance Special Endurance

**Group traditions** — Iten Group Week (Kenyan model), High-Volume Aerobic (ekiden model)

**Ultra & mountain** — Ultra-Endurance Back-to-Back, Mountain & Vertical Specific

**Other** — Hudson Adaptive Running, Durability-First Model, Threshold + Concurrent Strength, Cross-Country / Hill-Strength

Several of these (Lydiard and Canova above all) were designed as periodised blocks. What the app renders is a non-periodised reading of them, and each says so.

---

## Workouts, alternatives and dose

Workouts are grouped by **stimulus**, not by name. When you swap a session, only workouts from the same stimulus group are offered — the swap changes how the session feels, never what it trains.

Every rep count and rep length is editable within documented bounds, and the dose is checked against a research-backed band for that stimulus:

```
24      32           40      min quality
├───────┼────────────┤
    ▲ 30 — optimal
```

Elite rep counts do not transfer unchanged to slower paces: 25 × 400 m is 25 minutes for Jakob Ingebrigtsen and 40 minutes for most of us. The app rescales the defaults to **your** paces and your slot length, and tells you when it has.

Every recovery between reps states which modality applies and why:

| Modality | What is allowed | Why |
|---|---|---|
| **Must jog** | Jogging only | Keeps VO₂ kinetics elevated so the next rep starts from a raised baseline |
| **Must float** | Steady pace, never a jog | Keeps lactate circulating so the muscle keeps oxidising it — that clearance is the point |
| **Jog or walk** | Either, but keep moving | Clears metabolites without driving HR back up |
| **Must walk** | Walk, no jogging | Unloads calf and Achilles between high-force reps |
| **Walk or stand** | Either, no jogging | Maximises phosphocreatine resynthesis (~25–30 s half-life) |
| **Any** | Jog, walk or stand | Sub-T targets a concentration, not oxygen kinetics — the form of recovery barely matters |
| **Jog back down** | Easy descent | The descent *is* the recovery; hard downhills are where the damage comes from |
| **Full recovery** | Stand, walk, stretch | Alactic work needs near-complete recovery or it becomes an anaerobic session |
| **Walk back down** | Walk down, no jogging | Short hill sprints are chosen for high force with almost no eccentric load — jogging down puts that load straight back in |
| **Walk or jog back up** | Easy return, walking is fine | On downhill reps the descent was the work and the climb is the recovery; pushing it gives you neither stimulus |
| **Jog–walk–jog** | Equal distance to the rep, 10 s walk each end | Klaas Lok's structure: the equal-distance recovery is what keeps fast reps genuinely easy |

Some sessions regulate themselves rather than following a fixed count. The Gerschler–Reindell intervals end the rep when heart rate reaches a ceiling, end the recovery when it falls to a floor, and end the *session* when that recovery stops arriving inside ninety seconds — so the dose is set by the day, not by the plan.

---

## Load, volume and progression

**Training load.** Every session is scored as running training stress, computed from pace against your threshold — no heart-rate data and no extra input required, because the segments already carry a pace and the zone engine already knows threshold pace. Intensity factor is `threshold pace ÷ segment pace`; load is `hours × IF² × 100`, so an hour at threshold is 100 by definition and a typical 62-minute sub-threshold single lands around 80.

From that the app derives weekly load, a 42-day chronic load, week-on-week ramp rate, and **Foster's monotony and strain** — mean daily load against its spread. Monotony above about 2.0 means the days have all become the same size, which is the precise failure a repeating microcycle can drift into and which nothing else in the app could see.

It also checks quality density against the volume underneath it: as a rough guide the aerobic volume supports about one quality session per 25–30 km, so three quality days is comfortable at 80 km and too many at 50.

> The acute:chronic workload ratio is shown as a **description of how sharply load is changing, not as an injury prediction**. That use of it has been seriously challenged on methodological grounds — mathematical coupling between its own numerator and denominator producing spurious correlation — so the app reports the ramp and declines to make the risk claim.

**Weekly volume as an input.** Tell the app what you actually run and it either warns you when the plan drifts more than 10%, or solves the weekday slot length to hit the target. You can set the target in **minutes as well as kilometres, and minutes is the safer choice** — time is what you actually control, and the kilometre figure depends on the pace model being right.

**Progression.** Non-periodised does not mean static; real evergreen training still creeps, a rep at a time. Optional gentle (+2% a cycle) or standard (+4%) progression applies to the **quality dose** rather than volume, and each session **stops growing once its dose would leave the effective range for its stimulus** — the ceiling is physiological, not an arbitrary number.

Templates are now held constant within a cycle and changed at the boundary, so you repeat a session often enough to see it improve rather than meeting a different workout every week. Over 16 weeks on standard, a Tuesday sub-T session goes 30 → 37 minutes of quality while never leaving its band.

## Checking your zones against reality

Paces come from a race; heart-rate bands come from your LTHR. The two are derived independently, and until now nothing checked that they agreed.

They cannot be reconciled from first principles — there is no pace-to-heart-rate transfer function without a measurement — but **one paired observation is enough**. Give the app an average pace and average heart rate from a steady effort and it expresses the heart rate as a fraction of LTHR, reads off where that sits on the %LTHR ladder, takes the fraction-of-threshold-speed the pace ladder assigns there, and works back to an implied threshold pace. Comparing that with the race-derived one says which anchor is out, in which direction, and by how much.

Worth knowing: a pace and heart rate taken straight from the app's own prescribed bands reconcile to within a second, which is a useful check that the two independent calibrations line up.

The result comes with its caveats attached, because one reading in Malaysian afternoon heat will read as "not fit enough" when nothing is wrong. Races can also carry a date now, and the app flags them as they go stale.

### Acting on a zone check

A check that only tells you something is wrong is half a feature. The panel now works out what each possible repair would actually cost, and lets you apply it.

There are only two anchors to move, so there are only two repairs:

- **Update the race result.** The app back-solves the race time that would produce the threshold your runs imply, then re-derives everything from it — every model, every zone, every pace in the plan. It goes through the normal resolve path rather than overriding one number, so nothing is left inconsistent. A test asserts the round trip: after applying, the same reading reconciles as "agree".
- **Update the LTHR.** Paces stay as they are and only the heart-rate bands move. If believing the race would need a correction of more than 8 bpm, the panel says so — a threshold heart rate rarely drifts that far, and needing a big move is itself evidence that the race, not the heart rate, is the stale anchor.

Every change is **undoable**, and the undo snapshots only the fields the change touched, so it cannot quietly revert edits made elsewhere in the meantime.

**One reading is not evidence.** You can now keep a record of checks, and the suggestion works from their median rather than from whatever you typed last. Confidence is judged on whether the readings *agree*, not how many there are — three readings scattered over 20 s/km say less than two that land together, and the app will not recommend a change off a weak signal. With a single reading it always recommends doing nothing yet.

## How closely the methods follow their sources

All 36 methods were reviewed in version 2.10. How far each was checked:

- **Read against sources:** Norwegian double threshold, the singles family, Daniels, Seiler, Rønnestad, Billat, Hansons, Tinman, Pfitzinger, McMillan, Lydiard, Horwill, Iglói, Lok, Canova, Iten, ekiden, Koop, Maffetone, Gerschler, middle-distance training, the Mona and Jono fartleks, and the durability, strength and uphill research. These were articles, abstracts, interviews and published plans, not the original books.
- **Lightly checked:** Hudson (hill-sprint guidance only), Magness (use of alternations only), Buchheit & Laursen (format list only), and cross-country and mountain training (general coaching guides).
- **No single source exists:** the pyramidal, hybrid, durability, minimalist and threshold-plus-strength weeks are built from research findings, not from a named plan.
- **Weekly layouts are often the app's own.** Several of these coaches never published a repeating week. Where the app arranged one from their principles, the method's research note says so.
- **Volume is scaled.** Elite versions run twice a day. These fit one run a day unless the method is double threshold.

---

## NSA+ Evergreen and the published method

NSA+ Evergreen is **this app's own hybrid**, not a published plan. Its base is Norwegian Singles as popularised by James Copeland (sirpoc): three sub-threshold sessions a week, 20–25% of weekly time in the reps, everything else easy.

Version 2.9 corrected it against the public guides to that method. The rule it had broken: a faster session or a hard long run **replaces** a sub-T session and is never added on top. The old loop added the hard long run, giving four hard days in most weeks and a hard Saturday straight into a hard Sunday. Now every variant has at most three hard days a week.

| Week | Weekday quality (Balanced) | Long run |
|---|---|---|
| 1 | Sub-T short, medium, long | Easy |
| 2 | Sub-T short, medium, VO₂max | Easy |
| 3 | Sub-T short, medium | With sub-T blocks |
| 4 | Sub-T medium, CV | With marathon pace |

Hard days are never back to back, including across the Sunday–Monday boundary, unless the rest day and long-run day make it impossible: a Sunday or Monday long run with Tuesday, Thursday or Saturday off forces one pair every four weeks.

The same limit applies to three related methods. **Pure Norwegian Singles** keeps its long run easy every week. In week B of **LGTIT** and **Tjelta Sub-Threshold** the hard long run replaces a weekday session: one sub-T session in LGTIT, and the flat short-rep session in Tjelta, so both hill sessions stay.

**Published paces (optional, off by default).** The two singles methods can use the community's race-pace equivalents: 3 min reps at 12–15 km pace, 6 min at 20 km to half-marathon pace, 10 min at 25–30 km pace. They are faster than this app's own sub-T paces, and the short reps land close to threshold pace, which is why they are opt-in. With a maximum heart rate entered, the option also applies the published easy-run limit of 70% of maximum.

Sources: the [Norwegian Singles guide](https://norwegiansingles.run/Norwegian-Singles.pdf) and the [community archive of modifications](https://sites.google.com/view/sub-threshold/modifications). Copeland's book itself was not consulted.

## Setting the fatigue exponent yourself

Every model here answers "what does this race time mean at other distances" with a fatigue exponent of its own choosing — Riegel's 1.06, Hansons' sliding 1.06–1.08, VDOT's curve. The two-race model fits the exponent from your own results, but needs a second race to do it.

You can now simply state it. Someone who has raced for years knows whether they hold pace over distance or fade, and that is worth more than a constant fitted to a 1977 road-race database.

A manual exponent becomes a **full pace source**, deriving every zone the same way the two-race model does — threshold read off your projection at 60 minutes, critical velocity at 30, VO₂max at 10 — minus critical speed and D′, which genuinely need two efforts and cannot be conjured from a number you typed. A test asserts the equivalence: set k to the value your two races fit, and the manual model reproduces the two-race threshold.

Reference points are one click away: **1.060** generic, **1.077** Riegel's own fit for running men, **1.083** for running women, **1.059** for men between 40 and 70. If a two-race fit exists, the panel offers to adopt it.

It tells you what the number is doing as you move it — the marathon, 10 km and 5 km times your race projects at that exponent — and it pushes back when the value will mislead:

- Outside the usual 1.04–1.10, with which direction is implausible and why.
- A **high** exponent projected from a **long** race, or a **low** one from a **short** race. These are the two combinations that quietly produce nonsense, and the marathon is where low exponents do their damage.
- A manual value that disagrees with the exponent your own two races actually fit. Your results are better evidence than a typed number, and the app says so.

What a manual exponent deliberately does **not** touch: the named models keep their own constants, because a Riegel column with someone else's exponent in it is not Riegel. The Vickers–Vertosick marathon model also keeps k = 1.07, which is baked into its published regression — changing it would not be that model any more.

## Two more models

**Karvonen (% heart-rate reserve).** The six existing heart-rate systems are all anchored on LTHR. Karvonen is anchored on the reserve between your resting and maximum heart rate, which makes it the only one here that accounts for resting heart rate — and in practice the most conservative about keeping easy runs easy. It needs a resting and a maximum heart rate, and is simply absent until you give both; it never guesses a maximum from your age.

It also gives a free consistency check. Karvonen puts its threshold boundary at 90% of reserve, so if your LTHR sits far from there, your three heart-rate numbers cannot all be right — and the app says which one to suspect.

**Vickers & Vertosick (2016) for the marathon.** Every other model here converts one distance into another and knows nothing about the runner. This one is a regression fitted on 2,303 recreational runners that takes **weekly training volume** as an input, which is what actually decides whether a half-marathon time survives the last 10 km of a marathon.

Riegel is well calibrated up to the half marathon but gives marathon times at least ten minutes too fast for about half of recreational runners; this model was built to fix exactly that and roughly halved the error on its authors' validation set. The app feeds it the volume your plan is already producing, and shows what the same race would convert to at other volumes — as a description of what volumes went with what times in that cohort, not as a promise.

Only Model 1 is implemented. The paper puts Model 2's coefficients in a supplement rather than the article, so there is no verified source for them here. The implemented coefficients were checked against independently reported behaviour before use: from a 1:45 half they give a correction of 18.8 minutes at 20 miles a week and −0.4 at 60, against the reported "about 20" and "about 1".

---

## Sending the plan to a watch or a treadmill

### intervals.icu

Every session exports as **intervals.icu workout-builder text** — the native syntax, so a watch executes the steps rather than displaying a note. Repeated reps collapse into `Nx` blocks, and the rationale, dose and recovery instructions travel in the description. Take it as a markdown file to paste session by session, or as JSON shaped for the events bulk endpoint to upload the plan in one request; rest days come through as calendar notes so the week still reads as planned.

**About the range alerts.** Garmin's own documentation is explicit that when a workout step carries an intensity target — a pace or heart-rate range — the watch alerts you on leaving the range and again on re-entering it, and that **these alerts cannot be switched off**. intervals.icu users have hit exactly this and found no workaround. No flag in any workout file changes it, and this app does not pretend otherwise.

What you *can* control is which steps carry a target at all, and how wide it is. So that is what the export exposes:

- **Step targets** — pace, heart rate as % of LTHR, or none at all. intervals.icu runs a planned workout in a single metric throughout, so this is one choice for the whole file, not per step.
- **Pace as a percentage of threshold or as absolute mm:ss.** Percentages keep following your intervals.icu threshold as you get fitter; absolute freezes today's numbers into the file.
- **Range or single value** — and a single value alerts *more*, not less, since there are now two sides of one number to cross.
- **Widen every range** by 5, 10 or 15 s/km. Past about 10 the sub-threshold tiers stop being distinguishable, which is the thing this plan is built on.
- **Targets on easy, warm-up, cool-down and recovery steps** — off by default. Most of the buzzing comes from steps where the exact pace is irrelevant, so dropping their targets removes the bulk of it and leaves the work that counts fully targeted.

Heart-rate targets are written as `% LTHR` rather than raw bpm, because absolute bpm is not valid intervals.icu syntax and because a percentage keeps following your threshold.

### qdomyos-zwift (treadmill)

Every pace becomes a belt speed in km/h, written as the XML training program QZ runs — one file per session, named by week and date, delivered as a zip with a README recording the settings they were built for.

The options are the ones that decide whether a session survives the trip to a belt:

- **Belt top speed and speed increment.** Both matter more than they look. A 0.5 km/h increment at threshold is a ~9 s/km rounding error, coarser than the gaps between the sub-threshold tiers.
- **Segments faster than the belt** — cap them or leave them out. **Strides are the usual casualty**: they are prescribed near 20 km/h, which no consumer treadmill reaches and no belt can accelerate to inside twenty seconds. Capping them turns a neuromuscular stimulus into a tempo rep wearing the same name; omitting is at least honest. Either way, run them outside. Omitting a rep takes its recovery with it, so the file never contains a jog recovering from nothing.
- **Recovery between reps** — as prescribed, always a walk, or always stopped. The default follows what each session actually requires, since whether a recovery must be jogged is part of the stimulus.
- **Incline**, written on every row and held constant. QZ's incline compensation has been reported to override an explicit `forcespeed` target when the incline changes mid-workout, so this exporter does not vary it.
- **`forcespeed`** — whether QZ drives the belt or only displays the target — plus fan speed and HR loop time.

Whatever you choose, the export tells you which sessions it changed and by how much, rather than quietly handing you a slower workout.

### One session at a time

Open any workout and there is an **Export this session** menu in its footer. Most of the time that is what you actually want — you are about to run Tuesday's session, not re-import sixteen weeks.

It copies the intervals.icu workout **straight to the clipboard**, because the workout builder is a paste target and a file would only be a detour; or gives you the same text as a file, the treadmill XML, or a one-event `.ics`. Rest days say so instead of handing you an empty file.

The options are the same ones, stored once and shared: set your belt's top speed here and the whole-plan export already knows it, and the other way round. Both option panels are reachable from the session menu too.

The zip is written by a small store-only zip encoder in `export-devices.js`, so the app still has no dependencies.

---

## Scheduling

**Continuous** — repeat the method's cycle for any number of weeks or months, with optional deload weeks (or none at all, which is the default: every week is a full week).

**Target a race** — pick a date and distance and the plan counts back, inserting a taper. Suggested taper lengths run from 7 days (5 km) to 16 days (marathon), or set your own.

The taper follows what the evidence supports: **volume falls progressively to around 42–60% of normal while intensity and session frequency are held**. A meta-analysis of tapering in endurance athletes found that a 41–60% volume reduction over 8–14 days, with intensity and frequency unchanged, reliably improves time-trial performance; cutting intensity instead does not. Elite British marathoners taper a median of 14 days and cut continuous running volume to about half.

In the final 10 days the app also removes strength work, collapses any double-threshold day to a single session, adds a short sharpener two days out and a shakeout the day before, and replaces everything after the race with recovery guidance.

---

## Exports

- **Calendar (.ics)** — one event per session with the full structure, paces, heart rates and recovery instructions in the description
- **Spreadsheet (.csv)** — one row per session with volume, quality minutes, dose verdict and intensity split
- **Plain text (.txt)** — the whole plan including the zone table
- **Settings (.json)** — your configuration and every session you have swapped or edited, reloadable on any device
- **Print** — clean print layout with the controls removed

---

## Running it

### Web

Any static server:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

### Desktop

```bash
python desktop/app.py
```

On Windows, double-click `Launch_Desktop_App.vbs` (no console window) or `Launch_Desktop_App.bat`.

The launcher serves the app locally and opens it in a dedicated window — a native window if `pywebview` is installed, otherwise Chrome/Edge/Brave in `--app` mode, otherwise your default browser. Serving over HTTP rather than `file://` means the service worker, caching and storage behave exactly as they do on the hosted site.

### Mobile

Open the live site and use *Add to Home Screen*. It installs as a PWA and works offline.

---

## Tests

```bash
node tests/run.js
```

163 tests covering the pace models against published values, zone ordering and monotonicity, every workout template at three slot lengths, every dose band, every method in both scheduling modes, distance-suitability data, back-to-back long-run weeks, taper behaviour, hill exclusion, terrain substitution, quality-day spacing across all 42 rest/long-day combinations, recovery-modality consistency rules, the fitness-scaled sub-threshold bands, the two-race fit and its critical-speed guard, load and monotony arithmetic, the volume solver, progression bounds, zone reconciliation, overrides, source-accuracy checks on the methods (interval pace, hard-day limits, what each method actually schedules), and every export format including the intervals.icu step syntax, the treadmill XML shape and the zip encoder. CI runs them on every push before deploying.

---

## Honest limitations

- No plan knows how you are recovering. The dose bands describe what has worked in research and elite practice, not what will work for you this week.
- Where the evidence is genuinely unsettled, the app says so. The clearest case: a 2025 individual-participant network meta-analysis of 13 studies and 348 athletes found **no significant difference** between polarized and pyramidal distributions for VO₂max or time-trial performance. The shape of your week matters less than running the easy days easily and the hard days at the right intensity.
- Race-equivalent predictions disagree between models by design — that spread reflects genuine disagreement about how performance scales with distance, not an error. Riegel in particular is optimistic beyond the half marathon.
- The McMillan model is interpolated, not exact.

---

## References

- Casado A, Foster C, Bakken M, Tjelta LI. *Does lactate-guided threshold interval training within a high-volume low-intensity approach represent the next step in the evolution of distance running training?* (2023)
- Rosenblat MA, Watt JA, Arnold JI, et al. *Which training intensity distribution intervention will produce the greatest improvements in maximal oxygen uptake and time-trial performance in endurance athletes? A systematic review and network meta-analysis of individual participant data.* Sports Medicine (2025)
- Seiler S, et al. *Adaptations to aerobic interval training: interactive effects of exercise intensity and total work duration.* Scand J Med Sci Sports (2013)
- Almquist NW, et al. *Systemic and muscular responses to effort-matched short intervals and long intervals in elite cyclists.* Scand J Med Sci Sports (2020)
- Fleckenstein D, et al. *Faster intervals, faster recoveries – intensified short VO₂max running intervals are inferior to traditional long intervals in terms of time spent above 90% VO₂max.* Front Sports Act Living (2024)
- Smyth B, et al. on durability in 82,303 marathon runners. Sports Medicine (2022)
- Buchheit M, Laursen PB. *High-intensity interval training, solutions to the programming puzzle.* Sports Medicine (2013)
- Horwill F. *Five Pace Training Theory* / multi-tier system, British Milers' Club; and Long M, on its legacy and the four-second rule
- Iglói M., via Magness S. (*Science of Running*) and contemporary accounts of Bob Schul's and László Tábori's training
- Gerschler W. & Reindell H., the original interval method and its cardiac rationale
- Koop J. *Training Essentials for Ultrarunning*, on back-to-back long runs as block training
- Wang Z, Wang YT, Gao W, Zhong Y. *Effects of tapering on performance in endurance athletes: a systematic review and meta-analysis.* PLoS One (2023)
- Spilsbury KL, et al. *Tapering strategies in elite British endurance runners.* Eur J Sport Sci (2015)
- Llanos-Lagos C, et al. *The effect of strength training methods on middle- and long-distance runners' athletic performance.* Sports Medicine (2024)
- Hunter B, et al. *Durability of parameters associated with endurance running in marathoners.* Eur J Sport Sci (2025); and Journal of Sports Sciences (2025) on biomechanical durability and decoupling
- Ferley DD, Osborn RW, Vukovich MD. *The effects of uphill vs. level-grade high-intensity interval training on VO₂max, Vmax, VLT, and Tmax in well-trained distance runners.* J Strength Cond Res (2013)
- Haugen T, et al. *Crossing the golden training divide: the science and practice of training world-class 800- and 1500-m runners.* Sports Medicine (2021)
- Barnes KR, et al. *Effects of different uphill interval-training programs on running economy and performance.* Int J Sports Physiol Perform (2013)
- Daniels J, *Daniels' Running Formula*; Pfitzinger P & Douglas S, *Advanced Marathoning*; Humphrey L, *Hansons Marathon Method*; Hudson B & Fitzgerald M, *Run Faster*; Verheul H & Lok K, *The Easy Interval Method*; Lydiard A, *Running to the Top*; Canova R, *Marathon Training: A Scientific Approach*

---

## Disclaimer

A personal tool, not affiliated with any of the coaches, authors, calculators or brands named. All credit for the methods belongs to their authors. Nothing here is medical advice — if something hurts, stop and see a professional.
