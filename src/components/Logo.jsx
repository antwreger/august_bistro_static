import { Link } from 'react-router-dom'

export function Logo() {
  const handleClick = () => {
    window.scrollTo(0, 0)
  }

  return (
    <h1 className="header-logo">
      <Link to="/" className="header-left" onClick={handleClick}>
        <p className="logo-p">August</p>
        <p className="logo-p-small">Bistro & Co. 2022</p>
      </Link>
    </h1>
  )
}

export default Logo
