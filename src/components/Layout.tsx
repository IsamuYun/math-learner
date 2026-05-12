import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const navItem =
  'px-3 py-2 rounded-md text-sm font-medium text-ink-600 hover:bg-ink-100'
const navItemActive = 'bg-brand-50 text-brand-700 hover:bg-brand-50'

export default function Layout() {
  const { user, logout } = useAuth()
  return (
    <div className="h-full flex flex-col">
      <header className="border-b border-ink-100 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-500 text-white grid place-items-center font-bold">
              数
            </div>
            <span className="font-semibold text-ink-800">数学陪练</span>
            <span className="chip">上海高中</span>
          </div>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={({ isActive }) => `${navItem} ${isActive ? navItemActive : ''}`}>
              首页
            </NavLink>
            <NavLink to="/practice" className={({ isActive }) => `${navItem} ${isActive ? navItemActive : ''}`}>
              练习
            </NavLink>
            <NavLink to="/progress" className={({ isActive }) => `${navItem} ${isActive ? navItemActive : ''}`}>
              进度
            </NavLink>
            <NavLink to="/settings" className={({ isActive }) => `${navItem} ${isActive ? navItemActive : ''}`}>
              设置
            </NavLink>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-ink-500">
              {user?.displayName || user?.username}
            </span>
            <button onClick={logout} className="btn-ghost text-xs">
              退出
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
