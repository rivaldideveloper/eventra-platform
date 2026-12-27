import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function Navbar() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <nav className="navbar">
      <Link to="/" className="logo">eventra<span>.</span></Link>
      <div className="nav-links">
        <NavLink to="/events">Jelajahi Event</NavLink>
        <a href="/#categories">Kategori</a>
        <a href="/#organizer">Untuk Organizer</a>
      </div>
      <div className="nav-actions">
        {loading ? null : user ? (
          <>
            <Link className="login-btn" to="/my-tickets">Tiket Saya</Link>
            <span className="nav-user">Halo, {user.name}</span>
            <button type="button" className="login-btn" onClick={handleLogout}>Keluar</button>
          </>
        ) : (
          <>
            <Link className="login-btn" to="/login">Masuk</Link>
            <Link className="register-btn" to="/register">Daftar</Link>
          </>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
