import { useState } from 'preact/hooks'
import { ArrowRight, Upload } from 'lucide-preact'
import { Button, Field, FileBtn, Sigil } from './bits'
import { gallery, newCampaign, type Campaign } from './model'
import { builtIn, readBackup, writeGame } from './storage'
import { storeHandouts } from './handouts'

// No temporary campaign or GM session exists while the file picker is open.
export function FirstCampaign({ ready }: { ready: (campaign: Campaign) => void }) {
  const [name, rename] = useState('')
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [dragging, highlight] = useState(false)
  async function begin(file?: File) {
    if (busy || (!file && !name.trim())) return
    report('')
    wait(true)
    let campaign: Campaign
    try {
      campaign = file ? await readBackup(file) : newCampaign(name.trim())
    } catch (e) {
      report(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : 'Choose a valid Adventure Frame campaign file (.adventure.json).',
      )
      wait(false)
      return
    }
    // An imported backup may have been exported with a handout on screen.
    // Start private, just as when importing through the Campaigns menu.
    storeHandouts(campaign.display, [])
    try {
      await writeGame(campaign)
    } catch {
      report('Could not save this campaign. Check the available browser storage and try again.')
      wait(false)
      return
    }
    ready(campaign)
  }

  return (
    <main
      class={'first-campaign' + (dragging ? ' drop-ready' : '')}
      onDragOver={e => {
        e.preventDefault()
        if (e.dataTransfer?.types.includes('Files')) highlight(true)
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) highlight(false)
      }}
      onDrop={e => {
        e.preventDefault()
        highlight(false)
        const files = e.dataTransfer?.files
        if (files?.length === 1) void begin(files[0])
        else report('Drop one Adventure Frame campaign file at a time.')
      }}
    >
      <img class="first-landscape" src={builtIn(gallery[0][1])} alt="" draggable={false} />
      <div class="first-content">
        <div class="first-brand">
          <Sigil size={40} />
          Adventure Frame
        </div>
        <form
          onSubmit={e => {
            e.preventDefault()
            void begin()
          }}
        >
          <h1>Start a campaign</h1>
          <Field label="Campaign name" value={name} set={rename} placeholder="Enter a name" required />
          <Button
            label="Create campaign"
            type="submit"
            icon={ArrowRight}
            primary
            disabled={busy || !name.trim()}
          />
          <div class="first-divider">or</div>
          <FileBtn
            label="Import campaign"
            icon={Upload}
            accept=".json,application/json"
            disabled={busy}
            onFile={begin}
          />
          <p class="first-hint">Choose a local .adventure.json file or drop it here.</p>
          {error && <p role="alert">{error}</p>}
        </form>
        <small>Saved in this browser · Works offline</small>
      </div>
    </main>
  )
}
