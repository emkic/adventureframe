import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Megaphone, EyeOff } from 'lucide-preact'
import { Button, Field, Modal, Picker, Slider } from './bits'
import { fonts, positions, type Announcement } from './almanac'
import { sceneCover } from './model'
import { back, change, game, imageSrc, scene, ui } from './state'

// Size is a percentage of a 16:9 reference width. Fit to the actual line
// breaks and aspect ratio of each client, including a portrait player phone.
export function AnnouncementBanner({ message }: { message: Announcement }) {
  const box = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const { text, size, font, position } = message
  useLayoutEffect(() => {
    const area = box.current!
    const letters = label.current!
    const fit = () => {
      if (!area.clientWidth || !area.clientHeight) return
      const width = area.clientWidth
      const height = area.clientHeight
      let lo = 0.5,
        hi = (Math.min(width, height * 1.78) * size) / 100
      const fits = (px: number) => {
        letters.style.fontSize = px + 'px'
        return (
          letters.offsetHeight < height &&
          letters.scrollWidth <= width &&
          letters.scrollWidth <= letters.clientWidth
        )
      }
      if (fits(hi)) return
      for (let i = 0; i < 10; i++) {
        const test = (lo + hi) / 2
        if (fits(test)) lo = test
        else hi = test
      }
      letters.style.fontSize = lo + 'px'
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(area)
    let live = true
    void document.fonts.ready.then(() => {
      if (live) fit()
    })
    return () => {
      live = false
      observer.disconnect()
    }
  }, [text, size, font, position])
  return (
    <div class={'announcement at-' + position} ref={box} role="status">
      <div ref={label} style={{ fontFamily: font }}>
        {text}
      </div>
    </div>
  )
}
export function endAnnouncement() {
  ui.announcing = false
  change()
}
export function AnnouncementEditor() {
  const d = game.display
  const [draft, set] = useState<Announcement>(
    () => d.announcement ?? { text: '', font: 'Cinzel', size: 8, position: 'Center' },
  )
  const patch = (partial: Partial<Announcement>) => set(old => ({ ...old, ...partial }))
  const live = ui.announcing
  const text = draft.text.trim()
  function show() {
    if (!text) return
    d.announcement = { ...draft, text }
    ui.announcing = true
    change()
    back()
  }
  return (
    <Modal
      title="Announcement"
      icon={Megaphone}
      cls="announcement-editor"
      footer={
        <>
          {live && (
            <Button
              label="End announcement"
              icon={EyeOff}
              click={() => {
                endAnnouncement()
                back()
              }}
            />
          )}
          <div class="fill" />
          <Button label="Cancel" click={back} />
          <Button
            label={live ? 'Update announcement' : 'Show announcement'}
            primary
            disabled={!text}
            click={show}
          />
        </>
      }
    >
      <div class="announcement-sample">
        <img alt="" src={imageSrc(sceneCover(scene().art))} />
        <AnnouncementBanner message={{ ...draft, text: text || 'Your message' }} />
      </div>
      <Field
        label="Announcement text"
        value={draft.text}
        set={text => patch({ text })}
        focus
        large
        rows={3}
        max={320}
        placeholder="The gates close at midnight."
      />
      <div class="line">
        <Picker
          label="Font"
          value={draft.font}
          items={fonts.map(f => [f, f === 'Crimson' ? 'Crimson Pro' : f])}
          set={font => patch({ font: font as Announcement['font'] })}
        />
        <Picker
          label="Position"
          value={draft.position}
          items={[...positions]}
          set={position => patch({ position: position as Announcement['position'] })}
        />
      </div>
      <label class="field">
        <span>Text size · {draft.size}%</span>
        <Slider
          label="Text size"
          value={draft.size}
          min={2}
          max={14}
          step={1}
          set={size => patch({ size })}
        />
      </label>
      <small>
        {d.blank
          ? 'Blackout is on. Players will see the message when you reveal the screen.'
          : 'The preview is private. Share over the current TV and online view, including handouts.'}{' '}
        Long text shrinks to fit each screen.
      </small>
    </Modal>
  )
}
