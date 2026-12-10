// Composition root of the Presentation layer: picks the report page for the signed-in role.
import { useEffect } from 'react';
import { useStore } from './presentation/components/ui.jsx';
import { useRoute, navigate } from './presentation/router.js';
import { SignIn } from './presentation/pages/shared/SignIn.jsx';
import { Architecture } from './presentation/pages/shared/Architecture.jsx';
import { Library } from './presentation/pages/admin/Library.jsx';
import { Validation } from './presentation/pages/admin/Validation.jsx';
import { Pipeline } from './presentation/pages/admin/Pipeline.jsx';
import { Governance } from './presentation/pages/admin/Governance.jsx';
import { Overview } from './presentation/pages/lecturer/Overview.jsx';
import { StudentDetail } from './presentation/pages/lecturer/StudentDetail.jsx';
import { RiskReview } from './presentation/pages/lecturer/RiskReview.jsx';
import { Alerts } from './presentation/pages/lecturer/Alerts.jsx';

const PAGES = {
  admin: { pipeline: Pipeline, library: Library, validation: Validation, governance: Governance, architecture: Architecture },
  lecturer: { overview: Overview, student: StudentDetail, risk: RiskReview, alerts: Alerts, architecture: Architecture },
};
const HOME = { admin: 'pipeline', lecturer: 'overview' };

export function App() {
  const s = useStore();
  const { page } = useRoute();
  const role = s.session?.user.role;
  const Page = role ? PAGES[role][page] : null;

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
  }, [s.theme]);

  useEffect(() => {
    // Unknown page, or a page the role is not allowed to open: fall back to the role's home page.
    if (role && !Page) navigate(HOME[role]);
  }, [role, Page]);

  if (!s.session) return <SignIn />;
  if (!Page) return null;
  return <Page />;
}
