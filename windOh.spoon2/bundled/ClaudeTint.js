// bundled/ClaudeTint.js: marks the windows of a second Claude, started with its own --user-data-dir, and of any
// others, with a border, a light tint and a label, so none can be mistaken for the main one. Nothing inside Claude is changed: it
// is a click-through canvas over the window. hs/extras.js sets the values below and calls start, stop and refresh.
'use strict';

const obj = {
    /** Text found only in the second Claude's --user-data-dir. Empty: nothing is marked. */
    match: "",
    bundleID: "com.anthropic.claudefordesktop",

    /** Name of the app that starts the second Claude, "" for none. */
    opener: "",

    /** Text of the label at the top of the window, "" for none. */
    label: "",
    /** {red, green, blue}, each from 0 to 1. */
    color: { red: 0, green: 0.62, blue: 0.58 },
    /** Border thickness in points, 0 for none. Drawn inside the window's edge. */
    width: 5,
    /** Corner radius of the window, in points. */
    radius: 16,
    /** Strength of the colour over the whole window, from 0 (none) to 1. */
    tint: 0.05,

    /** More copies, each { match, opener, label, color } as above. */
    others: [],

    start, stop, refresh, focusMain, focusSecond, focusOther,
}

const EVENTS = [
    "windowFocused", "windowUnfocused", "windowMoved",
    "windowMinimized", "windowHidden", "windowDestroyed", "windowRejected",
    "windowNotOnScreen", "windowOnScreen", "windowFullscreened", "windowUnfullscreened",
]

let filter = null
let pending = null
let scans = 0
let asks = 0               // only the last shortcut pressed counts
let reopening = null       // while a Claude is asked to show its window
let opened = {}            // kind -> when it was last opened from here
// A kind is "main", or a place in copies(): 0 is the second Claude, 1 the first of the others.
let kinds = new Map()      // Claude's process id -> its kind
const marks = new Map()    // window id -> { canvas, drawn }

const onWindow = () => schedule()
const onApp = app => {
    // At termination the bundle ID can already be gone, so look again then too
    if (!app || !app.bundleID || app.bundleID === obj.bundleID) scan()
}

const onQuit = app => {
    if (!app || !app.bundleID || app.bundleID === obj.bundleID) opened = {}
    onApp(app)
}

function claudes() {
    return hs.application.runningApplications().filter(a => a.bundleID === obj.bundleID)
}

function copies() { return [obj, ...obj.others] }

// All copies have the same name and bundle ID: only their arguments differ
async function kindOf(pid) {
    try {
        const r = await hs.task.runAsync("/bin/ps", ["-ww", "-p", String(pid), "-o", "command="])
        if (!r.stdout.includes("--user-data-dir")) return "main"
        const i = copies().findIndex(c => c.match && r.stdout.includes(c.match))
        return i < 0 ? "main" : i
    } catch (e) {
        return null    // it quit meanwhile
    }
}

async function scan() {
    const mine = ++scans
    const found = new Map()
    for (const pid of claudes().map(a => a.pid)) {
        const kind = await kindOf(pid)
        if (kind !== null) found.set(pid, kind)
    }
    if (mine !== scans) return    // a later look has begun, perhaps with other settings
    kinds = found
    schedule()
}

// Many events arrive together, or in a stream while a window is dragged: draw once for each batch
function schedule() {
    if (!filter || pending) return
    pending = hs.timer.doAfter(0.03, () => { pending = null; update() })
}

function overlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

// The marked Claudes' windows that nothing covers, each with its copy: the canvas floats above every window, so it
// would otherwise show through whatever is in front.
function uncovered() {
    const out = new Map()
    const above = []
    for (const w of hs.window.orderedWindows()) {
        try {
            // Not standard: the marks themselves. Hammerspoon's own real windows do count as covering.
            if (!w.isStandard || w.isMinimized) continue
            const r = w.frame
            const f = { x: r.x, y: r.y, w: r.w, h: r.h }
            const copy = copies()[kinds.get(w.pid)]    // none for the main one, or one just removed from the settings
            if (copy && !w.isFullscreen && !above.some(o => overlap(o, f))) out.set(w.id, { f, copy })
            above.push(f)
        } catch (e) { /* closed while we looked */ }
    }
    return out
}

function elements(f, copy) {
    const color = alpha => ({ ...copy.color, alpha })
    const els = []
    if (obj.tint > 0) {
        els.push({ type: "rectangle", action: "fill", fillColor: color(obj.tint),
            frame: { x: 0, y: 0, w: f.w, h: f.h }, roundedRectRadii: obj.radius })
    }
    if (obj.width > 0) {
        const w = obj.width
        els.push({ type: "rectangle", action: "stroke", strokeColor: color(1), strokeWidth: w,
            frame: { x: w / 2, y: w / 2, w: f.w - w, h: f.h - w }, roundedRectRadii: Math.max(0, obj.radius - w / 2) })
    }
    if (copy.label) {
        const w = Math.min(f.w, 28 + copy.label.length * 8)
        const x = (f.w - w) / 2
        els.push({ type: "rectangle", action: "fill", fillColor: color(1),
            frame: { x, y: 0, w, h: 22 }, roundedRectRadii: 6 })
        els.push({ type: "text", text: copy.label, textSize: 12, textWeight: "semibold", textAlignment: "center",
            textColor: { red: 1, green: 1, blue: 1, alpha: 1 }, frame: { x, y: 3, w, h: 17 } })
    }
    return els
}

function update() {
    if (!filter) return
    const now = [...kinds.values()].some(k => k !== "main") ? uncovered() : new Map()
    for (const [id, mark] of marks) {
        if (!now.has(id)) { mark.canvas.destroy(0); marks.delete(id) }
    }
    for (const [id, { f, copy }] of now) {
        const key = JSON.stringify([f, copy.color, copy.label, obj.width, obj.radius, obj.tint])
        let mark = marks.get(id)
        if (!mark) {
            const canvas = hs.canvas.create(f)
                .level("floating")
                .behaviorList(["canJoinAllSpaces", "transient"])
                .clickActivating(false)
                .ignoreMouseEvents(true)
            mark = { canvas, drawn: null }
            marks.set(id, mark)
        }
        if (mark.drawn === key) continue
        mark.canvas.setFrame(f).replaceElements(elements(f, copy))
        if (mark.drawn === null) mark.canvas.show(0)
        mark.drawn = key
    }
}

function start() {
    if (filter) return obj
    filter = hs.windowfilter.create().setOverrideRule({ visible: true, currentSpace: true })
    for (const event of EVENTS) filter.on(event, onWindow)
    hs.application.on("didLaunch", onApp)
    hs.application.on("didTerminate", onQuit)
    scan()
    return obj
}

function stop() {
    if (!filter) return obj
    for (const event of EVENTS) filter.off(event, onWindow)
    hs.application.off("didLaunch", onApp)
    hs.application.off("didTerminate", onQuit)
    filter = null
    if (pending) { pending.stop(); pending = null }
    for (const mark of marks.values()) mark.canvas.destroy(0)
    marks.clear()
    return obj
}

function refresh() { scan(); return obj }

// What a click in the Dock sends: Claude then shows its window again. Sent to one process, as both copies have the same
// name and bundle ID.
const REOPEN = `ObjC.import("Foundation")
function run(argv) {
    const D = $.NSAppleEventDescriptor, error = Ref()
    const event = D.appleEventWithEventClassEventIDTargetDescriptorReturnIDTransactionID(
        0x61657674, 0x72617070, D.descriptorWithProcessIdentifier(Number(argv[0])), -1, 0)    // aevt, rapp
    event.sendEventWithOptionsTimeoutError(1, 3, error)    // 1: no reply wanted
    if (error[0] && !error[0].isNil()) throw new Error(ObjC.unwrap(error[0].localizedDescription))
}`

// Brings one of them forward, also while the marks are hidden. One that has no window is asked to show it, and only
// one that isn't running is opened: opening it again would start another copy on the same data folder.
async function focus(kind) {
    const mine = ++asks
    const copy = copies()[kind]
    const name = kind === "main" ? "The main Claude" : copy.label ? `Claude "${copy.label}"` : "The second Claude"
    let windowless = null
    try {
        // Its window comes to the front when it shows, so a press meanwhile waits for that and then wins
        if (reopening) { await reopening; if (mine !== asks) return }
        for (const app of claudes()) {
            const k = await kindOf(app.pid)
            if (mine !== asks) return
            if (k !== kind) continue
            const windows = hs.window.allWindows().filter(w => w.pid === app.pid && w.isStandard)
            if (windows.length && windows.every(w => w.isMinimized)) {
                windows[0].isMinimized = false
                await new Promise(done => hs.timer.doAfter(0.5, done))    // on its way out of the Dock it can't be active
                if (mine !== asks) return
                windows[0].focus()
            }
            if (!windows.length) { windowless = windowless || app; continue }
            app.activate(true)
            delete opened[kind]
            return
        }
        if (mine !== asks) return
        if (windowless) {
            const sent = hs.task.runAsync("/usr/bin/osascript", ["-l", "JavaScript", "-e", REOPEN, String(windowless.pid)])
            const shown = sent.catch(() => {}).then(() => new Promise(done => hs.timer.doAfter(0.4, done)))
            reopening = shown
            shown.then(() => { if (reopening === shown) reopening = null })
            await sent
            if (mine === asks) windowless.activate(true)
            return
        }
        if (Date.now() - (opened[kind] || 0) < 10000) return    // still starting
        // -n: without it, macOS would bring the other copy forward instead
        const args = kind === "main" ? ["-n", "-b", obj.bundleID] : copy.opener ? ["-a", copy.opener] : null
        if (!args) {
            say(name + " is not running. To open it from here, name the app that starts it in windOh Settings, Extras")
            return
        }
        opened[kind] = Date.now()
        await hs.task.runAsync("/usr/bin/open", args)
    } catch (e) {
        delete opened[kind]
        console.log("[windOh] ClaudeTint: " + e.message)
        say(name + " could not be opened")
    }
}
function say(text) { hs.ui.alert(text).duration(3).show() }
function focusMain() { return focus("main") }
function focusSecond() { return focus(0) }
function focusOther(i) { return focus(i + 1) }

module.exports = obj
