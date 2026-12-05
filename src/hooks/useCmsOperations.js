import { useSyncExternalStore } from 'react'
import { subscribeCmsOperations, getCmsOperations, getServerCmsOperations } from '../utils/cmsOperations'

export default function useCmsOperations() {
  return useSyncExternalStore(subscribeCmsOperations, getCmsOperations, getServerCmsOperations)
}
