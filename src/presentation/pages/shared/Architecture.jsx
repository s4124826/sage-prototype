import { useState } from 'react';
import { ArrowUp, Cpu, ExternalLink, ShieldCheck } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, useStore, LAYERS } from '../../components/ui.jsx';
import { navigate } from '../../router.js';

const ARCH = [
  {
    layer: 'presentation', title: 'Presentation layer', sub: 'Power BI report & dashboard',
    comps: [
      { id: 'pages', name: 'Report pages', tech: 'Power BI report (custom SAGE theme, page navigator)', desc: 'Course dashboard and predictive risk pages for lecturers; pipeline and validation pages for administrators.', ucs: 'UC-02, UC-04, UC-05', page: { lecturer: 'overview', admin: 'validation' } },
      { id: 'drill', name: 'Drillthrough & tooltips', tech: 'Drillthrough page + 320×240 report page tooltip', desc: 'Student page opened from any student row: marks, online activity and risk compared with the class; mini profile on hover keeps pages uncluttered.', ucs: 'UC-04', page: { lecturer: 'overview' } },
      { id: 'alerts', name: 'Data alerts & subscriptions', tech: 'Dashboard card data alert, email subscription', desc: 'Lecturer-owned personal thresholds and subscriptions. They never change the agreed risk criteria.', ucs: 'UC-06', page: { lecturer: 'alerts' } },
    ],
  },
  {
    layer: 'data', title: 'Data layer', sub: 'Published semantic model',
    comps: [
      { id: 'model', name: 'Semantic model', tech: 'Power BI import model (≤ 1 GB, Pro licence)', desc: 'Consolidated students, courses, registrations, assessments, LMS activity and imported risk scores.', ucs: 'UC-03, UC-05' },
      { id: 'measures', name: 'DAX measures', tech: 'DAX (averages, submission rate, at-risk count)', desc: 'Every number on a page is a measure, so calculations are defined once (NFR-21).', ucs: 'UC-04, UC-05' },
      { id: 'criteria', name: 'Agreed risk criteria', tech: 'Model parameters in one shared semantic model (Singleton)', desc: 'Admin-controlled thresholds used to classify results (NFR-26).', ucs: 'UC-04, UC-06', page: { admin: 'governance' } },
      { id: 'versions', name: 'Published versions', tech: 'Last valid published dataset', desc: 'The previous valid version stays live until a new refresh succeeds (C-05, NFR-15).', ucs: 'UC-03', page: { admin: 'pipeline' } },
    ],
  },
  {
    layer: 'processing', title: 'Processing layer', sub: 'Power Query & scheduled refresh',
    comps: [
      { id: 'validate', name: 'Validation rules', tech: 'Power Query queries per dataset type (one Strategy per rule)', desc: 'Template, required fields, formats, duplicates and identifier consistency.', ucs: 'UC-02', page: { admin: 'validation' } },
      { id: 'consolidate', name: 'Consolidation', tech: 'Power Query merges on student_id', desc: 'Links records to exactly one student; reports unmatched records.', ucs: 'UC-03', page: { admin: 'pipeline' } },
      { id: 'import', name: 'Risk-score import', tech: 'Scheduled dataset refresh + CSV adapter', desc: 'Imports only Passed risk-score CSV files, converts each row into the internal risk-score structure (Adapter), then notifies alert and subscription observers (Observer).', ucs: 'UC-05, UC-06', page: { admin: 'pipeline' } },
    ],
  },
  {
    layer: 'ingestion', title: 'Ingestion layer', sub: 'SharePoint document library',
    comps: [
      { id: 'upload', name: 'Manual upload', tech: 'Access-controlled SharePoint library', desc: 'Five agreed datasets plus the risk-score CSV, as CSV or XLSX templates.', ucs: 'UC-01', page: { admin: 'library' } },
      { id: 'status', name: 'Status column', tech: 'SharePoint column: Pending validation / Passed / Requires correction', desc: 'Updated by the administrator after reviewing the validation report (C-03).', ucs: 'UC-01, UC-02', page: { admin: 'library' } },
      { id: 'history', name: 'Version history', tech: 'SharePoint versioning (≥ 100 major versions)', desc: 'Recovery of datasets, risk-score files and .pbix (NFR-16).', ucs: 'UC-01' },
    ],
  },
];

const IAM = { name: 'Identity & access management', tech: 'Microsoft Entra ID SSO + MFA · SharePoint permissions · Power BI row-level security', desc: 'Cross-cutting: authenticates every user, restricts uploads to administrators and limits lecturers to assigned courses (NFR-05, NFR-06).', ucs: 'All' };
const EXTERNAL = { name: 'External predictive model', tech: 'Python (scikit-learn) on a university-managed device', desc: 'Outside the SAGE boundary. Reads validated datasets from SharePoint and writes the risk-score CSV back for validation (C-08).', ucs: 'UC-05' };

export function Architecture() {
  const s = useStore();
  const role = s.session.user.role;
  const [sel, setSel] = useState(ARCH[0].comps[0]);
  const selLayer = sel === IAM ? 'iam' : sel === EXTERNAL ? 'external' : ARCH.find((l) => l.comps.includes(sel))?.layer;
  const target = sel.page?.[role];

  return (
    <AppShell title="Architecture" crumbs="How SAGE is built: four layers plus identity and access">
      <div className="grid g-main">
        <div className="stack">
          <p className="muted" style={{ margin: 0 }}>
            Live view of the Layered Architecture selected in Section 2.1. Data moves upward from ingestion to presentation, and each layer receives data only from the layer directly below it. Identity and access applies to every layer; the Python model sits outside the SAGE boundary. Select a component to see its role and open the screen that uses it.
          </p>
          <div className="arch">
            <div className="arch-layers">
              {ARCH.map((L, i) => (
                <div key={L.layer}>
                  <div className="arch-layer" style={{ borderColor: LAYERS[L.layer].color }}>
                    <div>
                      <div className="eyebrow" style={{ color: LAYERS[L.layer].color }}>Layer {4 - i}</div>
                      <h4>{L.title}</h4>
                      <div className="tiny muted">{L.sub}</div>
                    </div>
                    <div className="arch-comps">
                      {L.comps.map((c) => (
                        <button key={c.id} className="arch-comp" aria-pressed={sel === c} onClick={() => setSel(c)}>{c.name}</button>
                      ))}
                    </div>
                  </div>
                  {i < ARCH.length - 1 && <div className="flow-arrow" aria-hidden><ArrowUp size={18} /></div>}
                </div>
              ))}
            </div>
            <button className="arch-iam" aria-pressed={sel === IAM} onClick={() => setSel(IAM)}>
              <span><ShieldCheck size={16} aria-hidden style={{ verticalAlign: -3 }} /> Identity &amp; access (cross-cutting)</span>
            </button>
          </div>
          <button className="arch-external" style={{ cursor: 'pointer', textAlign: 'left', borderColor: sel === EXTERNAL ? 'var(--ink)' : undefined }} onClick={() => setSel(EXTERNAL)} aria-pressed={sel === EXTERNAL}>
            <Cpu size={22} aria-hidden />
            <div>
              <div style={{ fontWeight: 700 }}>Outside the SAGE boundary: external Python predictive model</div>
              <div className="small muted">Reads validated datasets from the library → writes risk-score CSV back to the Ingestion layer → validated like any other file.</div>
            </div>
          </button>
        </div>

        <Bp layer={selLayer} tech={sel.tech} trace={sel.ucs} className="card" style={{ alignSelf: 'start', position: 'sticky', top: 96 }}>
          <div className="eyebrow" style={{ color: LAYERS[selLayer].color }}>{LAYERS[selLayer].label}</div>
          <h2 className="section" style={{ marginTop: 4 }}>{sel.name}</h2>
          <p style={{ marginBottom: 8 }}>{sel.desc}</p>
          <dl className="small" style={{ margin: 0, display: 'grid', gridTemplateColumns: '110px 1fr', rowGap: 6 }}>
            <dt className="muted">Technology</dt><dd style={{ margin: 0 }}>{sel.tech}</dd>
            <dt className="muted">Use cases</dt><dd style={{ margin: 0 }}>{sel.ucs}</dd>
          </dl>
          {target && (
            <button className="btn primary" style={{ marginTop: 14 }} onClick={() => navigate(target)}>
              Open the screen <ExternalLink size={15} aria-hidden />
            </button>
          )}
          <hr className="divider" />
          <p className="tiny muted" style={{ margin: 0 }}>Tip: press <span className="kbd">B</span> on any page to see these layers overlaid on the real screens.</p>
        </Bp>
      </div>
    </AppShell>
  );
}
