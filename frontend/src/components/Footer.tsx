import { Link } from 'react-router-dom'

function Footer() {
  return (
    <footer>
      <Link to="/" className="logo">eventra<span>.</span></Link>
      <p>Temukan event. Ciptakan pengalaman.</p>
      <small>© 2026 Eventra. All rights reserved.</small>
    </footer>
  )
}

export default Footer
