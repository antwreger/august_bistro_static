import PropTypes from 'prop-types'
import './BackgroundImage.css'

/**
 * BackgroundImage component
 * Props:
 * - src: image URL (required)
 * - alt: alt text for accessibility (optional)
 * - dim: 0 (no dim) to 1 (fully black), default 0.5
 * - className: extra classes for wrapper (optional)
 * - style: extra styles for wrapper (optional)
 * - children: content to render on top
 */
const BackgroundImage = ({
  src,
  alt = '',
  dim = 0.5,
  className = '',
  style = {},
  children,
  image,
}) => {
  const bgSrc = image || src
  return (
    <div
      className={`background-image-wrapper ${className}`}
      style={{ position: 'relative', overflow: 'hidden', ...style }}
    >
      <img
        src={bgSrc}
        alt={alt}
        className="background-image-img"
        aria-hidden={alt ? 'false' : 'true'}
        draggable="false"
      />
      <div
        className="background-image-dim"
        style={{ background: `rgba(0,0,0,${dim})` }}
      />
      <div className="background-image-content">{children}</div>
    </div>
  )
}

BackgroundImage.propTypes = {
  src: PropTypes.string,
  image: PropTypes.string,
  alt: PropTypes.string,
  dim: PropTypes.number,
  className: PropTypes.string,
  style: PropTypes.object,
  children: PropTypes.node,
}

export default BackgroundImage
