import { lazy, Suspense, useState } from "react";
import { Routes, Route } from "react-router-dom";
import Sidebar, { BottomNav } from "./components/Sidebar.jsx";
import Navbar from "./components/Navbar.jsx";
import ChatWidget from "./components/ChatWidget.jsx";
import EmergencyFab from "./components/EmergencyFab.jsx";

const Landing = lazy(() => import("./pages/Landing.jsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const CampusMapPage = lazy(() => import("./pages/CampusMap.jsx"));
const Faculty = lazy(() => import("./pages/Faculty.jsx"));
const Departments = lazy(() => import("./pages/Departments.jsx"));
const Projects = lazy(() => import("./pages/Projects.jsx"));
const Canteen = lazy(() => import("./pages/Canteen.jsx"));
const Hostels = lazy(() => import("./pages/Hostels.jsx"));
const Buses = lazy(() => import("./pages/Buses.jsx"));
const DriverTracking = lazy(() => import("./pages/DriverTracking.jsx"));
const Events = lazy(() => import("./pages/Events.jsx"));
const NotificationCenter = lazy(() => import("./components/NotificationCenter.jsx"));
const Admin = lazy(() => import("./pages/Admin.jsx"));

function AppLoading() {
  return (
    <div className="app-loading" role="status" aria-label="Loading campus page">
      <div className="brand-mark">✦</div>
      <div className="app-loading-dots"><span /><span /><span /></div>
    </div>
  );
}

function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(
    () => window.innerWidth > 1280 ? false : window.innerWidth > 1024
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className="app-main">
        <Navbar onMenuClick={() => setMobileOpen(true)} />
        <main id="main-content" tabIndex={-1} className="app-content">{children}</main>
      </div>
      <BottomNav />
      <ChatWidget />
      <EmergencyFab />
    </div>
  );
}

function MapPage() {
  return (
    <AppShell>
      <CampusMapPage />
    </AppShell>
  );
}

export default function App() {
  return (
    <Suspense fallback={<AppLoading />}>
      <Routes>
        <Route path="/home" element={<Landing />} />
        <Route path="/" element={<AppShell><Dashboard /></AppShell>} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/faculty" element={<AppShell><Faculty /></AppShell>} />
        <Route path="/departments" element={<AppShell><Departments /></AppShell>} />
        <Route path="/projects" element={<AppShell><Projects /></AppShell>} />
        <Route path="/canteen" element={<AppShell><Canteen /></AppShell>} />
        <Route path="/hostels" element={<AppShell><Hostels /></AppShell>} />
        <Route path="/buses" element={<AppShell><Buses /></AppShell>} />
        <Route path="/driver" element={<AppShell><DriverTracking /></AppShell>} />
        <Route path="/events" element={<AppShell><Events /></AppShell>} />
        <Route path="/notifications" element={<AppShell><NotificationCenter /></AppShell>} />
        <Route path="/admin" element={<AppShell><Admin /></AppShell>} />
      </Routes>
    </Suspense>
  );
}
