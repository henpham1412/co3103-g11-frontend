import brand from '@/assets/brand/g11-mark.svg'
import { Link } from 'react-router-dom'

export function AuthHeader() {
  return (
    <header className="auth-header">
      <div className="auth-brand">
        <Link className="auth-brand-link" to="/" aria-label="G11 LMS home">
          <img className="auth-brand-mark" src={brand} width={36} height={36} alt="" />
          <span>G11 LMS</span>
        </Link>
        <span className="auth-brand-divider" aria-hidden="true">|</span>
        <span className="auth-brand-description">Learning Management System</span>
      </div>
      <span className="auth-instance">Instance: Private Tutoring Workspace</span>
    </header>
  )
}
