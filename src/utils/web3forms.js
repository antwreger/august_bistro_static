export async function submitToWeb3Forms(formInput) {
  // Accept either an HTMLFormElement, FormData or a plain object
  let fd
  if (typeof window !== 'undefined' && formInput instanceof HTMLFormElement) {
    fd = new FormData(formInput)
  } else if (formInput instanceof FormData) {
    fd = formInput
  } else if (formInput && typeof formInput === 'object') {
    fd = new FormData()
    Object.keys(formInput).forEach((k) => fd.append(k, formInput[k]))
  } else {
    throw new Error('Unsupported form input')
  }

  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      body: fd,
    })
    const json = await res.json().catch(() => null)
    if (!res.ok) {
      return { success: false, status: res.status, data: json }
    }
    return { success: true, status: res.status, data: json }
  } catch (err) {
    return { success: false, error: err.message }
  }
}

export default submitToWeb3Forms
