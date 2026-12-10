import { useState } from 'react';
import { SlidersHorizontal, Cpu, ScrollText, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { Bp, Banner, useStore, fmtDateTime, fmtAgo } from '../../components/ui.jsx';
import { store } from '../../../data/dataStore.js';
import { RiskCriteria } from '../../../data/models.js';
import { COURSES, STUDENTS } from '../../../data/seed.js';
import { liveWeek, modelStatus, riskScoreOf } from '../../../data/measures.js';
import { canChangeRiskCriteria } from '../../../iam/accessControl.js';
import { StatTile, StatRow, ChartCard, SimpleBars, Gauge, pct } from '../../charts/kit.jsx';
import { useColors, RiskHistogram } from '../../charts/charts.jsx';
import { Pager, usePaged } from '../../components/ui.jsx';
import { AuditByAction, AuditByDay } from './adminCharts.jsx';
import { MODEL } from '../../../data/seed.js';
import { Users, Percent, Target, Crosshair, Boxes, ListChecks, Upload as UploadIcon, RefreshCw, Settings2 } from 'lucide-react';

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
  }[view] || ['Settings', ''];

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

  const c = useColors();
  const allScores = COURSES.flatMap((co) => STUDENTS[co.id].map((st) => riskScoreOf(st, liveWeek(co.id)))).filter((x) => x != null);
  const impact = COURSES.map((co) => { const p = preview(co); return { name: co.id, Now: p.now, 'With draft': p.next }; });
  const totalNow = impact.reduce((a, x) => a + x.Now, 0);
  const totalStudents = COURSES.reduce((a, co) => a + STUDENTS[co.id].length, 0);
  const pagedAudit = usePaged(s.audit, 8, 'audit');
  const actN = (re) => s.audit.filter((a) => re.test(a.action)).length;
  const versions = [
    { name: MODEL.version, Recall: Math.round(MODEL.recall * 100), Precision: Math.round(MODEL.precision * 100) },
    { name: MODEL.lowVersion.version, Recall: Math.round(MODEL.lowVersion.recall * 100), Precision: Math.round(MODEL.lowVersion.precision * 100) },
  ];

  return (
    <AppShell title={head[0]} crumbs={head[1]}>
      <div className="stack">
        {view === 'criteria' && <>
          <StatRow bp={['Card visuals · criteria parameters', 'NFR-26 · NFR-27']}>
            <StatTile icon={Target} label="Review suggested from" value={pct(s.criteria.reviewThreshold)} note={`Draft: ${pct(review)}`} ring={s.criteria.reviewThreshold} ringColor={c.concern} ringCaption="threshold" />
            <StatTile icon={Target} label="Monitor from" value={pct(s.criteria.monitorThreshold)} note={`Draft: ${pct(monitor)}`} ring={s.criteria.monitorThreshold} ringColor={c.watch} ringCaption="threshold" />
            <StatTile icon={Users} label="Students flagged" value={totalNow} unit={`of ${totalStudents}`} note={`All ${COURSES.length} courses`} ring={totalNow / totalStudents} ringColor={c.concern} ringCaption="of students" />
            <StatTile icon={Percent} label="With the draft" value={impact.reduce((a, x) => a + x['With draft'], 0)} unit="students" note="Goal: about 15% or less" ring={impact.reduce((a, x) => a + x['With draft'], 0) / totalStudents} ringColor={c.watch} ringCaption="of students" />
          </StatRow>
          <div className="dash-row r-1-1">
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
                “Review suggested” when chance ≥ <strong style={{ fontSize: 22, color: 'var(--concern-text)' }}>{Math.round(review * 100)}%</strong>
                <input type="range" min="0.5" max="0.95" step="0.05" value={review} onChange={(e) => setReview(+e.target.value)} aria-valuetext={`${Math.round(review * 100)}%`} />
              </label>
              <label className="field">
                “Monitor” when chance ≥ <strong style={{ fontSize: 22, color: 'var(--watch-text)' }}>{Math.round(monitor * 100)}%</strong>
                <input type="range" min="0.2" max="0.8" step="0.05" value={monitor} onChange={(e) => setMonitor(+e.target.value)} aria-valuetext={`${Math.round(monitor * 100)}%`} />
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
          <div className="stack">
            <ChartCard title="Risk scores across all courses" sub="Dashed lines show the draft thresholds" bp={['Column chart with constant lines from parameters', 'NFR-26', 'data']}>
              <RiskHistogram scores={allScores} review={review} monitor={monitor} />
            </ChartCard>
            <ChartCard title="Students flagged per course" sub="Now compared with the draft thresholds" bp={['Clustered column chart', 'NFR-27', 'data']}>
              <SimpleBars c={c} data={impact} bars={[{ key: 'Now', label: 'Now', color: c.ok }, { key: 'With draft', label: 'With draft', color: c.watch }]} height={200} />
            </ChartCard>
          </div>
          </div>
        </>}
        {view === 'audit' && <>
          <StatRow bp={['Card visuals · audit log counts', 'C-06 · NFR-09', 'iam']}>
            <StatTile icon={ListChecks} label="Events logged" value={s.audit.length} unit="in total" note="Kept for at least 90 days" />
            <StatTile icon={UploadIcon} label="Uploads and checks" value={actN(/Upload|Status|Validation/i)} unit="events" />
            <StatTile icon={RefreshCw} label="Combines and updates" value={actN(/Consolidation|refresh|Publish/i)} unit="events" />
            <StatTile icon={Settings2} label="Setting changes and access" value={actN(/criteria|alert|Subscription|Sign|access/i)} unit="events" />
          </StatRow>
          <div className="dash-row r-1-1">
            <ChartCard title="Events by type" sub="Most common actions" bp={['Bar chart by [Action]', 'C-06', 'iam']}><AuditByAction c={c} s={s} /></ChartCard>
            <ChartCard title="Events per day" sub="Last 14 days" bp={['Column chart by [Date]', 'C-06', 'iam']}><AuditByDay c={c} s={s} /></ChartCard>
          </div>
          <Bp layer="iam" tech="Power BI activity log + SharePoint audit (retained ≥ 90 days)" trace="C-06 · NFR-09" className="card flush">
            <div className="row" style={{ padding: '14px 18px' }}><ScrollText size={18} aria-hidden /><h2 className="card-title">Latest activity</h2><span className="spacer" /><span className="tiny muted">Uploads, status changes, refreshes, access and settings</span></div>
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
                <tbody>
                  {pagedAudit.rows.map((a) => (
                    <tr key={a.id}><td className="small" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(a.at)}</td><td className="small">{a.actor}</td><td><strong className="small">{a.action}</strong></td><td className="small">{a.target}</td><td className="small muted">{a.detail}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager paged={pagedAudit} label="events" />
          </Bp>
        </>}
        {view === 'model' && <>
          <StatRow bp={['Card visuals · model card', 'NFR-19 · AF-05.4', 'external']}>
            <StatTile icon={Boxes} label="Model in use" value={m.version} note={m.trainedOn} />
            <StatTile icon={Crosshair} label="Catches students in need" value={pct(m.recall)} note="Target 75% or more" ring={m.recall} ringColor={m.recall >= 0.75 ? c.good : c.watch} ringCaption="recall" />
            <StatTile icon={Target} label="Flags that were right" value={pct(m.precision)} note="Target 60% or more" ring={m.precision} ringColor={m.precision >= 0.6 ? c.good : c.watch} ringCaption="precision" />
            <StatTile icon={Users} label="Students with a result" value={allScores.length} unit={`of ${totalStudents}`} ring={allScores.length / totalStudents} ringColor={c.ok} ringCaption="scored" />
          </StatRow>
          <div className="dash-row r-3">
            <ChartCard title="Catches students who need support" sub="Recall, checked on past course offerings" bp={['Gauge visual', 'NFR-19', 'external']}>
              <Gauge c={c} value={m.recall} target={0.75} color={m.recall >= 0.75 ? c.good : c.watch} caption="of students in need were flagged" />
            </ChartCard>
            <ChartCard title="Flags that were right" sub="Precision, checked on past course offerings" bp={['Gauge visual', 'NFR-19', 'external']}>
              <Gauge c={c} value={m.precision} target={0.6} color={m.precision >= 0.6 ? c.good : c.watch} caption="of flagged students really needed support" />
            </ChartCard>
            <ChartCard title="Quality by model version" sub="Percent, higher is better" bp={['Clustered column chart', 'NFR-19', 'external']}>
              <SimpleBars c={c} data={versions} bars={[{ key: 'Recall', label: 'Recall', color: c.ok }, { key: 'Precision', label: 'Precision', color: c.watch }]} yMax={100} height={200} />
            </ChartCard>
          </div>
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
