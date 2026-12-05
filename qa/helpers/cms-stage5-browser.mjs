import assert from 'node:assert/strict'
import { claimRelease, releaseProtocol, requestPath } from '../../cloudflare/publication-release.mjs'

const cmsResponse = (page, path, method = 'GET') => page.waitForResponse(response =>
  new URL(response.url()).pathname === '/_cms' + path && response.request().method() === method)

export async function assertStage5Browser(page, f) {
  const update = () => page.evaluate(() => window.dispatchEvent(new Event('online')))
  const button = page.locator('.cms-publish-button')
  const launch = cmsResponse(page, '/publish', 'POST')
  const dispatchCount = f.calls.filter(call => call.path.endsWith('/dispatches')).length
  await page.waitForFunction(() => document.querySelector('.cms-publish-button:not(:disabled)'))
  await button.click()
  assert.equal((await launch).status(), 202)
  const request = f.value(requestPath)
  assert.equal(request.protocol, releaseProtocol)
  const pinnedFiles = f.entriesAt(request.contentCommit)
  const originalContact = f.value('content/contact.json')
  await page.getByText('Du kan fortsätta redigera och spara.', { exact: true }).waitFor()
  assert.equal(await button.isDisabled(), true)
  await page.getByRole('link', { name: 'Kontaktuppgifter' }).click()
  const city = page.getByLabel('Ort', { exact: true })
  await city.fill('Sparat under publicering')
  await page.getByRole('link', { name: 'Flaskor' }).click()
  await page.getByRole('link', { name: 'Kontaktuppgifter' }).click()
  assert.equal(await city.inputValue(), 'Sparat under publicering')
  const save = page.getByRole('button', { name: 'Spara', exact: true })
  assert.equal(await save.isEnabled(), true)
  const saving = cmsResponse(page, '/content/contact', 'PUT')
  await save.click()
  assert.equal((await saving).status(), 200)
  await page.getByText(/Senare sparade ändringar väntar på nästa publicering/).waitFor()
  assert.deepEqual(f.value('content/contact.json'), { ...originalContact, city: 'Sparat under publicering' })
  assert.deepEqual(f.entriesAt(request.contentCommit), pinnedFiles)
  assert.equal(f.calls.filter(call => call.path.endsWith('/dispatches')).length, dispatchCount + 1)

  const release = { id: '550-1', commit: request.contentCommit, fingerprint: request.fingerprint, requestId: request.id }
  await claimRelease(f.client, { ...release, live: { ...f.config }, codeOnly: false })
  Object.assign(f.config, {
    PUBLISHED_CONTENT_COMMIT: release.commit, PUBLISHED_CONTENT_FINGERPRINT: release.fingerprint,
    PUBLISHED_REQUEST_ID: release.requestId, PUBLISHED_RELEASE_ID: release.id,
  })
  await update()
  await page.getByText('1 opublicerad ändring', { exact: true }).waitFor()
  assert.equal(await page.getByText('Webbplatsen är uppdaterad.', { exact: true }).count(), 0)
  assert.equal(await button.isEnabled(), true)
  return ['stage5-draft-and-saved-edit-during-pinned-publication', 'stage5-post-publication-pending-count']
}
