#!/usr/bin/env bash
# Walks Noodle through every state in a headless shell, checks the engine state at each step,
# and leaves a screenshot of each one in <state-dir>/shots (plus half-size copies in shots/small).
# Usage: tests/acceptance.sh <state-dir>
set -uo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
T="$1"
# The walk moves the clock about four hours on and then checks today's counts. Run it where it is
# ten in the morning, so it never crosses midnight. (POSIX zone: NOODLE5 is UTC-5, NOODLE-3 is UTC+3.)
export TZ="NOODLE$(( 10#$(date -u +%H) - 10 ))"
[ -f "$T/pid" ] && "$here/tests/ctl.sh" "$T" down >/dev/null 2>&1
sleep 1; rm -rf "$T"; mkdir -p "$T/data" "$T/shots/small"
node "$here/tests/seed-log.mjs" "$T/data" >/dev/null
"$here/tests/shell-up.sh" "$T" || exit 1

fails=0
c() { "$here/tests/ctl.sh" "$T" "$@" >/dev/null || { echo "  command failed: $*"; fails=$((fails+1)); }; }
shot() {
  sleep "${2:-1}"
  "$here/tests/ctl.sh" "$T" shot "$T/shots/$1.png" >/dev/null
  gjs -c "const G=imports.gi.GdkPixbuf; const p=G.Pixbuf.new_from_file('$T/shots/$1.png'); p.scale_simple(p.get_width()/2,p.get_height()/2,2).savev('$T/shots/small/$1.png','png',[],[]);"
  echo "  shot $1"
}
# expect "<what>" "<js expression over s, the status object>"
expect() {
  if "$here/tests/ctl.sh" "$T" status | node -e "let s=JSON.parse(require('fs').readFileSync(0,'utf8')); process.exit(($2)?0:1)"; then
    echo "  ok   $1"
  else
    echo "  FAIL $1    [$2]"; fails=$((fails+1))
    "$here/tests/ctl.sh" "$T" status | cut -c1-700
  fi
}

# drawn "<what>" "<js expression over d>": d is the picture (bar, menu, panel, hang, dim, take) and texts, every word on the screen
drawn() {
  "$here/tests/ctl.sh" "$T" drawn "$T/drawn.json" >/dev/null
  if node -e "$helpers; process.exit(($2)?0:1)"; then
    echo "  ok   $1"
  else
    echo "  FAIL $1    [$2]"; fails=$((fails+1))
    cut -c1-900 "$T/drawn.json"; echo
  fi
}
# said(x): every word of a panel or the menu is on the screen. flat: a title in two colours as one line.
helpers="const d=JSON.parse(require('fs').readFileSync('$T/drawn.json','utf8'));
  const flat=t=>(Array.isArray(t)?t.join(' '):t).replaceAll('\n',' ');
  const words=p=>[p.kicker,p.title,p.sub,p.big,p.line,p.link?.label,p.go?.label,...(p.notes??[]),...(p.tiles??[]).map(t=>t.label),
    ...(p.choices??[]).map(c=>c.label),...(p.times??[]).flatMap(t=>[t.label,t.value]),
    ...(p.buttons??[]).map(b=>b.label),...(p.quick??[]).map(b=>b.label),...(p.rows??[]).flatMap(r=>[r.title,r.value]),...(p.foot??[]).map(f=>f.label)].filter(Boolean).map(flat);
  const said=(p,t)=>words(p).every(w=>t.includes(w));
  const panel=k=>d.panel?.kind===k&&d.texts.panels.some(t=>said(d.panel,t));
  const everywhere=()=>d.texts.panels.filter(t=>said(d.panel,t)).length===2;
  const chip=t=>d.bar.text===t&&d.texts.bar===t"
# until "<js over d>" <seconds a step>: move the clock on until the picture has it
until_() {
  for _ in $(seq 300); do
    "$here/tests/ctl.sh" "$T" drawn "$T/drawn.json" >/dev/null
    node -e "$helpers; process.exit(($1)?0:1)" && return
    c warp "$2" "$2"
  done
  echo "  FAIL never came: $1"; fails=$((fails+1))
}
schemas="$T/data/gnome-shell/extensions/fasla@break-reminder/schemas"
# a setting inside the isolated session, never the real one
setting() {
  [ -s "$T/bus" ] || { echo "no isolated session"; exit 1; }
  DBUS_SESSION_BUS_ADDRESS="$(cat "$T/bus")" XDG_CONFIG_HOME="$T/config" XDG_DATA_HOME="$T/data" gsettings "$@"
}
fasla() { setting --schemadir "$schemas" set org.gnome.shell.extensions.fasla "$@"; }

# the computer is in Cairo, whatever TZ says, so the first run has cities to offer
c overview hide; c idle 4000; c zone Africa/Cairo

echo "0 first run: hello, then what to watch"
c intro; shot 00-hello 1.8
drawn "hello, word for word" "panel('hello') && flat(d.panel.title)==='Hi. I\\'m Noodle.'"
c act firstNext; shot 01-watch 1.4
drawn "four things to watch, water off" "panel('watch') && d.panel.tiles.map(t=>t.on).join()==='true,true,false,true'"
c act firstToggle water-enabled
drawn "a click on water turns it on" "d.panel.tiles[2].on===true"
c act firstToggle water-enabled; c act firstDone; shot 01-city 1.4
drawn "prayer times ask for a city, and guess none in silence" "panel('city') && d.panel.choices[0].label==='Cairo' && d.menu.rows.find(r=>r.id==='pray').value==='choose a city'"
# the rest of this walk is about the breaks; the prayers have their own, at the end
c act firstNoPrayer; sleep 1
drawn "Not for me is the end of it" "!d.panel && !d.menu.rows.some(r=>r.id==='pray')"

echo "1 minute 31: his face and a line, no number"
c warp 1860 60; c clear
expect "calm at minute 31" "s.mode==='work' && s.level===0 && s.minute===31 && Math.ceil(s.leftMs/60000)===19"
expect "seeded day is read" "s.day.taken===3 && s.day.skipped===1 && s.day.water===3 && s.day.waterGoal===8"
drawn "no number in the bar" "chip('') && d.bar.line>.6 && d.bar.line<.63 && !d.panel"
c menu open; shot 02-menu 1.2
drawn "the menu leads with what is next" "said(d.menu,d.texts.menu) && d.menu.big==='19 min' && d.menu.rows[0].first"
c act page today; shot 03-today 1.2
drawn "Today is a page of the menu" "d.menu.today && d.menu.today.week.length===7 && d.texts.menu.includes(flat(d.menu.today.big))"
c menu close

echo "2 eyes"
c eye; shot 04-eyes 1.5
drawn "a small panel, seconds in the bar" "panel('eye') && d.bar.tone==='eye' && /^\\d+\$/.test(d.bar.text)"
c clear; sleep 1

echo "3 the last ten minutes, then he looks out"
c warp 600 20
drawn "the number shows" "/^\\d+m\$/.test(d.bar.text) && d.texts.bar===d.bar.text"
c warp 450
expect "heads-up 2 minutes before" "s.level===1 && s.leftMs>0 && s.leftMs<=120000"
shot 05-looks-out .5
drawn "nothing on the screen but him" "!d.panel"

echo "4 a break is due"
until_ "d.panel" 5; shot 06-due 1.5
expect "due" "s.level===2 && s.canSnooze && s.snoozesLeft===2"
drawn "six words and a button" "panel('due') && chip('now') && d.panel.buttons.length===2 && d.panel.buttons[1].dots.left===2"

echo "5 left alone, it folds and he stays hanging"
until_ "!d.panel" 2; shot 07-hanging 3
drawn "he hangs from the bar" "d.hang?.stay && !d.dim && d.texts.panels.flat().length===0"

echo "6 ignored for 3 minutes: bigger, on both monitors"
until_ "d.panel" 5; shot 08-late 1.8
expect "late" "s.level===3"
drawn "the same words on both" "panel('late') && everywhere() && /late\$/.test(d.bar.text)"

echo "7 the last call: the room dims"
until_ "d.dim" 10; shot 09-last-call 2.2
expect "no snooze any more" "s.level===4 && !s.canSnooze && s.takeoverInMs>0"
drawn "in the middle of both" "panel('final') && everywhere() && d.panel.middle"
until_ "d.panel?.kind==='warning'" 5; shot 10-warning 1
drawn "ten seconds" "Number(d.panel.big)<=10 && d.texts.panels[0].includes(d.panel.big)"

echo "8 the break screen opens by itself"
until_ "d.take" 1; sleep 2.5
expect "forced after 15 minutes" "s.mode==='break' && s.forced===true && s.level===5"
c awake; shot 11-break .8
drawn "one line on each monitor, and the buttons" "d.texts.take.slice(0,2).every(t=>t.includes(flat(d.take.step.title))) && d.take.dock.every(b=>d.texts.take[2].includes(b.label))"
c act nextStretch; sleep .5
drawn "next stretch" "d.take.step.id==='reach' || d.take.step.id!=='stand'"
c keys 14; shot 12-tease .6
drawn "typing is teased" "d.take.tease && d.texts.take[3].includes(d.take.tease)"
c monitor 0; shot 13-other-monitor 1.2

echo "9 leaving early is a skip"
c leave; sleep 1.5
expect "back to work, skip counted" "s.mode==='work' && s.day.skipped===2"
drawn "it is all gone" "!d.take && !d.dim && !d.panel && d.texts.take===null"

echo "10 a call holds the break"
c reset; c quiet mic; c warp 3100 60
expect "held, no ladder" "s.mode==='work' && s.heldDue===true && s.level===0 && s.quietReasons[0]==='mic'"
drawn "only a dot in the bar" "chip('') && d.bar.tone==='held' && d.bar.dot==='pasta' && !d.panel"
c menu open; shot 14-held 1.2
drawn "the menu says why" "d.menu.big==='Shh.' && d.menu.rows[0].id==='up' && said(d.menu,d.texts.menu)"
c menu close

echo "11 call over, the break is owed"
c quiet none; c warp 100
expect "owed after the grace minute" "s.level===2 && s.debt===true"
c reset; c quiet mic; c warp 3100 60; c quiet none; until_ "d.panel" 5; shot 15-owed 1.5
drawn "he remembers" "panel('owed')"

echo "12 snooze"
c snooze; sleep 1
expect "snoozed, one left" "s.level===1 && s.snoozesLeft===1 && s.snoozedUntil>0"
drawn "it folds, the bar counts" "!d.panel && chip('5m')"
c menu open; shot 16-snoozed 1.2; c menu close

echo "13 a break you choose, to the end"
c reset; c warp 3010 60; c clear; c water; c break
expect "chosen break" "s.mode==='break' && s.forced===false && s.day.water===4"
shot 17-chosen-break 2.2
until_ "d.take?.step.clock" 5; shot 18-walk 1
drawn "the time is the big thing" "d.texts.take[0].includes(d.take.step.clock)"
until_ "d.take?.step.id==='end'" 1; shot 19-end .8
until_ "!d.take" 1; sleep 1.5
expect "break taken, new cycle" "s.mode==='work' && s.level===0 && s.day.taken===4 && s.leftMs>49*60000"

echo "14 an early break you change your mind about"
c reset; c warp 600 60; c clear; c break; c leave; sleep 1.5
expect "cancelled, nothing logged" "s.mode==='work' && s.day.taken===4 && s.day.skipped===2"

echo "15 in a call, then done for today"
c hold 30
expect "held by hand" "s.holdLeftMs>29*60000 && !s.canHold"
c menu open; shot 20-in-a-call 1.2
drawn "Call's over is one click" "d.menu.quick.some(b=>b.action==='releaseHold') && said(d.menu,d.texts.menu)"
c menu close; c pause
expect "paused" "s.paused===true && s.level===0 && !s.canPause"
c warp 3600 60
expect "a paused hour fires nothing" "s.paused===true && s.level===0 && s.day.skipped===2"
c menu open; shot 21-done-today 1.2
drawn "one button to come back" "d.menu.go.action==='resume' && said(d.menu,d.texts.menu)"
c menu close; c resume
expect "back on duty, fresh cycle" "s.paused===false && s.leftMs>49*60000"

echo "16 water, only in the bar"
drawn "off until switched on" "!d.menu.rows.some(r=>r.id==='water')"
fasla water-enabled true; c reset; until_ "d.bar.tone==='water'" 30; shot 22-water .8
drawn "he asks in the bar, nothing else" "d.bar.click==='water' && !d.panel"
c water; shot 23-drank .5
drawn "and counts it" "/^5 of 8\$/.test(d.bar.text)"
fasla water-enabled false

echo "17 a newer version"
c reset; c update 0.9.0 'He dresses up.|Shorter cards.'; until_ "d.panel?.kind==='update'" 20; shot 24-update 1.5
drawn "one calm panel, a dot, a row" "panel('update') && d.bar.dot==='mint' && d.menu.rows.some(r=>r.id==='update')"
c act updateLater; sleep 1

echo "18 Gentle never covers the screen"
fasla strictness gentle; c reset; c warp 5400 20
drawn "an hour and a half later" "!d.take && !d.dim"
fasla strictness balanced

echo "19 animations off"
setting set org.gnome.desktop.interface enable-animations false
c reset; until_ "d.panel?.kind==='due'" 20; shot 25-calm-due .6
drawn "the seconds are written" "panel('due') && d.texts.panels[0].some(t=>/^\\d+ s\$/.test(t))"
c break; sleep .6; shot 26-calm-break .4; c leave; sleep .6
drawn "and gone at once" "d.texts.take===null"
setting set org.gnome.desktop.interface enable-animations true

echo "20 the settings window"
( export DBUS_SESSION_BUS_ADDRESS="$(cat "$T/bus")" WAYLAND_DISPLAY="$(cat "$T/display")" XDG_CONFIG_HOME="$T/config" XDG_DATA_HOME="$T/data" XDG_CACHE_HOME="$T/cache"
  gsettings --schemadir "$schemas" set org.gnome.shell.extensions.fasla prefs-page settings
  # with no gnome-session (a container), the bus has to be told where the display is before it starts the prefs app
  dbus-update-activation-environment WAYLAND_DISPLAY >/dev/null 2>&1 || true
  gnome-extensions prefs fasla@break-reminder >/dev/null 2>&1 )
shot 27-settings 4
# the open window follows the page the menu asks for
c prefs look; shot 28-look 2
c prefs stats; shot 29-history 2

echo "21 off and on again in the middle of a break"
off_on() {
  setting set org.gnome.shell disable-user-extensions true; sleep 2
  setting set org.gnome.shell disable-user-extensions false; sleep 3
}
off_on # the clock was moved on by hours; starting again puts it right
c break; sleep 1; off_on
expect "the break is still there" "s.mode==='break'"
drawn "and its screen" "d.take && d.texts.take.length>2"
c leave; sleep 1

echo "22 the other one: Noona, everywhere"
c reset; c zone Africa/Cairo; c clear
c intro; shot 30-hello 1.8; c act firstWho; shot 31-hello-noona 1.8
drawn "she says hello instead, with her own words" "panel('hello') && flat(d.panel.title)==='Hi. I\\'m Noona.' && !/Noodle|\\b(he|him|his)\\b/i.test(JSON.stringify([d.menu.rows,d.menu.foot,d.menu.line,d.bar.tooltip,d.texts]))"

echo "23 a day of prayer times in Cairo: 16 December 2026, Asr at 14:39 there"
fasla prayer-enabled true; c at 2026-12-16T12:20:00Z; c act firstNext; c act firstDone; c act firstCity 0; shot 32-today-in-cairo 1.4
drawn "today in Cairo, by its own clock" "panel('times') && flat(d.panel.title)==='Today in Cairo' && d.panel.times.find(t=>t.key==='asr').value==='14:39'"
c act firstEnd; c at 2026-12-16T12:28:58Z; c at 2026-12-16T12:29:20Z; sleep .8
drawn "ten minutes before: a line, and a countdown in the bar" "panel('praysoon') && chip('Asr 10m')"
shot 33-heads-up .8
sleep 9; c at 2026-12-16T12:39:10Z; shot 34-card 1.8
drawn "at the time: the card, on one screen" "panel('pray') && !everywhere() && chip('Asr') && d.panel.buttons.length===2"
c warp 300 10
drawn "it stays" "panel('pray')"
c warp 320 10; shot 35-every-screen 1.8
drawn "after 10 minutes on both" "panel('praybig') && everywhere()"
c warp 600 10; shot 36-full-screen 2.4
drawn "after 20 the whole screen, with its buttons and no ring" "d.take?.prayer && d.take.step.ring===null && d.texts.take.slice(0,2).every(t=>t.includes(flat(d.take.step.title))) && d.take.dock.every(b=>d.texts.take[2].includes(b.label))"
c act prayGo; sleep 1.5
drawn "Going now takes it all away" "!d.take && !d.panel && d.texts.take===null"
c idle 200000; c warp 240 20; c idle 0; c warp 1 1; sleep .4
# the step of a second is what sees him back. It is up for five seconds: checked first, the picture after
drawn "a short welcome" "panel('prayback')"
shot 37-welcome-back .8
c idle 4000; c quiet share; c at 2026-12-16T14:58:00Z; shot 38-wave .9; shot 39-wave-name 1.6
drawn "a shared screen: a wave and the name, no card" "d.bar.wave>0 && !d.panel && chip('Maghrib 16:57')"
c quiet dnd; c warp 2 1; shot 40-card-after-sharing 1.8
drawn "the card once it is over, Do Not Disturb or not" "panel('pray')"
c act prayLater; sleep 1
drawn "later: it folds, the name stays in the bar" "!d.panel && chip('Maghrib 16:57')"
c quiet none; c at 2026-12-16T16:00:00Z; c warp 5 1
drawn "never answered: the last call" "panel('pray') && flat(d.panel.title)==='Maghrib ends at 18:20.' && d.panel.buttons.length===1"
shot 41-last-call 2
c act prayDismiss; c menu open; shot 42-menu 1.4
drawn "the menu has the next prayer" "d.menu.rows.some(r=>r.id==='pray'&&r.title==='Isha'&&r.value==='18:20') && said(d.menu,d.texts.menu)"
c act page prayer; shot 43-menu-prayer 1.4
drawn "and a page with today" "d.menu.prayer.rows.length===6 && d.menu.prayer.rows.every(r=>d.texts.menu.includes(r.clock)) && d.texts.menu.includes(d.menu.prayer.place.label)"
c act prayPause 3
drawn "a pause says until when" "d.menu.prayer.line==='until Saturday'"
c act prayResume; c menu close
c zone Asia/Dubai; shot 44-trip 1.6
drawn "a trip: whose times are these" "panel('prayzone') && d.panel.sub==='Prayer times are still for Cairo.'"
c act prayKeep; c prefs prayer; shot 45-prayer-settings 2.5
c prefs look; shot 46-look-noona 2
fasla prayer-place "''"; c prefs prayer; shot 47-city-search 2.5
drawn "without a city no time is shown" "d.menu.rows.find(r=>r.id==='pray').value==='choose a city' && !d.menu.prayer"

# Shut down first: some problems only show while the shell tears Noodle down.
"$here/tests/ctl.sh" "$T" down >/dev/null 2>&1
sleep 3
echo
# The visible-page warning comes from the shell's own prefs host (extensionPrefsDialog.js), not Noodle.
errs=$(grep "JS ERROR\|Gjs-CRITICAL\|St-CRITICAL\|Gjs-WARNING\|cogl_framebuffer_set_viewport\|Couldn't parse" "$T/shell.log" | grep -vc "PreferencesWindow::visible-page")
echo "shell log: $errs error lines"; [ "$errs" -gt 0 ] && { grep -E "JS ERROR|Gjs-CRITICAL|St-CRITICAL|Gjs-WARNING" -A6 "$T/shell.log" | grep -v "PreferencesWindow::visible-page" | head -60; fails=$((fails+1)); }
echo "$fails failed"; [ "$fails" -eq 0 ]
