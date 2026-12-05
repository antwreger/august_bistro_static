import { useEffect, useLayoutEffect, useRef } from 'react'
import ReactQuill from 'react-quill-new'

const toolbarLabels = {
  bold: 'Fetstil',
  italic: 'Kursiv',
  underline: 'Understrykning',
  strike: 'Genomstrykning',
  blockquote: 'Citat',
  'list:ordered': 'Numrerad lista',
  'list:bullet': 'Punktlista',
  'indent:-1': 'Minska indrag',
  'indent:+1': 'Öka indrag',
  link: 'Infoga länk',
  image: 'Infoga bild',
  clean: 'Rensa formatering',
}
const textStyles = { 1: 'Rubrik 1', 2: 'Rubrik 2' }

export default function CmsRichText({ label, labelId, editorRef, onEditorReady, invalid, errorId, ...props }) {
  const wrapper = useRef(null)
  useEffect(() => {
    const editor = editorRef?.current?.getEditor()
    if (editor) return onEditorReady?.(editor)
  }, [editorRef, onEditorReady])
  useLayoutEffect(() => {
    const root = wrapper.current?.querySelector('.ql-editor')
    if (!root) return
    root.setAttribute('role', 'textbox')
    root.setAttribute('aria-multiline', 'true')
    root.setAttribute('aria-labelledby', labelId)
    if (invalid) {
      root.setAttribute('aria-invalid', 'true')
      root.setAttribute('aria-describedby', errorId)
    } else {
      root.removeAttribute('aria-invalid')
      root.removeAttribute('aria-describedby')
    }

    const toolbar = wrapper.current.querySelector('.ql-toolbar')
    if (!toolbar) return
    toolbar.setAttribute('aria-label', 'Textformatering')
    for (const button of toolbar.querySelectorAll('button')) {
      const format = [...button.classList].find(name => name.startsWith('ql-') && name !== 'ql-active')?.slice(3)
      const key = button.value ? `${format}:${button.value}` : format
      if (toolbarLabels[key]) {
        button.setAttribute('aria-label', toolbarLabels[key])
        button.title = toolbarLabels[key]
      }
    }
    const options = toolbar.querySelector('.ql-header.ql-picker')
    options?.querySelector('.ql-picker-label')?.setAttribute('aria-label', 'Textformat')
    for (const option of options?.querySelectorAll('.ql-picker-item') || []) {
      option.setAttribute('aria-label', textStyles[option.dataset.value] || 'Brödtext')
    }
  }, [labelId, props.modules, invalid, errorId])

  return <div ref={wrapper} className="quill-wrapper">
    <span className="form-label" id={labelId}>{label}</span>
    <ReactQuill {...props} ref={editorRef} theme="snow" className="quill-editor-custom" />
  </div>
}
