import { Link as RouterLink } from 'react-router-dom'

export function Logo({ LinkComponent: Link = RouterLink, current = false }) {
  const handleClick = () => {
    window.scrollTo(0, 0)
  }

  return (
    <div className="header-logo">
      <Link to="/" className="header-left" onClick={handleClick} aria-current={current ? 'page' : undefined}>
        <p className="logo-p">August</p>
        <p className="logo-p-small">Bistro & Co. 2022</p>
      </Link>
    </div>
  )
}

export default Logo
