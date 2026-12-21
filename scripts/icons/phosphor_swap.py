#!/usr/bin/env python3
"""Replace the licensed Central icons in assets/icons/ui with Phosphor icons (MIT).

Needs: pnpm add -D @phosphor-icons/core
Run:   python3 scripts/icons/phosphor_swap.py [--weight regular|bold|light] [--check]
Then:  pnpm icons:generate
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UI = os.path.join(ROOT, 'assets/icons/ui')
PH = os.path.join(ROOT, 'node_modules/@phosphor-icons/core/assets')

MAP = {
 'Accessibility':'person-arms-spread','Alien':'alien','Apple':'apple-logo','ArrowBottom':'arrow-down',
 'ArrowBoxLeft':'sign-out','ArrowBoxRight':'sign-in','ArrowCornerDownRight':'arrow-elbow-down-right',
 'ArrowLeft':'arrow-left','ArrowOutOfBox':'export','ArrowOutOfBoxModified':'export','ArrowPathUp':'arrow-fat-up',
 'ArrowRight':'arrow-right','ArrowRotateClockwise':'arrow-clockwise','ArrowRotateCounterClockwise':'arrow-counter-clockwise',
 'ArrowShareRight':'share-fat','ArrowTop':'arrow-up','ArrowTopCircle':'arrow-circle-up','ArrowTopRight':'arrow-up-right',
 'ArrowTriangleBottom':'caret-down','ArrowsDiagonalIn':'arrows-in','ArrowsDiagonalOut':'arrows-out',
 'AspectRatio11':'square','AspectRatio34':'frame-corners','AspectRatio43':'rectangle','At':'at','Atom':'atom',
 'Bars3':'list','Beaker':'flask','Bell':'bell','Bell2':'bell-simple','Bell2Off':'bell-simple-slash',
 'BellPlus':'bell-simple-ringing','BellRinging':'bell-ringing','BirthdayCake':'cake','Bookmark':'bookmark-simple',
 'BookmarkDelete':'bookmark-simple','Bot':'robot','BroomSparkle':'broom','Bubble':'chat-circle',
 'BubbleInfo':'chat-circle-text','BubbleQuestion':'question','BubbleSmile':'smiley','Bubbles':'chats-circle',
 'BulletList':'list-bullets','CC':'closed-captioning','Calendar':'calendar-blank','CalendarClock':'calendar-dots',
 'CalendarDays':'calendar','Camera':'camera','Car':'car','Celebrate':'confetti','ChainLink':'link',
 'ChainLinkBroken':'link-break','Check':'check','CheckThick':'check-fat','ChevronBottom':'caret-down',
 'ChevronLeft':'caret-left','ChevronRight':'caret-right','ChevronTop':'caret-up','ChevronTopBottom':'caret-up-down',
 'Circle':'circle','CircleAndSquare':'shapes','CircleBanSign':'prohibit','CircleCheck':'check-circle',
 'CircleInfo':'info','CirclePlus':'plus-circle','CircleQuestion':'question','CircleX':'x-circle',
 'Clipboard':'clipboard-text','Clock':'clock','CloseQuote':'quotes','CodeBrackets':'code','CodeLines':'code-block',
 'ColorPalette':'palette','Contacts':'address-book','Crop':'crop','DotGrid2x3':'dots-six-vertical',
 'DotGrid3x1':'dots-three','Download':'download-simple','Earth':'globe-hemisphere-west','EditBig':'note-pencil',
 'EmojiArc':'smiley','EmojiHeartEyes':'smiley-wink','EmojiSad':'smiley-sad','EmojiSmile':'smiley',
 'Envelope':'envelope-simple','EnvelopeOpen':'envelope-simple-open','ExclamationCircle':'warning-circle',
 'Explosion':'star-four','Eye':'eye','EyeSlash':'eye-slash','Filter':'funnel','FilterTimeline':'funnel-simple',
 'Flag':'flag','Flame':'fire','FlipHorizontal':'flip-horizontal','FlipVertical':'flip-vertical',
 'FloppyDisk':'floppy-disk','Freeze':'snowflake','GameController':'game-controller','Gif':'gif','GifSquare':'gif',
 'Gift1':'gift','Globe':'globe','Group3':'users-three','Growth':'plant','Haptic':'vibrate','Hashtag':'hash',
 'HashtagWide':'hash-straight','Heart2':'heart','Home':'house','HomeOpen':'house-simple','Image':'image',
 'Inbox':'tray','Key':'key','Lab':'flask','Language':'translate','Leaf':'leaf','LikeRepost':'heart',
 'ListMagnifyingGlass':'list-magnifying-glass','ListPlus':'list-plus','ListSparkle':'sparkle','Live':'broadcast',
 'Loader':'spinner','Lock':'lock','Macintosh':'desktop','MagnifyingGlass':'magnifying-glass',
 'MagnifyingGlassX':'magnifying-glass-minus','Megaphone':'megaphone','Menu':'list','Message':'chat-teardrop',
 'MessagePlus':'chat-teardrop-dots','Moon':'moon','MusicNote':'music-note','Mute':'speaker-slash',
 'News2':'newspaper','Newspaper':'newspaper-clipping','NotificationActivitySmall':'bell-simple',
 'NotificationFollowSmall':'user-plus','NotificationLikeSmall':'heart','NotificationMentionSmall':'at',
 'NotificationQuoteSmall':'quotes','NotificationReplySmall':'arrow-bend-up-left','NotificationRepostSmall':'repeat',
 'NotificationStarterPackSmall':'package','NotificationVerifiedSmall':'seal-check','OpenQuote':'quotes',
 'PageText':'file-text','PageX':'file-x','PaintRoller':'paint-roller','PaperPlane':'paper-plane-tilt',
 'PaperPlaneVertical':'paper-plane-right','Pause':'pause','Pencil':'pencil-simple','PencilLine':'pencil-line',
 'PeopleRemove2':'user-minus','Person':'user','PersonCheck':'user-check','PersonGroup':'users',
 'PersonPlus':'user-plus','PersonX':'user-minus','Phone':'phone','PhoneHaptic':'vibrate','Pin':'push-pin',
 'PinLocation':'map-pin','PinLocationFilled':'map-pin','Pizza':'pizza','Play':'play','PlusLarge':'plus',
 'PlusSmall':'plus','QrCode':'qr-code','RaisingHand4Finger':'hand-palm','Reply':'arrow-bend-up-left',
 'Repost':'repeat','RepostRepost':'repeat-once','RepostStrike':'repeat','Rose':'flower-tulip',
 'SettingsGear2':'gear-six','SettingsSliderVertical':'sliders','Shaka':'hand-waving','Shapes':'shapes',
 'Shield':'shield','ShieldCheck':'shield-check','Sparkle':'sparkle','SpeakerVolumeFull':'speaker-high',
 'SquareArrowTopRight':'arrow-square-out','SquareBehindSquare':'copy','SquareBehindSquare4':'copy-simple',
 'Star':'star','StreamingLive':'broadcast','TextSize':'text-aa','Ticket':'ticket','TimesLarge':'x',
 'TinyChevronBottom':'caret-down','TitleCase':'text-t','Trash':'trash','Tree':'tree','Trending2':'trend-up',
 'Trending3':'chart-line-up','TriangleExclamation':'warning','UFO':'flying-saucer','Unlock':'lock-open',
 'UserCircle':'user-circle','Verified':'seal-check','VideoClip':'film-strip','Warning':'warning',
 'Window':'browser','Wrench':'wrench','Zap':'lightning',
}

def main():
    weight = 'regular'
    if '--weight' in sys.argv: weight = sys.argv[sys.argv.index('--weight') + 1]
    check = '--check' in sys.argv
    if not os.path.isdir(PH):
        sys.exit('Phosphor not installed. Run: pnpm add -D @phosphor-icons/core')
    missing, done = [], 0
    for f in sorted(os.listdir(UI)):
        if not f.endswith('.svg'): continue
        base = re.sub(r'_(Stroke|Filled).*', '', f[:-4])
        filled = '_Filled' in f
        large = f.endswith('_Large.svg')
        name = MAP.get(base)
        w = 'fill' if filled else weight
        src = os.path.join(PH, w, f"{name}{'' if w == 'regular' else '-' + w}.svg") if name else None
        if not src or not os.path.exists(src):
            missing.append(f'{f} -> {name} ({w})'); continue
        if check: continue
        d = ' '.join(re.findall(r'<path[^>]*\sd="([^"]+)"', open(src).read()))
        size = 64 if large else 24
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 {size} {size}">'
               f'<path fill="#000" transform="scale({size/256})" d="{d}"/></svg>')
        open(os.path.join(UI, f), 'w').write(svg)
        done += 1
    print(f'replaced {done} icons ({weight}); missing {len(missing)}')
    for m in missing: print('  missing:', m)
    sys.exit(1 if missing else 0)

main()
