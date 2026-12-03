import { createContext, useContext, useId } from 'react'

const CmsTestMode = createContext(false)

export function CmsPageHeaderEnvironment({ testMode, children }) {
  return <CmsTestMode.Provider value={testMode}>{children}</CmsTestMode.Provider>
}

export default function CmsPageHeader({ title, titleRef, actions, context, children }) {
  const testMode = useContext(CmsTestMode)
  const badgeId = useId()
  return <>
    <div className={`cms-page-header${context ? ' cms-section-header' : ''}`}>
      <div>
        {children}
        <div className="cms-page-title">
          <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} aria-describedby={testMode ? badgeId : undefined}>{title}</h1>
          {testMode && <span id={badgeId} className="cms-test-badge">Testläge</span>}
        </div>
      </div>
      {context}
    </div>
    {actions && <div className="cms-page-actions">{actions}</div>}
  </>
}
