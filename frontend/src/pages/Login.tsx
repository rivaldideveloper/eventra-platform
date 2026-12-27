import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Auth.css';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { user, loading, login } = useAuth();

  if (loading) return <main className="auth-page"><div className="auth-card">Memeriksa sesi...</div></main>;
  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const loggedInUser = await login(email, password);
      navigate(loggedInUser.roles.includes('admin') ? '/admin' : '/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <Link className="auth-brand" to="/">EVENTRA</Link>
        <p className="auth-eyebrow">WELCOME BACK</p>
        <h1>Masuk ke akunmu</h1>
        <p className="auth-muted">Kelola akun dan tiket event kamu.</p>
        {error && <div className="auth-error">{error}</div>}
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        <button disabled={busy}>{busy ? 'Memproses...' : 'Masuk'}</button>
        <p className="auth-foot">Belum punya akun? <Link to="/register">Daftar</Link></p>
      </form>
    </main>
  );
}
