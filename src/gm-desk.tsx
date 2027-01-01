import { AudioLines, BookOpenText, Compass, Images, MessageCircle, Swords, UsersRound } from 'lucide-preact'
import { D20 } from './bits'
import { Desk, type DeskTab } from './desk'
import { Initiative, Atmosphere } from './table'
import { AudioMenu, DiceMenu } from './tools'
import { Party } from './encounter'
import { ScenesMenu, Journal } from './library'
import { Chat } from './online'
import { TravelMenu } from './travel'
import { pinnedAudio } from './tool-preferences'
import { hidePanel, net, sheet, showPanel, ui, type PanelName } from './state'

const tools: DeskTab[] = [
  { name: 'Turns', icon: Swords, hint: 'Initiative & encounters · N for next turn' },
  { name: 'Scenes', icon: Images, hint: 'Scenes & maps' },
  { name: 'Party', icon: UsersRound, hint: 'Characters, creatures & tokens' },
  { name: 'Journal', icon: BookOpenText, hint: 'Notes, files & handouts (J)' },
  { name: 'Travel', icon: Compass, hint: 'Hex travel, danger, camping & calendar' },
  { name: 'Dice', icon: D20, hint: 'Dice tray & roll history (D)' },
  { name: 'Audio', icon: AudioLines, hint: 'Music, ambience & soundboard (S)' },
]

function Content({ panel }: { panel: PanelName }) {
  switch (panel) {
    case 'Turns':
      return (
        <div class="turns-pane">
          <Initiative />
          {pinnedAudio && <Atmosphere />}
        </div>
      )
    case 'Scenes':
      return <ScenesMenu />
    case 'Party':
      return <Party inline />
    case 'Journal':
      return <Journal />
    case 'Travel':
      return <TravelMenu />
    case 'Dice':
      return <DiceMenu />
    case 'Audio':
      return <AudioMenu />
    case 'Chat':
      return (
        <section class="panel-page" aria-label="Table chat">
          <header class="panel-title">
            <h2>Table chat</h2>
          </header>
          {!sheet() && <Chat />}
        </section>
      )
  }
}

export function GMDesk({ small }: { small: boolean }) {
  const expanded = small ? ui.mobile : !ui.sidebarHidden
  const panel = ui.panel === 'Chat' && !net.room ? 'Turns' : ui.panel
  const tabs = net.room
    ? [...tools, { name: 'Chat', icon: MessageCircle, hint: 'Table chat', unread: !!net.unread }]
    : tools
  return (
    <Desk
      tabs={tabs}
      active={expanded ? panel : ''}
      select={name => (name ? showPanel(name as PanelName) : hidePanel())}
      small={small}
    >
      <Content panel={panel} />
    </Desk>
  )
}
