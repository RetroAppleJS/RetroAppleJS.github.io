# Pasteboard Script — Phase 1

The **Script** button replaces the old **Clear** button in the Emulator > Tools
pasteboard. It opens a JavaScript macro editor and console in a companion window
matching the STEP TRACE SCENARIO shell and width (460 px). The popup is scoped
to the Emulator Tools tab, retaining its previous open/closed state while
navigating tabs. Closing the editor **does not stop a running script**.

Scripts execute directly in the page as asynchronous JavaScript functions.
The pasteboard API uses the existing Apple II device model without a Web Worker,
secondary CPU scheduler, synthetic keyboard events, or external worker fetch.

Clicking **RUN** (or pressing **Ctrl/Cmd+Enter** in the editor) calls the
emulator's existing `EMU_audio_event_unlock()` synchronously from that user
gesture, before starting the frame-driven state machine. This prepares and
unmutes the Apple II speaker and attached audio devices using the same path
as the emulator's other sound-enabling buttons. Programmatic
`EMU_PASTEBOARD_SCRIPT.run()` does not attempt to bypass browser audio
gesture requirements.

The editor is a **document-absolutely positioned companion**, not a fixed
window or an overlay tied to the Apple II screen. Macros can temporarily hide
it to let users watch the screen and show it again without interrupting
execution.

## State-machine execution

PASTEBOARD SCRIPT uses **State Machine** execution exclusively. One named state
handler is invoked after each eligible frame of the existing
`EMU_systemSchedulerWake()` / `apple2plus.cycle()` processing loop.
The normal 10 FPS setting produces up to 10 calls/sec; changing FPS changes
the cadence without adding a timer.

The console reports state names at startup, transitions, pause/resume and
completion. The header reports ready, running, paused, stopped or error.
The filename field is flexible, and both IDE and console can be resized vertically.

Legacy one-shot Program sources may still be imported for editing, but must be
converted to a state machine before RUN. Shared URLs include
`pscriptMode=state`; old links can be opened as source without executing them.

### Persistent process data — `ctx.data`

**Every State Machine RUN creates exactly one plain JavaScript `data` object.**
The same reference is passed as `ctx.data` to the handler at every eligible
processing frame and after transitions between states. Data is **not** cleared
on state entry or every tick. Store counters, arrays, nested objects, `Map`,
`Set`, and other application variables as needed.

```javascript
const initialState = "counting";
const stateTimeoutMs = 30000; // Maximum time in any one state.
const traceFrames = false;     // true logs every frame, not just transitions.

const states = {
  counting: ({ data }) => {
    data.counter = (data.counter || 0) + 1;
    (data.history ||= []).push(data.counter);
    if (data.counter >= 20) return "complete";
    // No transition: this state runs again on the next processing frame.
  },

  complete: ({ data, console }) => {
    console.log(data.counter, data.history);
    return { done: true };
  }
};
```

A handler receives one persistent context reference whose properties include
`{ apple, console, print, data, state, frame, stateFrame, elapsedMs,
stateElapsedMs }`. The `data` object is exclusively for process-owned
mutable variables; engine bookkeeping stays separate. The context's frame
and timing metadata are updated before each state invocation.

Each handler may be synchronous or asynchronous. **An unfinished async
handler is never invoked again on the following frame.** It resumes through
normal JavaScript promises; the scheduler simply skips that state's
invocation while it remains pending, without blocking the Apple II CPU.

A handler can return another existing state name to transition, return
`undefined`/`null` to remain in its current state, or return
`{done:true}` to complete. The console logs state startup, transitions,
completion, errors, and per-state timeouts. Set `traceFrames=true` if a
per-frame trace is useful. By default each state has a 60-second timeout;
`stateTimeoutMs` can set another value from 100 to 3,600,000 ms.

The persistent `data` object is **fresh for each RUN** and is discarded
when that execution ends. It is not automatically persisted across page
reloads. During a run, integration/debugger code can inspect it through
`EMU_PASTEBOARD_SCRIPT.stateMachine.inspect().data`.

### Pause / Resume / Stop

State Machine mode provides **RUN**, **Ⅱ PAUSE / ▶ RESUME**, and **■ STOP**
controls below the editor. PAUSE is enabled only while a State Machine is
running.

- **PAUSE** freezes further frame-handler invocations and prevents pending
  asynchronous state transitions. The current state, counters, arrays and
  nested objects in `ctx.data` are retained.
- The state timeout clock and outstanding `apple.wait()` delays are frozen
  while paused, and resume with their remaining time.
- **RESUME** continues the same state machine on the next eligible emulator
  processing frame. It does not reinitialize data or repeat completed states.
- **STOP** cancels the entire run, including pending waits and deferred state
  transitions, and disables PAUSE and STOP until another RUN. A subsequent
  RUN creates fresh process data.
- These buttons control **the script process only**. The Apple II CPU and
  display scheduler continue normally, so the screen remains visible during
  a paused demonstration.

The console reports `[SM] PAUSE <state>` and `[SM] RESUME <state>`
along with state transitions and completion. The current runtime status,
including `paused`, remains inspectable through
`EMU_PASTEBOARD_SCRIPT.stateMachine.inspect()`.

The existing **STOP** remains cooperative. State timeouts prevent a macro
from remaining forever in an unchanging state *while frames continue*,
but an infinite synchronous loop inside a handler
can still block the browser. No extra CPU scheduler or Web Worker is added.

## Getting started

1. Select **Emulator > Tools > Script**.
2. Edit the example JavaScript. Use **RUN** or **Ctrl/Cmd+Enter**.
3. Watch the console for output, errors, and completion.
4. Use **STOP** to cancel pending waits and subsequent awaited device actions.
   Like other main-thread JavaScript, a tight synchronous loop blocks the UI
   and cannot be interrupted by STOP. Closing the popup does not stop a macro.
5. Use `await apple.script.hide()` and `await apple.script.show()` to control
   the popup during a running demonstration. The same **Script** toolbar
   button can always reopen it while the macro runs. Hiding does not cancel
   the macro or pause the Apple II.
6. **Upload source** imports a local `.js` or `.txt` file into the editor;
   **Download source** saves the current source (UTF-8) to a local file, using
   the editable filename above the IDE.
7. **Source Code Catalog** temporarily replaces the JavaScript IDE with the
   shared GitHub directory navigator (as used in the Assembler). Its root is
   `scripts/Pasteboard/` and it includes subdirectories and `.js`/`.txt`
   files. Selecting a source returns to the IDE without running it. Use the
   catalog's close control or **Back to IDE** to return without loading.
8. **Clear** clears only the script console, not the pasteboard's main textarea.

Source uploads and catalog selections load text into the editor without
executing it. Only state-machine sources can RUN. Source replacement and
catalog browsing are disabled during a running script. **Copy URI** is unchanged.

The current source is retained when the popup is hidden and reopened, but is
**not saved automatically across page reloads**. Use **Download source** to
preserve edits. The catalog requires GitHub API access; under an offline
`file://` launch, use **Upload source** instead.

### LIRON HD20 autoboot example

[PASTEBOARD_LIRON_HD20_Autoboot.js](../scripts/Pasteboard/PASTEBOARD_LIRON_HD20_Autoboot.js)
is a **State Machine** script that selects the patched Apple II+ `A2P_RL`
monitor ROM, mounts LIRON in physical slot 6, and requests SmartPort HD20
unit 1. It first **unmounts the currently installed peripheral in PR#6**
(usually the default DISKII) through Apple2IO, then reopens the emulator
page with URL parameters. On startup, the slot override explicitly removes
the DISKII default assignment before installing LIRON, and the HD20 loader
mounts unit 1 **before the first 6502 instruction executes**.
Percent-encoded `slots=6%3ALIRON` from `URLSearchParams` is supported.
Since the script causes a page reload, the Pasteboard Script console and
in-memory script state are reset.

The repository currently ships `disks/ProDos/BLANK_HD20.po.gz`. The
uncompressed `.po` path requires adding that file to the deployment.
The volume's name is *BLANK*; an actual ProDOS boot requires a bootable
image with the appropriate system files.

On startup, the HD20 loader verifies that SmartPort unit 1 reports the
requested media filename, then refreshes the LIRON device controls. If the
fetch, gzip decoding, or mount fails, the emulator no longer silently boots
`UNFORMATTED-HD20.po`: the CPU stays stopped and a visible panel offers
**Retry**, **Choose local .po/.po.gz**, or **Continue without the image**.
When run from a `file://` URL, automatic loading uses the public GitHub copy
since browsers generally block sibling `file://` fetches. The local picker
works offline and can mount a different local image.

Store new Pasteboard examples under `scripts/Pasteboard/` rather than
`docs/examples/`.

## API

Every operation that reaches the emulator is asynchronous. Use `await`.

| API | Description |
| --- | --- |
| `await apple.wait(ms)` | Wall-clock delay, 0–60000 ms per call; does not halt CPU |
| `await apple.text.type(text)` | Route text through `PASTEBO` to the active text input device |
| `await apple.text.capture()` | Capture active semantic text, including VIDEX if selected |
| `await apple.text.waitFor(text, options)` | Poll the active text source until string or RegExp matches |
| `await apple.memory.read(address)` | Read one byte without I/O side effects |
| `await apple.memory.capture(start, length)` | Return a `Uint8Array` snapshot of mapped memory |
| `await apple.memory.dump(start, length)` | Produce a hexadecimal/ASCII dump string |
| `await apple.reset()` | Apple II warm reset |
| `await apple.reboot()` | Apple II restart/cold boot |
| `await apple.pause()` | Pause emulator execution through the existing Pause control |
| `await apple.resume()` | Resume emulator execution through the existing Pause control |
| `apple.assert(boolean, message)` | Log PASS or throw on FAIL |
| `apple.script.running()` | Whether the current macro is active |
| `await apple.script.hide()` | Hide the Script IDE/console without stopping the macro or guest CPU |
| `await apple.script.show()` | Redisplay the Script IDE/console at its absolute companion position |
| `apple.script.stop()` | Cooperatively cancel the active macro |
| `console.log/info/warn/error(...)` | Write to the script console |
| `print(...)` | Alias of console logging |

Memory addresses are integers in the inclusive range `0x0000`–`0xFFFF`,
or strings like `"$0400"`. Ranges may not wrap around the end of memory.
A length of 0 returns an empty capture. `memory.dump()` defaults to 128 bytes.

`text.waitFor(pattern, {timeout:10000, interval:100})` accepts a string or
regular expression. Timeouts use milliseconds and are capped at 120000; the
polling interval must be between 50 and 60000 ms. The default text route uses
`0:PASTEBO:text -> 0:A2KBD:text`, switching to the active
`n:VIDEXTXT:text` when that device owns text input. The same `PASTEBO`
device determines the active text capture source.

**Important:** `text.type()` returning confirms the port accepted the
transfer; it does *not* guarantee that the guest program has already consumed
every character. Synchronize a demonstration by waiting for a visible prompt
or other observable state.

### Wrapping existing one-shot macros

Existing async API snippets can be migrated into a single state handler.
For example:

```javascript
const initialState = "start";
const states = {
  start: async ({ apple, console, data }) => {
    await apple.text.type('PRINT "HELLO"\r');
    console.log(await apple.text.waitFor("HELLO", {timeout: 10000}));
    return {done: true};
  }
};
```

The following API snippets belong inside an async state handler; they are
not standalone executable Program scripts. A multi-state script can return
another state name instead of `{done:true}` to continue on the next frame.

### Example: type and inspect

```javascript
await apple.reset();
await apple.wait(1000);

// The device router handles Apple II keyboard encoding/strobe.
await apple.text.type("HOME\r");
await apple.text.type('PRINT "HELLO"\r');

// Wait for visible output, rather than assuming the CPU was fast enough.
const screen = await apple.text.waitFor("HELLO", {timeout:10000});
console.log(screen);

const bytes = await apple.memory.capture(0x0400, 64);
console.log(bytes);
console.log(await apple.memory.dump(0x0400, 64));
apple.assert(bytes.length === 64, "text-page memory capture");
```

### Example: hide the IDE while showing the Apple II screen

```javascript
// Show the emulator screen unobstructed while the demonstration runs.
await apple.script.hide();

try {
  await apple.text.type("HOME\r");
  await apple.text.type('PRINT "HELLO"\r');
  await apple.text.waitFor("HELLO", {timeout:10000});
  await apple.wait(2000);
} finally {
  // This runs on normal completion or script errors. With cooperative STOP,
  // the macro is cancelled at its next awaited operation. The Script button
  // is always available to restore the window manually.
  await apple.script.show();
}
```

`hide()` and `show()` affect only the Script popup; they do not change
the main pasteboard textarea, emulator run state, or script execution. The
popup remains document-absolutely positioned using the STEP TRACE SCENARIO
companion layout, and restoring it does not focus the editor or inject keys.

## Graphics snapshots and GIF / animated GIF

The script runner can capture Apple II graphics pages **independently of the
active Canvas, GPU, Wave or WebGPU renderer**. Supported modes:

| \`mode\` | Main RAM | Visible captured bytes | GIF raster |
| --- | --- | ---: | --- |
| \`"GR"\` | $0400–$07FF | 960 | 280 × 192 |
| \`"GR2"\` | $0800–$0BFF | 960 | 280 × 192 |
| \`"HGR"\` | $2000–$3FFF | 7,680 | 280 × 192 |
| \`"HGR2"\` | $4000–$5FFF | 7,680 | 280 × 192 |
| \`"active"\` (default) | Current graphics page | Depends on mode | 280 × 192 |

**Memory snapshot API:**

| Script call | Description |
| --- | --- |
| \`await apple.graphics.capture({mode:"HGR",changedOnly:true})\` | Append a compact frame only if visible graphics bytes changed |
| \`await apple.graphics.changed({mode:"HGR"})\` | Ask whether this page currently differs from the last captured frame, without appending |
| \`await apple.graphics.status()\` | Report frame count, compressed bytes and remaining limits |
| \`await apple.graphics.clear()\` | Clear recording and reset the change baseline |
| \`await apple.graphics.exportGIF({filename:"still.gif"})\` | Download the last captured frame as a standalone GIF |
| \`await apple.graphics.exportGIF({filename:"first.gif",index:0})\` | Download a specific zero-based frame |
| \`await apple.graphics.exportAnimatedGIF({filename:"movie.gif",loop:0})\` | Download all frames as an animated GIF89a |

The recorder is retained across RUN/STOP cycles until explicitly cleared,
allowing a stopped or failed macro's captured frames to be exported in a later
script. All state handlers use the same API.

### Buffering and reliable change detection

Each capture copies at most one native page (1 KiB GR or 8 KiB HGR) and packs
only **visible bytes** in scanline order (960 or 7,680 bytes). Memory addresses
that are not displayed (including HGR row padding) cannot generate false
changed frames.

When \`changedOnly:true\` (the default), an unchanged frame returns
\`{captured:false,changed:false,...}\`. A changed frame is stored either raw
or as **XOR differences followed by a tiny zero-run-length encoder**,
whichever takes fewer bytes. Per-run GIF pixels are *not* buffered.

Renderer-specific dirty flags are deliberately not consumed: Canvas's dirty
lists are drained by its draw cycle; Wave and WebGPU keep separate dirty
flags. A byte-for-byte comparison of the actual screen content is
renderer-independent and avoids counting writes that leave the visible
image unchanged. The comparison checks the graphics page on the **current
emulator frame**, so it cannot capture transient intermediate pictures
between processing frames.

The buffer is limited to **2,000 frames** and **16 MiB** of compressed image
data. Both limits raise clear errors when reached.

### GIF encoding and timing

Conversion to indexed 280 × 192 pixels, a shared 16-color Apple II palette,
and standard GIF LZW happens **only at export**, followed by the download.
The encoder is self-contained JavaScript and does not load a remote library
or use a Worker. GR nibble colors and HGR pixel phases are reproduced using
the existing Canvas renderer's palette and neighbor-color formula.

Animated GIF timing defaults to the actual **wall-clock intervals between
changed captures**, so skipped duplicate frames extend the previous frame's
display duration. The final frame's hold defaults to the elapsed time until
export, at least 100 ms, or can be specified. You may override all frame
intervals with \`frameDelayMs\`:

\`\`\`javascript
await apple.graphics.exportAnimatedGIF({
  filename:"hgr-animation.gif",
  loop:0,             // 0 = forever
  frameDelayMs:100,   // optional fixed duration; omit to use capture times
  lastDelayMs:250     // optional final-frame hold in milliseconds
});
\`\`\`

Exports trigger a browser download by default and return a short metadata
object (filename, dimensions, frame count, output size). With
\`download:false\`, the returned object also contains \`data\`, a
\`Uint8Array\` of the GIF bytes for tests and integrations.

**Renderer limitations:** The GIF is an indexed reconstruction from the
chosen graphics page, not a pixel grab of the displayed monitor. It does
not include the text section of mixed mode, flashing text, non-graphics
overlays, or monitor-specific analog/NTSC/CRT effects. It works even when
the page is not currently visible on the monitor.

### State Machine recording example

The sample
[\`scripts/Pasteboard/PASTEBOARD_Graphics_AnimatedGIF.js\`](../scripts/Pasteboard/PASTEBOARD_Graphics_AnimatedGIF.js)
records changed HGR frames over five seconds using the existing frame
scheduler, then exports an animation. Its \`ctx.data\` counters show how
many frames were stored and how many were ignored.

\`\`\`javascript
const initialState = "record";
const states = {
  record: async ({apple,data,stateElapsedMs}) => {
    const sample = await apple.graphics.capture({mode:"HGR"});
    if(sample.captured)data.count = (data.count || 0) + 1;
    if(stateElapsedMs >= 5000)return "export";
  },
  export: async ({apple}) => {
    await apple.graphics.exportAnimatedGIF({
      filename:"hgr.gif",loop:0
    });
    return {done:true};
  }
};
\`\`\`

## CPU speed: 0–400%

The Script API can set the same **CPU speed percentage** controlled by the
Emulator's CPU throttle slider. This is the requested CPU clock rate, not a
guaranteed measured throughput (host CPU load can reduce the achieved pace).

| Method | Behavior |
| --- | --- |
| \`await apple.cpu.getSpeed()\` | Read the currently selected target percentage |
| \`await apple.cpu.setSpeed(400)\` | Target 400% (4× normal CPU speed) |
| \`await apple.cpu.setSpeed(100)\` | Restore the normal 100% target |
| \`await apple.cpu.setSpeed(0)\` | Select the existing 0%/step-trace CPU speed |

Only integer percentages from 0 through 400 are accepted. The API uses
\`oEMUI.cpuSpd()\` through its new percentage adapter, so it updates the
actual CPU scheduler, Disk II speed notifications, CPU speed readout, and
slider together. It does not manipulate CPU tick counters directly.

For a demonstration that temporarily accelerates boot:

\`\`\`javascript
await apple.cpu.setSpeed(400);
try {
  await apple.disk.loadOffline({
    slot: 6, drive: 1, path: "disks/ProDOS 8.dsk"
  });
  await apple.reboot();
  await apple.text.waitForReady({timeout:60000});
} finally {
  await apple.cpu.setSpeed(100);
}
\`\`\`

The built-in **ProDOS Demo** uses State Machine mode: its `mountDisk`
state selects **400%**, and its `finish` state restores **100%**
before reopening the Script window. If STOP, an exception, or a state
timeout interrupts the process, the runner restores the previous CPU
speed and reopens the editor if the macro hid it. The snippet above belongs inside an async state handler.

## Compressed \`?pscript=\` URLs

Script source can be loaded via a compressed URI parameter, matching the
existing assembler source URL encoding: **zlib/Deflate + UTF-8 +
URL-safe Base64**, without padding.

For example, an encoded URL has the form:

\`\`\`text
index.html?pscript=eN...
\`\`\`

The parameter contains the *JavaScript source*, not a filename or
external script URL. Spaces, Unicode, and newline characters are preserved.

To create a link, open PASTEBOARD SCRIPT, edit the source, and click
**Copy URI**. The URL is copied to the clipboard, preserving unrelated
query parameters and the current fragment. The exported script is
compressed with the already-installed \`pako\` library.

Opening an \`index.html?pscript=...\` link:

- Decodes and validates the compressed source on page load.
- Opens the Script popup and fills the editor with the decoded JavaScript.
- **Does not execute anything automatically**; RUN is always explicit.
- Reports malformed Base64, Deflate errors, or oversized sources in the
  Script console without executing the payload.

The uncompressed script limit is **64 KiB**, and the compressed Base64URL
parameter is limited to 32,768 characters. The decoder uses bounded,
chunked expansion to avoid unbounded decompression.

Programmatic helpers are available for integration/testing:
\`EMU_PASTEBOARD_SCRIPT.uri.encode(source)\`,
\`EMU_PASTEBOARD_SCRIPT.uri.decode(payload)\`, and
\`EMU_PASTEBOARD_SCRIPT.uri.current()\`.

## Safety, timing, and cancellation

- Scripts run directly in the browser page and are **trusted user-authored
  JavaScript**, not isolated from other page objects. Do not paste unknown or
  untrusted scripts.
- A tight synchronous loop blocks the page, including the Apple II emulator.
  The RUN/STOP controls are **cooperative**: STOP cancels pending waits and
  prevents subsequent awaited API operations, but cannot preempt CPU-bound
  synchronous code.
- Completed operations (such as a reset or keyboard transfer) cannot be
  rolled back by STOP. Cancelled script continuations cannot issue further
  awaited API operations on their old run handle.
- The runner uses wall-clock `setTimeout` for waits and does not manipulate
  emulator CPU tick scheduling or STEP TRACE breakpoint ownership.
- Text and memory use the existing host device and safe mapped-memory
  interfaces, rather than directly inspecting an emulated device's internals.


## Guest keyboard readiness (A2KBD)

The emulator's pasteboard accepts a whole text payload, then A2KBD releases
one key at a time as the **guest CPU reads $C000**. The guest clears the keyboard
latch by accessing $C010. Therefore a successful \`apple.text.type()\` call means
only *queued for input*, not necessarily *processed by the guest*.

The Script API now offers:

| Method | Meaning |
| --- | --- |
| \`await apple.text.status()\` | Snapshot of actual keyboard polling and queue state |
| \`await apple.text.waitForReady(options)\` | Wait for fresh, sustained guest $C000 polling with an empty keyboard latch and input queue |
| \`await apple.text.waitForDrain(options)\` | Wait until queued characters and the latched key are consumed (strobe cleared) |

\`status()\` returns \`target\`, \`active\` / \`inputOpen\`,
\`hostCaptureActive\`, \`pollCount\`, \`strobeCount\`, \`lastPollMs\`,
\`queued\`, \`latched\`, and an instantaneous \`available\` flag.

**Script input readiness is independent of browser keyboard focus:**
\`active\` / \`inputOpen\` report whether the semantic text input port is
open through Apple2IO. \`hostCaptureActive\` reports whether the Emulator
tab currently captures physical host keyboard events. The latter may be
false while the Script IDE is open, but it must not block a macro from
sending keystrokes. Counters remain observational and never themselves
read $C000 or generate keystrokes. Safe debugger reads do not increment them.

\`waitForReady({timeout:30000, interval:75, stableMs:250, minPolls:4})\`
requires fresh polls across a window of at least \`stableMs\` milliseconds.
It accommodates the emulator's batched CPU scheduler by allowing unchanged
counter samples. This proves the guest is polling the keyboard; it does **not
by itself prove that an operating system has fully booted**. Combine it with
\`text.waitFor()\` when the guest has a recognizable menu or command prompt.

\`waitForDrain({timeout:20000, interval:50})\` is useful after sending
a sequence such as \`await apple.text.type("\x15\x15\r")\`. The two
\`0x15\` bytes correspond to **two Apple II right-arrow keystrokes** and
\`0x0D\` is RETURN.

For a visible prompt, `waitForReady({prompt})` confirms that the selected
text input **port** is open. It must not require the browser's physical
keyboard capture to be enabled while PASTEBOARD SCRIPT is open.

**Visible-prompt readiness:** `await apple.text.waitForReady({prompt:/RETURN\\s*:/i,timeout:60000})` waits for a recognizable text prompt, using the already existing semantic text capture port. It does not send any probe keys. This is preferred for the ProDOS menu, which need not poll `$C000` continuously. Without `prompt`, `waitForReady()` retains its existing sustained-polling requirement.

## Embedded offline Disk II images

\`EMU_CARD_appledisk2.js\` contains compressed, embedded disk images and
their catalog. Scripts can use those exact bytes, without sending an HTTPS
request or depending on GitHub availability.

| Method | Description |
| --- | --- |
| \`await apple.disk.listOffline(6)\` | List embedded images from the Disk II controller in physical slot 6 |
| \`await apple.disk.loadOffline({slot:6, drive:1, path:"disks/ProDOS 8.dsk"})\` | Decode the embedded disk and mount it in Disk II S6,D1 |

The public \`slot\` is the **physical slot number**, so S6 maps to
Apple2IO's internal slot index 7. The public \`drive\` accepts \`1\`, \`2\`,
\`"D1"\`, or \`"D2"\`. Only catalogued embedded images are accepted; the
API deliberately does not fall back to a remote URL. Loading uses the normal
\`EMU_mountDiskImage()\` path, preserving disk format handling and filename
display.

## ProDOS 8 BASIC.SYSTEM demonstration

Open PASTEBOARD SCRIPT, click **Source Code Catalog**, select
[`PASTEBOARD_ProDOS8_Offline_Boot.js`](../scripts/Pasteboard/PASTEBOARD_ProDOS8_Offline_Boot.js)
from `scripts/Pasteboard/`, then click **RUN**. Loading the file selects
the state-machine editor. Alternatively use **Upload source** for
a downloaded copy, or share it through a compressed `?pscriptMode=state`
URI. The demo:

1. Hides the Script companion so the Apple II display is unobstructed.
2. Mounts embedded \`disks/ProDOS 8.dsk\` in S6,D1 and cold-boots.
3. Sets the CPU throttle to **400%** during boot, then waits until the
   **Bitsy Bye** menu displays its `RETURN:` selection prompt. The menu
   need not poll `$C000` continuously to be considered ready.
4. Sends two right-arrow keys and RETURN (the selected menu option should
   launch BASIC.SYSTEM for this particular disk image).
5. Waits for an Applesoft `]` prompt to be visible; it does not require
   artificial, sustained keyboard polling before sending the next line.
6. Enters `PRINT "HELLO WORLD"` followed by RETURN, waits for the
   queue and latch to clear and verifies the standalone `HELLO WORLD`
   output line. Restores the CPU to **100%** and reopens the editor.

The demonstration has ten traceable states: `mountDisk`, `reboot`,
`waitForBootMenu`, `selectBasicSystem`, `drainMenuKeys`,
`waitForBasicPrompt`, `typeHelloWorld`, `drainBasicKeys`,
`verifyOutput`, and `finish`. Each runs once per eligible processing
frame, with no JavaScript polling loop. The console traces transitions,
and persistent `ctx.data` stores progress counters, command history,
disk details and output verification. **PAUSE**, **RESUME**, and **STOP**
remain available throughout the demonstration.

A physical S6 Disk II controller and the expected Bitsy Bye menu are
required. Automated tests simulate the complete sequence; the real
ProDOS boot and timing still require browser verification.

### Troubleshooting

CI now validates that every embedded offline disk decompresses to a complete
143,360-byte image. For ProDOS 8 it additionally verifies that the result
matches `disks/ProDOS 8.dsk` byte-for-byte. The other embedded images may
represent older offline snapshots. The previous ProDOS 8 compressed payload
was incomplete and caused the Script runner to fail mounting S6,D1,
before any guest boot. If a mount still fails,
the console includes the exception name, message, stack location and the
observed decoded byte length rather than just a Safari stack trace.


With `await apple.text.waitForReady({prompt:/RETURN\\s*:/i})`, the script
waits for a **visible application prompt** rather than continuous keyboard
polling. `await apple.text.waitForReady()` without `prompt` retains the
strict hardware-polling behavior for programs where it is appropriate.
On timeout, the error now includes keyboard counters and a screen excerpt.
If the disk presents a different menu, examine `await apple.text.capture()`
and update the prompt pattern.

## Planned API extensions

Disk II embedded offline mounting and keyboard-poll readiness are now available.
Future work includes paddle/mouse capture, in-page LIRON disk loading, remote disk
URLs, and compatible peripheral provisioning/deprovisioning. Phase 3 will add script
import/export, persistence, reusable example macros and more elaborate
automation/regression helpers.

## Validation

```sh
node --check res/EMU_pasteboard_script.js
node --test tests/pasteboard_script.test.cjs tests/pasteboard_prodos_automation.test.cjs tests/pasteboard_speed_uri.test.cjs tests/diskii_offline_embedded_images.test.cjs
```

The accompanying GitHub workflow runs these checks when scripting files change.
