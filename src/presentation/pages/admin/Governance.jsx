import { useState } from 'react';
import { SlidersHorizontal, Cpu, ScrollText, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { Bp, Banner, useStore, fmtDateTime, fmtAgo } from '../../components/ui.jsx';
import { store } from '../../../data/dataStore.js';
import { RiskCriteria } from '../../../data/models.js';
import { COURSES, STUDENTS } from '../../../data/seed.js';
import { liveWeek, modelStatus, riskScoreOf } from '../../../data/measures.js';
import { canChangeRiskCriteria } from '../../../iam/accessControl.js';

export function Governance() {
  const s = useStore();
  const [review, setReview] = useState(s.criteria.reviewThreshold);
  const [monitor, setMonitor] = useState(s.criteria.monitorThreshold);
  const changed = review !== s.criteria.reviewThreshold || monitor !== s.criteria.monitorThreshold;
  const invalid = monitor >= review;
  const m = modelStatus();
  const view = useView('governance');
  const head = {
    criteria: ['Risk thresholds', 'When a student is flagged. Used everywhere in SAGE; only administrators can change them.'],
    model: ['Prediction model', 'The risk model runs outside SAGE. Check whether its results are reliable this week.'],
    audit: ['Activity log', 'Uploads, checks, updates, sign-ins and setting changes'],
  }[view];

  const preview = (c) => {
    const draft = new RiskCriteria({ reviewThreshold: review, monitorThreshold: monitor });
    const scores = STUDENTS[c.id].map((st) => riskScoreOf(st, liveWeek(c.id)));
    return { now: scores.filter((x) => s.criteria.meets(x)).length, next: scores.filter((x) => draft.meets(x)).length, total: scores.length };
  };

  const save = () => {
    store.update((st) => {
      const ver = `1.${st.criteriaLog.length}`;
      st.criteriaLog.unshift({ at: Date.now(), by: st.session.user.name, change: `Review suggested ≥ ${review.toFixed(2)}, Monitor ≥ ${monitor.toFixed(2)}`, version: ver });
      st.criteria = new RiskCriteria({ reviewThreshold: review, monitorThreshold: monitor, updatedBy: st.session.user.name, updatedAt: Date.now() });
    });
    store.log('Risk criteria changed', 'Agreed risk criteria', `Review ≥ ${review.toFixed(2)}, Monitor ≥ ${monitor.toFixed(2)}`);
    store.toast('success', 'Agreed risk criteria updated', 'All pages, at-risk lists and alerts now use the new thresholds. Lecturers’ personal alert thresholds were not changed.');
  };

  return (
    <AppShell title={head[0]} crumbs={head[1]}>
      <div className="stack" style={{ maxWidth: view === 'audit' ? undefined : 860 }}>
        {view === 'criteria' && <>
          <Bp layer="data" tech="Model parameters in one location (What-if / parameter table)" trace="NFR-26 · NFR-27 · C-07" className="card">
            <div className="card-head">
              <SlidersHorizontal size={18} aria-hidden />
              <div>
                <h2 className="card-title">Agreed risk criteria</h2>
                <p className="card-sub">Used everywhere students are flagged. Only administrators can change them.</p>
              </div>
            </div>
            {!canChangeRiskCriteria(s.session.user) && <Banner kind="warn" title="Read only">Only IT / Data Administrators can change the agreed criteria.</Banner>}
            <div className="grid g-2">
              <label className="field">
                “Review suggested” when risk score ≥ <strong style={{ fontSize: 22, color: 'var(--concern-text)' }}>{review.toFixed(2)}</strong>
                <input type="range" min="0.5" max="0.95" step="0.05" value={review} onChange={(e) => setReview(+e.target.value)} aria-valuetext={review.toFixed(2)} />
              </label>
              <label className="field">
                “Monitor” when risk score ≥ <strong style={{ fontSize: 22, color: 'var(--watch-text)' }}>{monitor.toFixed(2)}</strong>
                <input type="range" min="0.2" max="0.8" step="0.05" value={monitor} onChange={(e) => setMonitor(+e.target.value)} aria-valuetext={monitor.toFixed(2)} />
              </label>
            </div>
            {invalid && <div style={{ marginTop: 10 }}><Banner kind="error" title="Monitor threshold must be lower than Review threshold">Lower the Monitor threshold or raise the Review threshold.</Banner></div>}
            <div className="eyebrow" style={{ margin: '16px 0 8px' }}>Students flagged</div>
            <table className="data">
              <thead><tr><th>Course</th><th className="num">Now</th><th className="num">With draft</th><th className="num">Share of class</th></tr></thead>
              <tbody>
                {COURSES.map((c) => {
                  const p = preview(c);
                  return (
                    <tr key={c.id}><td>{c.id} · {c.name}</td><td className="num">{p.now}</td><td className="num" style={{ fontWeight: 700 }}>{p.next}</td><td className="num">{Math.round((p.next / p.total) * 100)}%</td></tr>
                  );
                })}
              </tbody>
            </table>
            <p className="footnote" style={{ margin: '10px 0' }}>Flagging much more than about 15% of a class tends to cause alert fatigue.</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" disabled={!changed} onClick={() => { setReview(s.criteria.reviewThreshold); setMonitor(s.criteria.monitorThreshold); }}>Discard</button>
              <button className="btn primary" disabled={!changed || invalid || !canChangeRiskCriteria(s.session.user)} onClick={save}><Save size={15} aria-hidden /> Apply criteria</button>
            </div>
            <hr className="divider" />
            <div className="eyebrow" style={{ marginBottom: 6 }}>Change log</div>
            {s.criteriaLog.map((l, i) => (
              <div key={i} className="small" style={{ padding: '4px 0' }}><span className="chip tone-primary">v{l.version}</span> {l.change} <span className="muted">· {l.by} · {fmtAgo(l.at)}</span></div>
            ))}
          </Bp>

        </>}
        {view === 'audit' && <>
          <Bp layer="iam" tech="Power BI activity log + SharePoint audit (retained ≥ 90 days)" trace="C-06 · NFR-09" className="card flush">
            <div className="row" style={{ padding: '14px 18px' }}><ScrollText size={18} aria-hidden /><h2 className="card-title">Latest activity</h2><span className="spacer" /><span className="tiny muted">Uploads, status changes, refreshes, access and settings</span></div>
            <div className="table-wrap" style={{ maxHeight: 360 }}>
              <table className="data">
                <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
                <tbody>
                  {s.audit.slice(0, 40).map((a) => (
                    <tr key={a.id}><td className="small" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(a.at)}</td><td className="small">{a.actor}</td><td><strong className="small">{a.action}</strong></td><td className="small">{a.target}</td><td className="small muted">{a.detail}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Bp>
        </>}
        {view === 'model' && <>
        <Bp layer="external" tech="Python (scikit-learn) model card" trace="NFR-19 · C-02 · C-08" className="card">
          <div className="card-head">
            <Cpu size={18} aria-hidden />
            <div><h2 className="card-title">Predictive model card</h2><p className="card-sub">Runs outside SAGE</p></div>
          </div>
          <div className="row" style={{ marginBottom: 12 }}>
            {m.meets ? <span className="chip tone-good"><CheckCircle2 size={14} aria-hidden /> Meets quality target</span> : <span className="ribbon"><AlertTriangle size={14} aria-hidden /> Below quality target: Indicative only</span>}
          </div>
          <dl className="small" style={{ display: 'grid', gridTemplateColumns: '120px 1fr', rowGap: 8, margin: 0 }}>
            <dt className="muted">Version</dt><dd className="mono" style={{ margin: 0 }}>{m.version}</dd>
            <dt className="muted">Recall (at-risk)</dt><dd style={{ margin: 0 }}><strong>{m.recall.toFixed(2)}</strong> <span className="muted">target ≥ 0.75</span></dd>
            <dt className="muted">Precision</dt><dd style={{ margin: 0 }}><strong>{m.precision.toFixed(2)}</strong> <span className="muted">target ≥ 0.60</span></dd>
            <dt className="muted">Trained on</dt><dd style={{ margin: 0 }}>{m.trainedOn}</dd>
            <dt className="muted">Inputs</dt><dd style={{ margin: 0 }}>Assessment marks, submission status, LMS activity trend. No sensitive attributes.</dd>
            <dt className="muted">Output</dt><dd className="mono" style={{ margin: 0, fontSize: 11.5 }}>student_id, course_id, risk_score, model_version, scoring_date</dd>
          </dl>
          <hr className="divider" />
          <p className="footnote">Supports lecturer review only. SAGE never records academic decisions.</p>
        </Bp>
        </>}
      </div>
    </AppShell>
  );
}
