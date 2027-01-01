import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  BookOpenText,
  BrickWall,
  CalendarDays,
  CircleHelp,
  CloudFog,
  Compass,
  FileText,
  FolderOpen,
  Eraser,
  Eye,
  Footprints,
  Globe,
  Grid3X3,
  Hand,
  Hexagon,
  Images,
  Library,
  Lightbulb,
  Map,
  MapPin,
  Megaphone,
  MessageCircle,
  Monitor,
  MonitorUp,
  NotebookPen,
  Package,
  Pencil,
  Ruler,
  Search,
  Settings,
  Sun,
  Swords,
  Tent,
  Tv,
  UsersRound,
  type LucideIcon,
} from 'lucide-preact'
import { D20, Modal } from './bits'
import {
  board as currentBoard,
  close,
  game,
  go,
  net,
  selectMapTool,
  showPanel,
  type Menu,
  type PanelName,
} from './state'
import { enterHexes } from './hex-travel'
import { recording } from './journey'
import { preview } from './lights'
import type { Tool } from './map-tools'
import { matches, type Destination } from './find'

type Result = Destination & { icon: LucideIcon | typeof D20; run: () => void; key?: string }
function destinations() {
  const results: Result[] = []
  const menu =
    (name: Menu, id = '') =>
    () =>
      go(name, id)
  const tab =
    (name: PanelName, sub = '') =>
    () =>
      showPanel(name, sub)
  const map = (tool: Tool) => () => selectMapTool(tool)
  const b = currentBoard()
  function add(
    icon: LucideIcon | typeof D20,
    label: string,
    path: string,
    terms: string,
    run: () => void,
    key?: string,
  ) {
    results.push({ icon, label, path, terms, run, key })
  }
  const table = 'Table menu',
    tv = 'Player display',
    board = 'Battle map',
    openMap = game.view === 'board' ? board : 'Open battle map',
    travel = 'Travel'
  add(
    Images,
    'Scenes & maps',
    'Scenes',
    'change switch gallery library backgrounds thumbnails scene strip',
    tab('Scenes'),
  )
  add(
    Monitor,
    tv,
    'Top bar',
    'open screen window show share second monitor tv blackout hide reveal preview live view as what players see',
    menu('display'),
  )
  add(
    Swords,
    'Initiative',
    'Turns',
    'edit change sort score combat end next round turn order tracker',
    tab('Turns'),
  )
  add(
    UsersRound,
    'Party & creatures',
    'Party',
    'show players characters sheets heroes monsters enemies npc hp',
    tab('Party'),
  )
  add(
    BookOpenText,
    'Journal & notes',
    'Journal',
    'handouts campaign entries gm private',
    tab('Journal'),
    'J',
  )
  add(
    Compass,
    'Travel & time',
    travel,
    'set change danger level journey exploration scene shadowdark travel',
    tab('Travel'),
  )
  add(D20, 'Dice tray', 'Dice', 'd20 formula private rolls', tab('Dice', 'Roll'), 'D')
  add(D20, 'Roll history', 'Dice', 'repeat dice previous rolls clear', tab('Dice', 'History'))
  add(D20, 'Dice shortcuts', 'Dice', 'macro macros dice rolls quick actions', tab('Dice', 'Shortcuts'))
  add(AudioLines, 'Music', 'Audio', 'volume tracks score stop playlist sounds', tab('Audio', 'Music'))
  add(AudioLines, 'Ambience', 'Audio', 'ambient layers loops rain wind sounds', tab('Audio', 'Ambience'))
  add(
    FileText,
    'Handouts',
    tv,
    'images clues text show multiple layout arrange move position resize pin share',
    menu('handouts'),
  )
  add(
    Megaphone,
    'Announcement',
    tv,
    'send message public screen text banner font size share',
    menu('announcement'),
  )
  add(
    Tv,
    'TV setup',
    tv,
    'physical miniatures scale size align ruler fit position lock unlock table calibration screen television',
    menu('display', 'TV setup'),
  )
  add(
    UsersRound,
    'Seat cards',
    tv,
    'player character cards seating hp table sides',
    menu('display', 'Seat cards'),
  )
  add(
    Monitor,
    'Player visibility',
    tv,
    'public turns initiative private rolls display token health ribbon',
    menu('display', 'Visibility'),
  )
  add(
    Globe,
    'Online room',
    'Top bar',
    'add invite join host game network link share remote players qr' + (net.room ? '' : ' chat whisper'),
    menu('room'),
  )
  if (net.room) add(MessageCircle, 'Table chat', 'Chat', 'messages whisper private', tab('Chat'))
  add(
    Hexagon,
    'Hex travel',
    travel,
    'hexes cover opaque dim hidden dark revealed grid' +
      (b.hex?.active ? '' : ' route path record edit place position party pin location'),
    () => {
      close()
      enterHexes()
    },
  )
  if (b.hex?.active) {
    const pinPath = openMap + ' › Hex travel › Party pin'
    add(
      MapPin,
      'Place party pin',
      pinPath,
      'move position location marker route path stops edit record',
      () => selectMapTool('hex', true),
    )
    if (recording(b.hex) && b.hex.route.length)
      add(Footprints, 'Edit route', pinPath, 'party path stops insert move remove clear trail', () => {
        selectMapTool('hex', true)
        go('hexRoute')
      })
  }
  if (!b.hex?.active && b.image && b.image !== 'paper' && !game.display.tableLock)
    add(
      Grid3X3,
      'Align printed grid',
      board + ' › Map settings',
      'square alignment scale fit map calibrate',
      menu('boardSettings', 'align'),
    )
  add(
    Hexagon,
    'Align hex grid',
    travel + ' › Hex travel',
    'hexes fit printed map resize alignment grid spacing orientation offset rotation stretch match calibrate',
    menu('hexTravel', 'align'),
  )
  add(CalendarDays, 'Calendar', travel, 'set date custom month year day import export', menu('calendar'))
  add(
    Tent,
    'Camping',
    travel,
    'rest watches actions campsite campfire night tasks morning summary roleplaying prompts encounters events forest jungle dungeon road',
    menu('camp'),
  )
  add(
    Map,
    'Map settings',
    board + ' › Map',
    'upload change size grid square scale background snap walls distance columns rows alignment printed fit map offset calibrate',
    menu('boardSettings'),
  )
  add(
    BrickWall,
    'Walls & doors',
    openMap + ' › Walls',
    'draw build change type secret locked hidden door windows barriers edit mode',
    map('walls'),
  )
  add(
    Lightbulb,
    'Place lights',
    openMap + ' › Lights',
    'sources radial brightness color radius light lighting mode torch',
    map('lights'),
  )
  add(
    Sun,
    'Lighting & vision',
    board + ' › View',
    'darkness darkvision dark global illumination sight token light shadow',
    menu('lighting'),
  )
  add(
    Eye,
    'Preview player sight',
    openMap + ' › View',
    'vision view party preview visibility token check see players',
    () => preview(),
  )
  if (!game.display.tableLock || net.room)
    add(
      MonitorUp,
      'Pan player view',
      openMap + ' › View',
      'camera move center tv follow remote',
      map('camera'),
    )
  add(CloudFog, 'Fog of war', openMap + ' › View', 'cover hide reveal brush erase manual', map('hide'))
  add(
    UsersRound,
    'Manage tokens',
    board + ' › Tokens',
    'place add remove party heroes move characters markers pc',
    menu('tokens'),
  )
  add(Package, 'Map assets', board + ' › Map', 'props objects place stickers images art', menu('assets'))
  add(Footprints, 'Track miniatures', openMap + ' › Tokens', 'minis physical location seats', map('minis'))
  add(Hand, 'Move & pan', openMap + ' › Pan', 'tokens drag select hand', map('move'))
  add(Ruler, 'Measure distance', openMap + ' › Ruler', 'range line length', map('measure'))
  add(Pencil, 'Draw', openMap + ' › Draw', 'pencil brush ink sketch', map('draw'))
  add(
    Eraser,
    'Erase a drawing',
    openMap + ' › Draw',
    'remove drawing lines ink sketch eraser',
    map('erase'),
  )
  add(MapPin, 'Ping the map', openMap + ' › Draw', 'mark signal pointer', map('ping'))
  add(
    Images,
    'Scene settings',
    'Top bar',
    'art artwork title sky weather background blank dark black',
    menu('editScene', game.scene),
  )
  add(Images, 'Add scene', 'Scenes', 'new create blank art illustration dark black', menu('newScene'))
  add(Map, 'New map', 'Scenes', 'create dungeon board add grid empty', menu('newMap'))
  add(NotebookPen, 'Scene notes', 'Journal', 'current gm private', menu('note', 'scene'))
  add(NotebookPen, 'New note', 'Journal', 'write create add entry', menu('newNote'))
  add(UsersRound, 'New character', 'Party', 'create add hero creature monster npc', menu('newActor'))
  add(Swords, 'Initiative options', 'Turns', 'settings rounds order tracker', menu('initiative'))
  add(Swords, 'Encounters', 'Turns', 'combat groups save prepare load battle', menu('encounters'))
  add(Swords, 'Add combatant', 'Turns', 'add initiative order', menu('add'))
  if (game.system === 'shadow')
    add(Sun, 'Party torch timer', 'Scene', 'shadowdark light clock time', menu('timer'))
  add(AudioLines, 'Soundboard', 'Audio', 'sounds music effects pads', tab('Audio', 'Soundboard'), 'S')
  add(AudioLines, 'Mixer', 'Audio', 'music volume levels', tab('Audio', 'Mixer'))
  add(AudioLines, 'Scene sound cues', 'Audio', 'automatic soundtrack ambience', menu('cues'))
  add(FolderOpen, 'Files', table, 'library images artwork folders upload audio', menu('files'))
  add(
    BookOpen,
    'Campaigns',
    table,
    'new switch save game backup import upload adventure json export copy rename',
    menu('campaigns'),
  )
  add(Library, 'Systems', table, 'rules dnd shadowdark game', menu('systems'))
  add(UsersRound, 'GM profile', table, 'avatar portrait name', menu('profile'))
  add(
    Settings,
    'Settings',
    table,
    'theme panels appearance toolbar categories group map tools left sidebar storage',
    menu('settings'),
  )
  add(Settings, 'Performance', table + ' › Settings', 'motion detail battery speed', menu('performance'))
  add(CircleHelp, 'Help & shortcuts', table, 'guide keyboard commands tutorial', menu('help'), '?')
  return results
}

export function Finder() {
  const [query, filter] = useState(''),
    [index, focus] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const results = matches(destinations(), query)
  const active = Math.min(index, results.length - 1)
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active, query])
  return (
    <Modal title="Find a tool" icon={Search} cls="finder">
      <input
        type="text"
        role="combobox"
        aria-label="Search tools"
        data-focus
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded="true"
        aria-controls="tool-results"
        aria-activedescendant={active >= 0 ? 'result-' + active : undefined}
        placeholder="Try doors, fog, encounters or handouts…"
        value={query}
        onInput={e => {
          filter(e.currentTarget.value)
          focus(0)
          if (list.current) list.current.scrollTop = 0
        }}
        onKeyDown={e => {
          if (e.isComposing || active < 0) return
          if (e.key === 'Enter') {
            e.preventDefault()
            results[active].run()
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            focus((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
          }
        }}
      />
      <div class="tool-results" id="tool-results" role="listbox" aria-label="Tools" ref={list}>
        {results.map(({ icon: Icon, label, path, run, key }, i) => (
          <button
            key={label}
            id={'result-' + i}
            role="option"
            aria-selected={i === active}
            tabIndex={-1}
            onClick={run}
          >
            <Icon size={17} />
            <span>
              {label}
              <small>{path}</small>
            </span>
            {key && <kbd>{key}</kbd>}
            <ArrowRight size={15} />
          </button>
        ))}
      </div>
      {!results.length && <small role="status">No matching tool. Try a shorter name.</small>}
    </Modal>
  )
}
