import { useState } from 'react';
import { ShieldCheck, Database, LineChart, Smartphone, ArrowRight, ArrowLeft, Lock, HeartHandshake } from 'lucide-react';
import { authService } from '../../../iam/accessControl.js';
import { navigate } from '../../router.js';
import { BrandMark } from '../../shell/BrandMark.jsx';
import { USERS } from '../../../data/seed.js';
import { Bp } from '../../components/ui.jsx';

function SignalArt() {
  // Decorative: calm "signal lines" that converge, echoing the idea of many data sources becoming one view.
  const lines = Array.from({ length: 9 }, (_, i) => i);
  return (
    <svg viewBox="0 0 600 260" width="100%" height="260" aria-hidden style={{ opacity: 0.9 }}>
      {lines.map((i) => {
        const y0 = 20 + i * 26;
        return <path key={i} d={`M0 ${y0} C 200 ${y0}, 260 130, 420 130 S 560 ${130 + (i - 4) * 4}, 600 ${130 + (i - 4) * 4}`} stroke={i === 6 ? '#F2C46D' : 'rgba(232,239,238,0.22)'} strokeWidth={i === 6 ? 2.5 : 1.5} fill="none" />;
      })}
      <circle cx="420" cy="130" r="7" fill="#F2C46D" />
      <circle cx="420" cy="130" r="18" fill="none" stroke="rgba(242,196,109,0.4)" />
    </svg>
  );
}

export function SignIn() {
  const [step, setStep] = useState('choose');
  const [persona, setPersona] = useState(null);
  const number = 42;

  const accounts = [
    { key: 'admin', user: USERS.admin, icon: Database, desc: 'Uploads, validates and consolidates datasets; manages risk criteria.' },
    { key: 'lecturer', user: USERS.lecturer, icon: LineChart, desc: 'Reviews dashboards, predictive results and alerts for assigned courses.' },
  ];

  return (
    <div className="signin">
      <section className="signin-art">
        <div className="row" style={{ gap: 12 }}>
          <BrandMark size={44} />
          <div>
            <div className="brand-name" style={{ fontSize: 26 }}>SAGE</div>
            <div className="brand-sub">Student Analytics &amp; Guidance Environment</div>
          </div>
        </div>
        <div>
          <h1>Calm signals. Human decisions.</h1>
          <p>
            One consolidated view of academic performance and LMS engagement, with predictive results that help you notice students
            earlier — while every academic decision stays with you.
          </p>
          <SignalArt />
        </div>
        <div className="grid g-3" style={{ gap: 12 }}>
          {[
            [ShieldCheck, 'Validated data only', 'Files must pass quality checks before they reach a dashboard.'],
            [HeartHandshake, 'Support, not labels', '“Review suggested” — never “failing”. Indicators explain why.'],
            [Lock, 'Private by design', 'SSO + MFA, row-level security, no public links.'],
          ].map(([I, t, d]) => (
            <div key={t} style={{ background: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 12 }}>
              <I size={18} color="#F2C46D" aria-hidden />
              <div style={{ fontWeight: 600, marginTop: 6, fontSize: 13 }}>{t}</div>
              <div style={{ color: 'var(--rail-muted)', fontSize: 12 }}>{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="signin-panel">
        <Bp layer="iam" tech="Microsoft Entra ID SSO + MFA" trace="NFR-05 · C-04" note="Prototype mock: no password is ever entered. Number matching mirrors the authenticator approval step." className="signin-card card" style={{ padding: 26 }}>
          {step === 'choose' && (
            <>
              <div className="eyebrow">Step 1 of 2 · University single sign-on</div>
              <h2 className="page-title" style={{ fontSize: 24, margin: '6px 0 4px' }}>Sign in to SAGE</h2>
              <p className="muted small" style={{ marginTop: 0 }}>Prototype: choose which demo account to continue with. In production your role comes from your university account.</p>
              <div className="stack" style={{ gap: 10, marginTop: 14 }}>
                {accounts.map((a) => (
                  <button key={a.key} className="persona-card" onClick={() => { setPersona(a.key); setStep('mfa'); }}>
                    <div className="empty-ico" style={{ width: 44, height: 44, borderRadius: 12 }}><a.icon size={20} aria-hidden /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{a.user.name}</div>
                      <div className="small" style={{ color: 'var(--primary-strong)', fontWeight: 600 }}>{a.user.title}</div>
                      <div className="tiny muted">{a.desc}</div>
                    </div>
                    <ArrowRight size={18} aria-hidden />
                  </button>
                ))}
              </div>
              <p className="tiny muted" style={{ marginTop: 16 }}>Anonymous access, public links and “Publish to web” are disabled for SAGE (NFR-05).</p>
            </>
          )}
          {step === 'mfa' && (
            <>
              <button className="btn ghost sm" onClick={() => setStep('choose')} style={{ marginLeft: -8 }}><ArrowLeft size={15} aria-hidden /> Back</button>
              <div className="eyebrow" style={{ marginTop: 8 }}>Step 2 of 2 · Multi-factor authentication</div>
              <h2 className="page-title" style={{ fontSize: 24, margin: '6px 0 4px' }}>Approve the sign-in</h2>
              <p className="muted small" style={{ marginTop: 0 }}>Open your authenticator app on your phone and select this number:</p>
              <div className="card" style={{ background: 'var(--surface-2)', margin: '14px 0', display: 'grid', gap: 8, justifyItems: 'center' }}>
                <Smartphone size={22} aria-hidden className="muted" />
                <div className="mfa-number" aria-live="polite">{number}</div>
                <div className="tiny muted">Signing in as {persona === 'admin' ? USERS.admin.email : USERS.lecturer.email}</div>
              </div>
              <button className="btn primary" style={{ width: '100%' }} onClick={() => { authService.signIn(persona); navigate(persona === 'admin' ? 'pipeline' : 'overview'); }}>
                I approved it on my phone <ArrowRight size={16} aria-hidden />
              </button>
            </>
          )}
        </Bp>
      </section>
    </div>
  );
}
