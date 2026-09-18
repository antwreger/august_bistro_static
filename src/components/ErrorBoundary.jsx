import { Component } from 'react'
export default class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.error('Page rendering failed', error) }
  render() {
    if (this.state.failed) return <main className="load-error"><h1>Sidan kunde inte visas</h1><p>Försök ladda sidan igen.</p><button className="btn" onClick={() => window.location.reload()}>Ladda om</button><a href={import.meta.env.BASE_URL}>Till startsidan</a></main>
    return this.props.children
  }
}
