import { useState } from 'react';
import { BellRing, Mail, Save, Trash2, Info, ArrowRight, Bell } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { Bp, Switch, Sparkline, useStore, Empty, HowTo, Pager, usePaged, fmtRisk, fmtAgo, fmtDateTime } from '../../components/ui.jsx';
import { CourseBar, AccessDenied } from './Overview.jsx';
import { StatTile, StatRow, ChartCard, SimpleBars } from '../../charts/kit.jsx';
import { useColors } from '../../charts/charts.jsx';
import { CURRENT_WEEK } from '../../../data/seed.js';
import { Users, BellDot, Send, MailCheck, Inbox, MailOpen } from 'lucide-react';
import { atRiskHistory, atRiskStudents, courseKpis } from '../../../data/measures.js';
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
  const view = useView('alerts');
  const head = {
    alert: ['My alert', 'Get a message when more students need your support, so you don’t have to keep checking'],
    email: ['Daily email', 'Receive the list of students who may need support in your inbox'],
    inbox: ['Messages', 'Alerts and emails SAGE has sent you'],
  }[view];
  return (
    <AppShell title={head[0]} crumbs={head[1]}>
      <div className="stack">
        {view === 'alert' && <HowTo id="alerts" steps={['Pick a number of students', 'Choose how often and where', 'Click “Save”']} />}
        <CourseBar courseId={courseId} onSelect={(id) => navigate('alerts', { course: id, view })} allowed={allowed} />
        {allowed ? <AlertsView key={`${courseId}-${view}`} courseId={courseId} previewId={params.preview} view={view} /> : <AccessDenied courseId={courseId} trace="AF-07.2" onBack={() => navigate('alerts', { course: mine[0].id })} />}
      </div>
    </AppShell>
  );
}

function AlertsView({ courseId, previewId, view }) {
  const s = useStore();
  const user = s.session.user;
  const course = COURSES.find((c) => c.id === courseId);
  const k = courseKpis(courseId);
  const history = atRiskHistory(courseId);
  const alert = s.alerts.find((a) => a.lecturerId === user.id && a.courseId === courseId);
  const sub = s.subscriptions.find((x) => x.lecturerId === user.id && x.courseId === courseId);
  const notes = s.notifications.filter((n) => n.lecturerId === user.id && n.courseId === courseId).sort((a, b) => b.createdAt - a.createdAt);
  const preview = notes.find((n) => n.id === previewId) || notes[0];
  const noResults = s.demo.noRiskResults;

  const [threshold, setThreshold] = useState(alert ? String(alert.threshold) : '5');
  const [frequency, setFrequency] = useState(alert?.frequency || 'daily');
  const [email, setEmail] = useState(alert?.email ?? true);
  const n = Number(threshold);
  const err = threshold === '' || !Number.isInteger(n) ? 'Enter a whole number.'
    : n < 0 ? 'Cannot be negative.'
      : n >= course.enrolled ? `Must be below the class size (${course.enrolled}).` : null;
  const dirty = !alert || alert.threshold !== n || alert.frequency !== frequency || alert.email !== email;
  const above = !err && k.atRisk > n;

  const saveAlert = () => {
    store.update((st) => {
      const existing = st.alerts.find((a) => a.lecturerId === user.id && a.courseId === courseId);
      if (existing) Object.assign(existing, { threshold: n, frequency, email, active: true });
      else st.alerts.push(new DataAlert({ id: nextId('al'), lecturerId: user.id, courseId, threshold: n, frequency, email }));
    });
    store.log(alert ? 'Data alert updated' : 'Data alert created', `${courseId} at-risk count`, `Threshold above ${n}, ${frequency}, email ${email ? 'on' : 'off'}`);
    store.toast('success', alert ? 'Alert saved' : 'Alert created', `You'll be notified when more than ${n} students in ${courseId} may need support.`);
  };
  const removeAlert = () => {
    store.update((st) => { st.alerts = st.alerts.filter((a) => a !== alert); });
    store.log('Data alert deleted', `${courseId} at-risk count`, '');
    store.toast('info', 'Alert deleted', `No more alerts for ${courseId}.`);
  };
  const toggleSub = (on) => {
    store.update((st) => {
      const ex = st.subscriptions.find((x) => x.lecturerId === user.id && x.courseId === courseId);
      if (ex) ex.active = on;
      else st.subscriptions.push(new EmailSubscription({ id: nextId('sub'), lecturerId: user.id, courseId, active: on }));
    });
    store.log(on ? 'Subscription on' : 'Subscription off', `${courseId} at-risk students view`, user.email);
    store.toast(on ? 'success' : 'info', on ? 'Daily email on' : 'Daily email off', on ? 'You will get the list after each day’s first update.' : `No more daily emails for ${courseId}.`);
  };

  const latestEmail = notes.find((x) => x.channel === 'email');
  const c = useColors();
  const alertN = notes.filter((x) => x.channel === 'alert').length;
  const emailN = notes.filter((x) => x.channel === 'email').length;
  const unreadN = notes.filter((x) => !x.read).length;
  const weekOf = (t) => CURRENT_WEEK - Math.floor((Date.now() - t) / (7 * 864e5));
  const histData = history.map((h) => ({ name: `Wk ${h.week}`, count: h.count }));
  const msgWeeks = Array.from({ length: CURRENT_WEEK - 1 }, (_, i) => i + 2).map((w) => ({
    name: `Wk ${w}`,
    Alerts: notes.filter((x) => x.channel === 'alert' && weekOf(x.createdAt) === w).length,
    Emails: notes.filter((x) => x.channel === 'email' && weekOf(x.createdAt) === w).length,
  })).map((d) => ({ ...d, total: d.Alerts + d.Emails }));
  const pagedNotes = usePaged(notes, 6, courseId);

  if (view === 'email') {
    return (
      <div className="stack">
      <StatRow bp={['Card visuals · subscription status', 'AC-28 · AC-29']}>
        <StatTile icon={MailCheck} label="Daily email" value={sub?.active ? 'On' : 'Off'} note={sub?.active ? 'Sent after each day’s first update' : 'Turn on below'} />
        <StatTile icon={Send} label="Emails received" value={emailN} unit="so far" note="For this course" />
        <StatTile icon={Users} label="Students in the email" value={k.atRisk} unit={`of ${k.students}`} ring={k.atRisk / k.students} ringColor={c.concern} ringCaption="of class" spark={history.map((h) => h.count)} sparkColor={c.concern} />
        <StatTile icon={Mail} label="Sent to" value={user.email.split('@')[0]} note={`@${user.email.split('@')[1]}`} />
      </StatRow>
      <ChartCard title="Students in the daily email, week by week" sub="How long the list was after each weekly update" bp={['Column chart · DAX [At-risk count] by week', 'AC-28']}>
        <SimpleBars c={c} data={histData} bars={[{ key: 'count', label: 'Students', color: c.concern }]} height={200} />
      </ChartCard>
      <div className="grid g-2" style={{ alignItems: 'start' }}>
        <Bp layer="presentation" tech="Power BI email subscription (after data refresh)" trace="AC-28 · AC-29 · FR-28 · FR-29 · TC-07-03" className="card">
          <div className="row" style={{ flexWrap: 'nowrap', gap: 14 }}>
            <Mail size={20} aria-hidden className="muted" style={{ flex: 'none' }} />
            <div style={{ flex: 1 }}>
              <h2 className="card-title">Daily email</h2>
              <p className="card-sub">The list of students who may need support, sent to {user.email} after each day’s first update.</p>
            </div>
            <Switch checked={!!sub?.active} onChange={toggleSub} label={<span className="sr-only">Daily email for {courseId}</span>} />
          </div>
        </Bp>
        <div className="card">
          <div className="card-head"><div><h2 className="card-title">What the email looks like</h2><p className="card-sub">{latestEmail ? `Last sent ${fmtAgo(latestEmail.createdAt)}` : 'Example'}</p></div></div>
          <EmailPreview courseId={courseId} note={latestEmail || { channel: 'email', createdAt: Date.now(), payload: null }} user={user} />
        </div>
      </div>
      </div>
    );
  }

  if (view === 'inbox') {
    return (
      <div className="stack">
      <StatRow bp={['Card visuals · Notification centre counts', 'AC-27 · AC-28']}>
        <StatTile icon={Inbox} label="Messages" value={notes.length} unit="in total" />
        <StatTile icon={BellRing} label="Alerts" value={alertN} unit="received" ring={notes.length ? alertN / notes.length : 0} ringColor={c.concern} ringCaption="of messages" />
        <StatTile icon={Mail} label="Daily emails" value={emailN} unit="received" ring={notes.length ? emailN / notes.length : 0} ringColor={c.ok} ringCaption="of messages" />
        <StatTile icon={MailOpen} label="Unread" value={unreadN} unit="messages" note={unreadN ? 'Open one to mark it read' : 'All caught up'} />
      </StatRow>
      <ChartCard title="Messages by week" sub="Alerts and daily emails SAGE sent you for this course" bp={['Stacked column chart by [Channel]', 'AC-27 · AC-28']}>
        <SimpleBars c={c} data={msgWeeks} bars={[{ key: 'Emails', label: 'Daily emails', color: c.ok }, { key: 'Alerts', label: 'Alerts', color: c.concern }]} stacked total="total" height={200} />
      </ChartCard>
      <Bp layer="presentation" tech="Power BI Notification centre + email rendering" trace="AC-27 · AC-28 · AC-29" className="grid g-main" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-head"><Bell size={18} aria-hidden /><h2 className="card-title">Messages for {courseId}</h2></div>
          {notes.length === 0 ? (
            <Empty icon={Bell} title="Nothing yet">Alerts and emails appear here after the data is updated.</Empty>
          ) : pagedNotes.rows.map((x) => (
            <button key={x.id} className="list-row" onClick={() => navigate('alerts', { course: courseId, view: 'inbox', preview: x.id })} aria-pressed={preview?.id === x.id} style={preview?.id === x.id ? { background: 'var(--surface-2)' } : null}>
              {x.channel === 'alert' ? <BellRing size={16} aria-hidden style={{ color: 'var(--concern-text)', flex: 'none' }} /> : <Mail size={16} aria-hidden className="muted" style={{ flex: 'none' }} />}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{x.channel === 'alert' ? `Alert: number rose to ${x.payload?.count}` : 'Daily email'}</div>
                <div className="small muted">{fmtDateTime(x.createdAt)}</div>
              </div>
            </button>
          ))}
          {notes.length > 6 && <Pager paged={pagedNotes} label="messages" />}
        </div>
        {preview && (
          <div className="card" style={{ position: 'sticky', top: 90 }}>
            <div className="card-head"><h2 className="card-title">Preview</h2></div>
            <EmailPreview courseId={courseId} note={preview} user={user} />
          </div>
        )}
      </Bp>
      </div>
    );
  }

  return (
    <div className="stack">
      <StatRow bp={['Card visuals · DAX [At-risk count], data alert', 'AC-26 · AC-27']}>
        <StatTile icon={Users} label="May need support now" value={k.atRisk} unit={`of ${k.students}`} ring={k.atRisk / k.students} ringColor={c.concern} ringCaption="of class" spark={history.map((h) => h.count)} sparkColor={c.concern} />
        <StatTile icon={BellDot} label="Your alert level" value={alert ? `> ${alert.threshold}` : 'Not set'} unit={alert ? 'students' : ''} note={alert ? (k.atRisk > alert.threshold ? 'Above your level now' : `${alert.threshold - k.atRisk + 1} more before an alert`) : 'Create one below'} />
        <StatTile icon={BellRing} label="Alerts received" value={alertN} unit="so far" note={alertN ? `Last one ${fmtAgo(notes.find((x) => x.channel === 'alert').createdAt)}` : 'None yet: the count stayed below your level'} />
        <StatTile icon={Send} label="How you’re told" value={alert ? (alert.email ? 'Bell + email' : 'Bell only') : '—'} note={alert ? (alert.frequency === 'hourly' ? 'At most once an hour' : 'At most once a day') : ''} />
      </StatRow>
      <div className="dash-row r-1-1">
        <ChartCard title="Students who may need support vs your alert level" sub="You get an alert when a bar goes above the dashed line" bp={['Column chart with constant line = alert threshold', 'AC-26 · AC-27']}>
          <SimpleBars c={c} data={histData} bars={[{ key: 'count', label: 'Students', color: c.concern }]} height={250} refY={err ? null : n} refLabel={`Your level: ${n}`} yMax={Math.max(n + 2, ...history.map((h) => h.count + 1))} />
        </ChartCard>

        <Bp layer="presentation" tech="Power BI data alert (Manage alerts pane)" trace="AC-26 · AC-27 · FR-26 · FR-27 · TC-07-01 · TC-07-02 · C-07" note="The personal threshold never changes the agreed risk criteria, which only administrators control." className="card">
          <div className="card-head">
            <div style={{ flex: 1 }}>
              <h2 className="card-title">My alert</h2>
              <p className="card-sub">Only affects you. The agreed review threshold stays the same for everyone.</p>
            </div>
          </div>
          <div className="grid g-3" style={{ alignItems: 'start', gap: 16 }}>
            <label className="field">
              Alert me when more than
              <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <input className="input" style={{ width: 90 }} type="number" min="0" max={course.enrolled - 1} inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} aria-invalid={!!err} aria-describedby="thr-help" />
                <span style={{ fontWeight: 400 }}>students</span>
              </div>
              <span id="thr-help" className="small" style={{ color: err ? 'var(--concern-text)' : 'var(--muted)', fontWeight: 400 }}>{err || (above ? `Right now ${k.atRisk}, so you would get an alert` : `Right now ${k.atRisk}, so no alert yet`)}</span>
            </label>
            <label className="field">
              How often, at most
              <select className="select" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                <option value="hourly">Once an hour</option>
                <option value="daily">Once a day</option>
              </select>
            </label>
            <div className="field">
              Where
              <span className="small" style={{ fontWeight: 400 }}>Bell in SAGE (always)</span>
              <Switch checked={email} onChange={setEmail} label={<span className="small" style={{ fontWeight: 400 }}>Also by email</span>} />
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
            {alert && <button className="btn ghost" onClick={removeAlert} style={{ color: 'var(--concern-text)' }}><Trash2 size={15} aria-hidden /> Delete</button>}
            <button className="btn primary" disabled={!!err || !dirty} onClick={saveAlert}><Save size={15} aria-hidden /> {alert ? 'Save' : 'Create alert'}</button>
          </div>
        </Bp>

      </div>
    </div>
  );
}

function EmailPreview({ courseId, note, user }) {
  const course = COURSES.find((c) => c.id === courseId);
  const isAlert = note.channel === 'alert';
  const list = note.payload?.students || atRiskStudents(courseId).map((s) => ({ id: s.id, name: s.name, score: s.score }));
  return (
    <div className="email">
      <div className="email-head">
        <div style={{ fontWeight: 650 }}>{isAlert ? `${course.id}: ${note.payload?.count} students may need support` : `${course.id}: daily student list`}</div>
        <div className="small muted">To {user.email} · {fmtDateTime(note.createdAt)}</div>
      </div>
      <div className="email-body">
        {isAlert ? (
          <p style={{ margin: 0 }}>The count went from <strong>{note.payload?.prev}</strong> to <strong style={{ color: 'var(--concern-text)' }}>{note.payload?.count}</strong>, above your alert level of {note.payload?.threshold}.</p>
        ) : (
          <>
            <p style={{ marginTop: 0 }}>{list.length} students may need support in {course.name}.</p>
            {list.slice(0, 4).map((r) => <div key={r.id} className="row small" style={{ justifyContent: 'space-between', padding: '4px 0' }}><span>{r.name}</span><strong>{fmtRisk(r.score)}</strong></div>)}
            {list.length > 4 && <div className="small muted">+ {list.length - 4} more</div>}
          </>
        )}
        <button className="btn primary sm" style={{ marginTop: 12 }} onClick={() => navigate('overview', { course: courseId, view: 'students', filter: 'atrisk' })}>Open in SAGE</button>
      </div>
    </div>
  );
}
