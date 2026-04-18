import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import { BarChart2, Link2, Activity, AlertTriangle, TrendingUp } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import Links from './pages/Links'
import QueuePage from './pages/QueuePage'
import ErrorLogs from './pages/ErrorLogs'
import Analytics from './pages/Analytics'
import { useWebSocket } from './hooks/useWebSocket'
import { LoginGate } from './components/LoginGate'

function Layout({ children, wsConnected }: { children: React.ReactNode; wsConnected: boolean }) {
  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside data-testid="sidebar" className="w-56 bg-zinc-900 border-r border-zinc-800 flex flex-col py-6 px-3 gap-1 fixed h-full">
        <div className="px-3 mb-6">
          <span className="text-lg font-bold text-emerald-400 tracking-tight">LinkTracker</span>
        </div>
        <NavItem to="/" icon={<BarChart2 size={16} />} label="Dashboard" />
        <NavItem to="/links" icon={<Link2 size={16} />} label="Links" />
        <NavItem to="/analytics" icon={<TrendingUp size={16} />} label="Analytics" />
        <NavItem to="/queue" icon={<Activity size={16} />} label="Queue" />
        <NavItem to="/error-logs" icon={<AlertTriangle size={16} />} label="Error Logs" />
        <div className="mt-auto px-3 flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-red-500 animate-pulse'}`} />
          <span className="text-xs text-zinc-500">{wsConnected ? 'Live' : 'Disconnected'}</span>
        </div>
      </aside>

      {/* Main content */}
      <main className="ml-56 flex-1 p-6 min-h-screen">{children}</main>
    </div>
  )
}

function NavItem({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
          isActive
            ? 'bg-emerald-500/10 text-emerald-400'
            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
        }`
      }
    >
      {icon}
      {label}
    </NavLink>
  )
}

export default function App() {
  const { connected } = useWebSocket()

  return (
    <LoginGate>
      <BrowserRouter>
        <Layout wsConnected={connected}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/links" element={<Links />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/queue" element={<QueuePage />} />
            <Route path="/error-logs" element={<ErrorLogs />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </LoginGate>
  )
}
