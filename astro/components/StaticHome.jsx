import Header from '../../src/components/Header'
import Hero from '../../src/components/Hero'
import OmAugustBistro from '../../src/components/OmAugustBistro'

// Astro owns routing. Preserve the existing hrefs and normal browser navigation.
function StaticLink({ to, children, ...props }) {
  const href = typeof to === 'string' ? to : `${to.pathname || ''}${to.search || ''}${to.hash || ''}`
  return <a href={href} {...props}>{children}</a>
}

export function StaticHeader({ currentPath }) {
  return <Header LinkComponent={StaticLink} currentPath={currentPath} />
}

export function StaticHero({ children }) {
  return <Hero LinkComponent={StaticLink}>{children}</Hero>
}

export function StaticAbout({ children }) {
  return <OmAugustBistro LinkComponent={StaticLink}>{children}</OmAugustBistro>
}
