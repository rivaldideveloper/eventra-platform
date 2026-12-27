import { Link, useNavigate } from 'react-router-dom';
import { getStoredUser, logoutLocal } from '../services/auth';
import './Auth.css';

export default function AdminDashboard() {
  const user = getStoredUser();
  const navigate = useNavigate();
  if (!user?.roles.includes('admin')) {
    return <main className="auth-page"><section className="auth-card"><h1>Akses ditolak</h1><Link to="/login">Masuk sebagai admin</Link></section></main>;
  }
  return <main className="auth-page"><section className="auth-card">
    <Link className="auth-brand" to="/">EVENTRA</Link>
    <p className="auth-eyebrow">ADMIN PANEL</p><h1>Dashboard</h1>
    <p className="auth-muted">Halo, {user.name}. Autentikasi admin berhasil.</p>
    <button onClick={() => { logoutLocal(); navigate('/login'); }}>Keluar</button>
  </section></main>;
}
