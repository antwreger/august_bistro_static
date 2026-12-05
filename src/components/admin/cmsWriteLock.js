import { createContext, useContext } from 'react'

export const CmsWriteLock = createContext('')
export const useCmsWriteLock = () => useContext(CmsWriteLock)
