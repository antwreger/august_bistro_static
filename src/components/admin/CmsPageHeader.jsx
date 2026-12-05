export default function CmsPageHeader({ title, titleRef, actions, context, children }) {
  return <>
    <div className={`cms-page-header${context ? ' cms-section-header' : ''}${actions ? ' cms-page-header--with-actions' : ''}`}>
      <div>
        {children}
        <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h1>
      </div>
      {actions && <div className="cms-page-actions">{actions}</div>}
      {context}
    </div>
  </>
}
