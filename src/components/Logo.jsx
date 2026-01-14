import { Link } from "react-router-dom";

export function Logo() {
  return (
    <h1 className="header-logo">
      <Link to="/" className="header-left">
        <p className="logo-p">August</p>
        <p className="logo-p-small">Bistro & Co. 2022</p>
      </Link>
    </h1>
  )
}

export default Logo;