import { useState } from 'react';
import { BellRing, Mail, Pin, Save, Trash2, Info, Inbox, ArrowRight, CalendarClock, ShieldCheck, Bell } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, Banner, Switch, Sparkline, useStore, Empty, fmtAgo, fmtDateTime } from '../../components/ui.jsx';
import { CourseSlicer, AccessDenied } from './Overview.jsx';
import { atRiskHistory, atRiskStudents, courseKpis, liveWeek } from '../../../data/measures.js';
import { authorisedCourses, canViewCourse } from '../../../iam/accessControl.js';
import { DataAlert, EmailSubscription } from '../../../data/models.js';
import { COURSES } from '../../../data/seed.js';
import { store, nextId } from '../../../data/dataStore.js';
import { navigate, useRoute } from '../../router.js';

export function Alerts() {
  const s = useStore();
  const { params } = useRoute();
  const mine = authorisedCourses(s.session.user);
  const courseId = params.course || mine[0].id;
  const allowed = canViewCourse(s.session.user, courseId);
  return (
    <AppShell title="Risk alerts & notifications" crumbs="Alerts · UC-06">
      <div className="stack">
        <div className="row"><CourseSlicer courseId={courseId} onSelect={(id) => navigate('alerts', { course: id })} /></div>
        {allowed ? <AlertsView key={courseId} courseId={courseId} previewId={params.preview} /> : <AccessDenied courseId={courseId} onBack={() => navigate('alerts', { course: mine[0].id })} />}
      </div>
    </AppShell>
  );
}

function AlertsView({ courseId, previewId }) {
  const s = useStore();
  const user = s.session.user;
  const course = COURSES.find((c) => c.id === courseId);
  const k = courseKpis(courseId);
  const history = atRiskHistory(courseId);
  const alert = s.alerts.find((a) => a.lecturerId === user.id && a.courseId === courseId);
  const sub = s.subscriptions.find((x) => x.lecturerId === user.id && x.courseId === courseId);
  const notes = s.notifications.filter((n) => n.lecturerId === user.id && n.courseId === courseId).sort((a, b) => b.createdAt - a.createdAt);
  const preview = notes.find((n) => n.id === previewId) || notes.find((n) => n.channel === 'email');
  const noResults = s.demo.noRiskResults;

  const [threshold, setThreshold] = useState(alert ? String(alert.threshold) : '5');
  const [frequency, setFrequency] = useState(alert?.frequency || 'daily');
  const [email, setEmail] = useState(alert?.email ?? true);
  const n = Number(threshold);
  const err = threshold === '' || !Number.isInteger(n) ? 'Enter a whole number of students.'
    : n < 0 ? 'The threshold cannot be negative.'
      : n >= course.enrolled ? `The threshold must be below the class size (${course.enrolled}).` : null;
  const dirty = !alert || alert.threshold !== n || alert.frequency !== frequency || alert.email !== email;
  const wouldTrigger = !err && k.atRisk > n;

  const saveAlert = () => {
    store.update((st) => {
      const existing = st.alerts.find((a) => a.lecturerId === user.id && a.courseId === courseId);
      if (existing) Object.assign(existing, { threshold: n, frequency, email, active: true });
      else st.alerts.push(new DataAlert({ id: nextId('al'), lecturerId: user.id, courseId, threshold: n, frequency, email }));
    });
    store.log(alert ? 'Data alert updated' : 'Data alert created', `${courseId} at-risk count`, `Threshold above ${n}, ${frequency}, email ${email ? 'on' : 'off'}`);
    store.toast('success', alert ? 'Alert updated' : 'Alert created', `You will be notified when more than ${n} students in ${courseId} meet the agreed criteria after a refresh.`);
  };
  const removeAlert = () => {
    store.update((st) => { st.alerts = st.alerts.filter((a) => a !== alert); });
    store.log('Data alert deleted', `${courseId} at-risk count`, '');
    store.toast('info', 'Alert deleted', 'You will no longer receive data alerts for this course.');
  };
  const toggleSub = (on) => {
    store.update((st) => {
      const ex = st.subscriptions.find((x) => x.lecturerId === user.id && x.courseId === courseId);
      if (ex) ex.active = on;
      else st.subscriptions.push(new EmailSubscription({ id: nextId('sub'), lecturerId: user.id, courseId, active: on }));
    });
    store.log(on ? 'Subscription on' : 'Subscription off', `${courseId} at-risk students view`, user.email);
    store.toast(on ? 'success' : 'info', on ? 'Subscribed' : 'Subscription paused', on ? `The at-risk student view will be emailed to you after the first refresh each day.` : 'No more scheduled emails for this course.');
  };

  return (
    <>
      <div className="grid g-main" style={{ alignItems: 'start' }}>
        <div className="stack">
          <Bp layer="presentation" tech="Pinned dashboard card · DAX [At-risk count]" trace="US-07 · AC-26 · FR-26" note="Power BI data alerts can only be set on card, KPI and gauge tiles pinned to a dashboard — so the alert lives on this card." className="card alert-card">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <div className="eyebrow"><Pin size={12} aria-hidden style={{ verticalAlign: -1 }} /> Dashboard tile · {courseId}</div>
                <h2 className="card-title" style={{ marginTop: 4 }}>Students meeting the agreed risk criteria</h2>
              </div>
              {alert && <span className="chip tone-primary"><BellRing size={13} aria-hidden /> Alert above {alert.threshold}</span>}
            </div>
            {noResults ? (
              <Empty icon={Info} title="Count unavailable">The latest refresh had no usable predictive results, so no alert can be evaluated. Alerts resume after the next successful refresh with risk scores (AF-06.1).</Empty>
            ) : (
              <div className="row" style={{ alignItems: 'flex-end', gap: 24, marginTop: 8 }}>
                <div>
                  <div style={{ fontSize: 52, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.03em', color: wouldTrigger ? 'var(--concern-text)' : 'var(--ink)' }}>{k.atRisk}</div>
                  <div className="small muted">of {k.students} students · data to week {liveWeek(courseId)}</div>
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <Sparkline values={history.map((h) => h.count)} width={320} height={64} threshold={err ? undefined : n} color="var(--concern)" label={`At-risk count by week: ${history.map((h) => `week ${h.week} ${h.count}`).join(', ')}. Alert threshold ${n}.`} />
                  <div className="row tiny muted" style={{ justifyContent: 'space-between' }}>
                    <span>Wk {history[0]?.week}</span>
                    <span>Dashed line = your alert threshold</span>
                    <span>Wk {history[history.length - 1]?.week}</span>
                  </div>
                </div>
              </div>
            )}
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn sm" onClick={() => navigate('overview', { course: courseId, filter: 'atrisk' })}>Review these students <ArrowRight size={14} aria-hidden /></button>
            </div>
          </Bp>

          <Bp layer="presentation" tech="Power BI data alert (Manage alerts pane)" trace="AC-26 · AC-27 · FR-26 · FR-27 · TC-07-01 · TC-07-02" className="card">
            <div className="card-head">
              <BellRing size={18} aria-hidden />
              <div style={{ flex: 1 }}>
                <h2 className="card-title">{alert ? 'Edit your data alert' : 'Set a data alert'}</h2>
                <p className="card-sub">Get notified when the count on this tile goes <strong>above</strong> your threshold after a dataset refresh.</p>
              </div>
            </div>
            <div className="grid g-3" style={{ alignItems: 'start' }}>
              <label className="field">
                Notify me when the count is above
                <input className="input" type="number" min="0" max={course.enrolled - 1} inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} aria-invalid={!!err} aria-describedby="thr-help" />
                <span id="thr-help" className="tiny" style={{ color: err ? 'var(--concern-text)' : 'var(--muted)', fontWeight: 500 }}>{err || `Currently ${k.atRisk} — ${wouldTrigger ? 'this would alert at the next change' : 'no alert at the current level'}`}</span>
              </label>
              <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend style={{ padding: 0, marginBottom: 6 }}>Maximum frequency</legend>
                <div className="slicer" role="radiogroup" aria-label="Maximum notification frequency">
                  {[['hourly', 'At most once an hour'], ['daily', 'At most once a day']].map(([v, l]) => (
                    <button key={v} role="radio" aria-checked={frequency === v} aria-pressed={frequency === v} onClick={() => setFrequency(v)}>{l}</button>
                  ))}
                </div>
              </fieldset>
              <div className="field">
                Delivery
                <div className="small" style={{ fontWeight: 500 }}><Bell size={13} aria-hidden style={{ verticalAlign: -2 }} /> Power BI Notification centre (always)</div>
                <Switch checked={email} onChange={setEmail} label={<span className="small" style={{ overflowWrap: "anywhere" }}>Also email me at {user.email}</span>} />
              </div>
            </div>
            <div className="human-note" style={{ marginTop: 14 }}>
              <ShieldCheck size={18} aria-hidden style={{ flex: 'none' }} />
              <span>This is <strong>your personal</strong> alert. It does not change the agreed risk criteria (review ≥ {s.criteria.reviewThreshold.toFixed(2)}), which only administrators control — other lecturers and the at-risk list are unaffected (C-07).</span>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
              {alert && <button className="btn danger" onClick={removeAlert}><Trash2 size={15} aria-hidden /> Delete alert</button>}
              <button className="btn primary" disabled={!!err || !dirty} onClick={saveAlert}><Save size={15} aria-hidden /> {alert ? 'Save changes' : 'Create alert'}</button>
            </div>
            {alert?.lastTriggeredAt && <p className="tiny muted" style={{ marginBottom: 0 }}>Last triggered {fmtAgo(alert.lastTriggeredAt)}. Alerts only fire when the count changes, so an unchanged count never repeats a notification.</p>}
          </Bp>

          <Bp layer="presentation" tech="Power BI email subscription (after data refresh)" trace="AC-28 · AC-29 · FR-28 · FR-29 · TC-07-03" className="card">
            <div className="card-head">
              <Mail size={18} aria-hidden />
              <div style={{ flex: 1 }}>
                <h2 className="card-title">Email subscription · at-risk student view</h2>
                <p className="card-sub">A snapshot of the students meeting the agreed criteria in {courseId}, sent after the first successful refresh of the day.</p>
              </div>
              <Switch checked={!!sub?.active} onChange={toggleSub} label={<span className="sr-only">Subscribe to the {courseId} at-risk student view</span>} />
            </div>
            <dl className="small" style={{ display: 'grid', gridTemplateColumns: '120px 1fr', rowGap: 6, margin: 0 }}>
              <dt className="muted">Recipient</dt><dd style={{ margin: 0 }}>{user.email} <span className="muted">(only you — row-level security applies to the snapshot)</span></dd>
              <dt className="muted">Schedule</dt><dd style={{ margin: 0 }}><CalendarClock size={13} aria-hidden style={{ verticalAlign: -2 }} /> After data refresh · at most once per day</dd>
              <dt className="muted">Status</dt><dd style={{ margin: 0 }}>{sub?.active ? <span className="chip tone-good">Active</span> : <span className="chip tone-na">Off</span>} {sub?.lastSentDay && <span className="muted">· last sent {sub.lastSentDay}</span>}</dd>
            </dl>
          </Bp>
        </div>

        <div className="stack">
          <Bp layer="presentation" tech="Subscription email rendered by Power BI" trace="AC-28 · FR-28" className="card">
            <div className="card-head"><Inbox size={18} aria-hidden /><div><h2 className="card-title">Email preview</h2><p className="card-sub">{preview ? `Delivered ${fmtDateTime(preview.createdAt)}` : 'What the next delivery will look like'}</p></div></div>
            <EmailPreview courseId={courseId} note={preview} user={user} />
          </Bp>
          <Bp layer="presentation" tech="Power BI Notification centre" trace="AC-27 · AC-29" className="card flush">
            <div className="row" style={{ padding: '14px 18px' }}><Bell size={18} aria-hidden /><h2 className="card-title">History for {courseId}</h2></div>
            {notes.length === 0 ? (
              <Empty icon={Bell} title="Nothing yet">Alerts and subscription deliveries appear here after a dataset refresh. (Demo: switch to the administrator, publish week 6 on the Data pipeline page, then come back.)</Empty>
            ) : (
              <div style={{ display: 'grid', gap: 8, padding: '0 14px 14px' }}>
                {notes.map((x) => (
                  <button key={x.id} className="sample" onClick={() => navigate('alerts', { course: courseId, preview: x.id })} aria-pressed={preview?.id === x.id} style={preview?.id === x.id ? { borderColor: 'var(--ink)' } : null}>
                    <div className={`notif-ico ${x.channel === 'alert' ? 'tone-concern' : 'tone-primary'}`}>{x.channel === 'alert' ? <BellRing size={16} aria-hidden /> : <Mail size={16} aria-hidden />}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{x.title}</div>
                      <div className="tiny muted">{fmtAgo(x.createdAt)} · {x.channel === 'alert' ? 'Data alert' : 'Email subscription'}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Bp>
        </div>
      </div>
    </>
  );
}

function EmailPreview({ courseId, note, user }) {
  const course = COURSES.find((c) => c.id === courseId);
  const isAlert = note?.channel === 'alert';
  const list = note?.payload?.students || atRiskStudents(courseId).map((s) => ({ id: s.id, name: s.name, score: s.score }));
  return (
    <div className="email">
      <div className="email-head">
        <div className="tiny muted">From: Power BI &lt;no-reply@powerbi.example&gt;</div>
        <div className="tiny muted">To: {user.email}</div>
        <div style={{ fontWeight: 700, marginTop: 4 }}>{note?.title || `Subscription: At-risk students — ${course.id}`}</div>
      </div>
      <div className="email-body">
        {isAlert ? (
          <>
            <p style={{ marginTop: 0 }}>{note.body}</p>
            <div className="row" style={{ gap: 10 }}>
              <div className="card" style={{ padding: 12, flex: 1 }}><div className="tiny muted">Before</div><strong style={{ fontSize: 22 }}>{note.payload?.prev}</strong></div>
              <div className="card" style={{ padding: 12, flex: 1, borderColor: 'var(--concern)' }}><div className="tiny muted">Now</div><strong style={{ fontSize: 22, color: 'var(--concern-text)' }}>{note.payload?.count}</strong></div>
              <div className="card" style={{ padding: 12, flex: 1 }}><div className="tiny muted">Your threshold</div><strong style={{ fontSize: 22 }}>{note.payload?.threshold}</strong></div>
            </div>
          </>
        ) : (
          <>
            <p style={{ marginTop: 0 }}>Hi {user.name.replace(/^Dr\.\s*/, '').split(' ')[0]}, here is today’s snapshot of <strong>{course.id} {course.name}</strong> after the scheduled refresh.</p>
            <div className="small" style={{ fontWeight: 700, marginBottom: 6 }}>{list.length} students meet the agreed risk criteria</div>
            <table className="data" style={{ fontSize: 12 }}>
              <thead><tr><th>Student</th><th className="num">Score</th></tr></thead>
              <tbody>
                {list.slice(0, 6).map((r) => <tr key={r.id}><td>{r.name} <span className="muted mono">{r.id}</span></td><td className="num mono">{r.score?.toFixed(2)}</td></tr>)}
                {list.length > 6 && <tr><td colSpan={2} className="muted small">+ {list.length - 6} more in the report</td></tr>}
              </tbody>
            </table>
          </>
        )}
        <button className="btn primary sm" style={{ marginTop: 12 }} onClick={() => navigate('overview', { course: courseId, filter: 'atrisk' })}>Go to report</button>
        <p className="tiny muted" style={{ marginBottom: 0 }}>Results support your professional review and do not represent academic decisions. Sent by SAGE · university email only.</p>
      </div>
    </div>
  );
}
