# SAGE prototype (ISYS3416 A2 · Group 03 Team 01)

A high-fidelity, clickable mock of SAGE as described in the A2 report: a **Power BI report** for lecturers, plus the **SharePoint library / Power Query pipeline** that administrators work in. All data is synthetic. Sign-in is a mock (no passwords), and the prototype uses no university or Microsoft branding.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/ (works from any folder, base './')
```

## Demo script (about 5 minutes)

1. **Sign in** as *Linh Pham (IT / Data Administrator)*, then approve the MFA number.
2. **Data pipeline (UC-03).** ISYS2101 is missing its week-6 LMS and risk-score files. Every other course is ready.
3. **Data library (UC-01).** Click the sample `ISYS2101_lms_activity_wk6.csv`, then **Validate now**.
4. **Validation (UC-02).** Run validation: 9 issues across 5 rule types. Mark it **Requires correction**.
5. Back in the library, upload `…_v2.csv`, validate it, and **Mark as Passed**. Do the same with `ISYS2101_risk_scores_wk6.csv`.
6. **Data pipeline.** **Consolidate ISYS2101**, then **Run scheduled refresh**. Version 14 goes live.
7. Open **Demo scenarios** (bottom right) and switch to **Lecturer**.
8. **Course dashboard (UC-04).** Weekly brief, KPIs, indicator selector, the "Students meeting the agreed risk criteria" panel, and the filter/sort student table. Click a student to open the drillthrough page. BUSM2300 is locked by row-level security.
9. **Predictive risk (UC-05).** Distribution with the agreed thresholds, per-student results and change since last week.
10. **Alerts (UC-06).** Pinned at-risk tile (8, above the threshold of 5), the data alert that fired, the email subscription, the email preview and the bell.
11. Press **B** for *Blueprint mode*. Every element then shows its architecture layer, the Power BI / SharePoint feature behind it, and its US/AC/FR IDs.

**Demo scenarios** also switches on the alternative flows: upload connection drop, validation interrupted, consolidation or refresh failure (the previous version stays live), model below NFR-19 ("Indicative only"), no usable predictive results, and an administrator without upload permission. **Reset demo data** restores the starting state.

## Code structure = Layered Architecture (report §2.1)

| Folder | Layer | What it stands for |
|---|---|---|
| `src/ingestion/` | Ingestion | SharePoint library: dataset templates, upload, Pending validation status |
| `src/processing/` | Processing | Power Query: validation rules (**Strategy**), consolidation, scheduled refresh with `RefreshPublisher` → alert/subscription observers (**Observer**) |
| `src/data/` | Data | Semantic model: entities (`models.js`), store, DAX-style measures (`measures.js`), synthetic seed |
| `src/presentation/` | Presentation | Power BI report pages, charts, shell, Blueprint overlay |
| `src/iam/` | Cross-cutting IAM | Entra ID SSO + MFA mock, SharePoint permissions, row-level security |

The Python scoring model sits outside the system boundary. It only appears as the risk-score CSV that goes through the same upload and validation steps.
