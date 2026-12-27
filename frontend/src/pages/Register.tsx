import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Auth.css';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { user, loading, register } = useAuth();

  if (loading) return <main className="auth-page"><div className="auth-card">Memeriksa sesi...</div></main>;
  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register(name, email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registrasi gagal.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <Link className="auth-brand" to="/">EVENTRA</Link>
        <p className="auth-eyebrow">CREATE ACCOUNT</p>
        <h1>Buat akun baru</h1>
        <p className="auth-muted">Daftar untuk memesan dan menyimpan tiket event.</p>
        {error && <div className="auth-error">{error}</div>}
        <label>Nama lengkap<input value={name} onChange={e => setName(e.target.value)} required minLength={2} autoComplete="name" /></label>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" /></label>
        <button disabled={busy}>{busy ? 'Memproses...' : 'Daftar'}</button>
        <p className="auth-foot">Sudah punya akun? <Link to="/login">Masuk</Link></p>
      </form>
    </main>
  );
}
