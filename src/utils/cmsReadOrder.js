export function createCmsReadOrder() {
  let generation = 0
  return {
    invalidate() { generation++ },
    async read(request, onValue, onError) {
      const current = ++generation
      try {
        const value = await request()
        if (current === generation) onValue(value)
      } catch (error) {
        if (current === generation) onError?.(error)
      }
    },
  }
}
