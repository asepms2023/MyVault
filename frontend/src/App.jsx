// =========================
// ROUTING UTAMA
// =========================
import { Navigate, Route, Routes } from 'react-router-dom'
import ForgotPasswordPage from './features/auth/ForgotPasswordPage.jsx'
import RegisterPage from './features/auth/RegisterPage.jsx'
import NoticesPage from './features/notice/NoticesPage.jsx'
import GuestPage from './features/share/GuestPage.jsx'
import SharePage from './features/share/SharePage.jsx'
import SharesPage from './features/share/SharesPage.jsx'
import ActivityPage from './features/vault/ActivityPage.jsx'
import BrowsePage from './features/vault/BrowsePage.jsx'
import FilePage from './features/vault/FilePage.jsx'
import LinkPage from './features/vault/LinkPage.jsx'
import ViewerPage from './features/vault/ViewerPage.jsx'
import TrashPage from './features/vault/TrashPage.jsx'
import SettingsPage from './features/settings/SettingsPage.jsx'
import WarrantyDetail from './features/warranty/WarrantyDetail.jsx'
import WarrantyPage from './features/warranty/WarrantyPage.jsx'
import AppLayout from './shared/AppLayout.jsx'
import RequireAuth from './shared/RequireAuth.jsx'

export default function App() {
  return (
    <Routes>
      {/* Halaman publik */}
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* Penerima Bagikan: tanpa akun */}
      <Route path="/s/:sToken/:sCode?" element={<GuestPage />} />

      {/* Halaman yang wajib masuk (layar masuk & PIN ditangani RequireAuth) */}
      <Route element={<RequireAuth />}>
        <Route path="/view/:iFile" element={<ViewerPage />} />
        <Route element={<AppLayout />}>
          <Route path="/" element={<BrowsePage sSpace="mine" />} />
          <Route path="/shared" element={<BrowsePage sSpace="shared" />} />
          <Route path="/folder/:iFolder" element={<BrowsePage sSpace="mine" />} />
          <Route path="/file/:iFile" element={<FilePage />} />
          <Route path="/warranty" element={<WarrantyPage />} />
          <Route path="/warranty/:iId" element={<WarrantyDetail />} />
          <Route path="/shares" element={<SharesPage />} />
          <Route path="/shares/:iShare" element={<SharePage />} />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/notices" element={<NoticesPage />} />
          <Route path="/trash" element={<TrashPage />} />
          {/* Tujuan QR & link pribadi */}
          <Route path="/o/:sCode" element={<LinkPage />} />
          <Route path="/settings/:sTab?" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
