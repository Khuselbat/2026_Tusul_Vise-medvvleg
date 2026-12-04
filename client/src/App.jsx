import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { RequireRole, useAuth } from './auth.jsx';
import { Page, Empty, LinkButton } from './components/ui.jsx';
import Home from './pages/public/Home.jsx';
import OnePage from './pages/public/OnePage.jsx';
import Login from './pages/public/Login.jsx';
import Register from './pages/public/Register.jsx';
import Visas from './pages/public/Visas.jsx';
import VisaDetail from './pages/public/VisaDetail.jsx';
import Help from './pages/public/Help.jsx';
import Mfa from './pages/public/Mfa.jsx';
import ForgotPassword from './pages/public/ForgotPassword.jsx';
import ResetPassword from './pages/public/ResetPassword.jsx';
import VerifyEmail from './pages/public/VerifyEmail.jsx';
import AppDashboard from './pages/app/Dashboard.jsx';
import NewForm from './pages/app/NewForm.jsx';
import NewDocuments from './pages/app/NewDocuments.jsx';
import NewConfirm from './pages/app/NewConfirm.jsx';
import Submitted from './pages/app/Submitted.jsx';
import Archive from './pages/app/Archive.jsx';
import ApplicationDetail from './pages/app/ApplicationDetail.jsx';
import Profile from './pages/app/Profile.jsx';
import OfficialResult from './pages/app/OfficialResult.jsx';
import Imports from './pages/app/Imports.jsx';
import Documents from './pages/app/Documents.jsx';
import ImportNew from './pages/app/ImportNew.jsx';
import ImportDetail from './pages/app/ImportDetail.jsx';
import Worklist from './pages/operator/Worklist.jsx';
import Review from './pages/operator/Review.jsx';
import ReviewHistory from './pages/operator/ReviewHistory.jsx';
import MyReviews from './pages/operator/MyReviews.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import Countries from './pages/admin/Countries.jsx';
import VisaTypes from './pages/admin/VisaTypes.jsx';
import Users from './pages/admin/Users.jsx';
import DeletionRequests from './pages/admin/DeletionRequests.jsx';
import ManagerDashboard from './pages/manager/Dashboard.jsx';
import VisaInfo from './pages/manager/VisaInfo.jsx';
import Versions from './pages/manager/Versions.jsx';
import VersionEdit from './pages/manager/VersionEdit.jsx';
import Requirements from './pages/manager/Requirements.jsx';
import Assignments from './pages/manager/Assignments.jsx';
import Audit from './pages/manager/Audit.jsx';
import Stats from './pages/manager/Stats.jsx';
import { t } from './i18n.js';
import VideoIntro from './components/VideoIntro.jsx';
const guard = (role, el) => <RequireRole role={role}>{el}</RequireRole>;
// Зочны нүүр — нэг урт хуудас; нэвтэрсэн хэрэглэгчид өмнөх нүүр хэвээр
function HomeRoute() {
  const { user } = useAuth();
  return user ? <Home /> : <OnePage />;
}
// Хуучин зочны статик хуудсууд → нэг хуудасны хэсэг (query-г хадгална: /visas?country=KR → /?country=KR#visas).
// Нэвтэрсэн хэрэглэгчид тухайн хуудас хэвээр (мэдүүлэгчийн цэс, sidebar-ын "Мэдээллийн заавар").
function GuestToSection({ section, children }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (user) return children;
  return <Navigate replace to={{ pathname: '/', search: loc.search, hash: `#${section}` }} />;
}
function NotFound() {
  return (
    <Page title={t('Хуудас олдсонгүй')}>
      <Empty title={t('Энэ хаягаар хуудас алга')} action={<LinkButton to="/">{t('Нүүр рүү')}</LinkButton>}>
        {t('Холбоос буруу эсвэл хуудас шилжсэн байж болно.')}
      </Empty>
    </Page>
  );
}
export default function App() {
  return (
    <>
      <VideoIntro />
      <Routes>
        <Route element={<Layout />}>
          {/* Зочин — Зураг 37–41 */}
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/visas"
            element={
              <GuestToSection section="visas">
                <Visas />
              </GuestToSection>
            }
          />
          <Route path="/visas/:versionId" element={<VisaDetail />} />
          <Route
            path="/help"
            element={
              <GuestToSection section="contact">
                <Help />
              </GuestToSection>
            }
          />
          {/* Үе 2 — 2FA, нууц үг сэргээх, имэйл баталгаажуулалт */}
          <Route path="/login/mfa" element={<Mfa />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />

          {/* Мэдүүлэгч — Зураг 42–50 */}
          <Route path="/app" element={guard('APPLICANT', <AppDashboard />)} />
          <Route path="/app/new" element={guard('APPLICANT', <NewForm />)} />
          <Route path="/app/new/documents" element={guard('APPLICANT', <NewDocuments />)} />
          <Route path="/app/new/confirm" element={guard('APPLICANT', <NewConfirm />)} />
          <Route path="/app/submitted/:id" element={guard('APPLICANT', <Submitted />)} />
          <Route path="/app/applications" element={guard('APPLICANT', <Archive />)} />
          <Route path="/app/applications/:id" element={guard('APPLICANT', <ApplicationDetail />)} />
          <Route path="/app/profile" element={guard('APPLICANT', <Profile />)} />
          <Route path="/app/official-result" element={guard('APPLICANT', <OfficialResult />)} />
          <Route path="/app/imports" element={guard('APPLICANT', <Imports />)} />
          <Route path="/app/documents" element={guard('APPLICANT', <Documents />)} />
          <Route path="/app/imports/new" element={guard('APPLICANT', <ImportNew />)} />
          <Route path="/app/imports/:id" element={guard('APPLICANT', <ImportDetail />)} />

          {/* Оператор — Зураг 51–53 */}
          <Route path="/operator" element={guard('OPERATOR', <Worklist />)} />
          <Route path="/operator/applications/:id" element={guard('OPERATOR', <Review />)} />
          <Route path="/operator/applications/:id/history" element={guard('OPERATOR', <ReviewHistory />)} />
          <Route path="/operator/history" element={guard('OPERATOR', <MyReviews />)} />
          <Route path="/operator/profile" element={guard('OPERATOR', <Profile />)} />

          {/* Админ — Зураг 54–61 */}
          <Route path="/admin" element={guard('ADMIN', <AdminDashboard />)} />
          <Route path="/admin/countries" element={guard('ADMIN', <Countries />)} />
          <Route path="/admin/visa-types" element={guard('ADMIN', <VisaTypes />)} />
          <Route path="/admin/users" element={guard('ADMIN', <Users />)} />
          <Route path="/admin/deletion-requests" element={guard('ADMIN', <DeletionRequests />)} />
          <Route path="/admin/profile" element={guard('ADMIN', <Profile />)} />

          {/* Менежер — Зураг 64, 65, 67–69 (UC-07, UC-08) */}
          <Route path="/manager" element={guard('MANAGER', <ManagerDashboard />)} />
          <Route path="/manager/visa-types" element={guard('MANAGER', <VisaInfo />)} />
          <Route path="/manager/visa-types/:id/versions" element={guard('MANAGER', <Versions />)} />
          <Route path="/manager/visa-types/:id/versions/new" element={guard('MANAGER', <VersionEdit />)} />
          <Route path="/manager/versions/:versionId" element={guard('MANAGER', <VersionEdit />)} />
          <Route path="/manager/versions/:id/requirements" element={guard('MANAGER', <Requirements />)} />
          <Route path="/manager/assignments" element={guard('MANAGER', <Assignments />)} />
          <Route path="/manager/audit" element={guard('MANAGER', <Audit />)} />
          <Route path="/manager/stats" element={guard('MANAGER', <Stats />)} />
          <Route path="/manager/profile" element={guard('MANAGER', <Profile />)} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
