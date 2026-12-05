# Apple II SID Player V2.4 — DOS-native Applesoft ampersand commands

**Implementation:** `asm/AUDIO/SID_PLAYER_V2_3_DOS_AMPERSAND.S`

This adapts the DOS 3.3/ProntoDOS native PSID source (Phase 2C.2 compact-screen
player). It retains original PSID v1/v2 header interpretation and 6502
INIT/PLAY execution, SID timer IRQ, song-speed checks, and address validation.
It **does not** use the unrelated `SID2MB.S` SREG/Mockingboard playback route.

## Install / DOS BLOAD ordering

1. Configure RetroAppleJS's native **SID expansion card in slot 4** and boot
   ProntoDOS (resident at `$9600` or higher).
2. Assemble the full source with RetroAppleJS `ASM_core.js` or in the
   RetroAppleJS assembler (`raJS` dialect). Code origin is `$8000`; assemble
   **all** generated padding, which is part of the one contiguous image.
3. Save the assembled image as a DOS **binary file** (type B), for example
   `SIDPLAYER`, with load address `$8000`. Use the actual assembled length
   printed by the assembler; don't use a historical `BSAVE` length.
4. Type `BRUN SIDPLAYER`. The player installs the three-byte Applesoft JMP
   ampersand hook at `$03F5–$03F7`, then returns to BASIC with:

   ```text
   APPLE ][ SID PLAYER V2.4
   &PLAY=2 -> PLAY TUNE (DEFAULT=NEXT)
   &INFO -> SONG INFO  &STOP -> STOP PLAY
   ```

5. **After installing**, `BLOAD` a *raw PSID* file into a permitted staging
   address (normally `$6000`). This order matters: `BRUN SIDPLAYER` itself
   may update DOS's last-loaded binary metadata. We need the **latest BLOAD
   to be the PSID**, because the user-provided native player reads the DOS
   BLOAD start and length from `$AA72` and `$AA60`, respectively.

## Commands

| Command | Behavior |
|---|---|
| `&INFO` | **Every time it is invoked**, starts immediately with editable 4-digit hexadecimal **PSID START** and **PSID LENGTH**, pre-filled from the last DOS BLOAD (no inspection heading). Return accepts each proposed value; Backspace edits it. After validation, prints `PSID:V2.4   TUNES: n` and the title, never a default-subtune line. It **stops any current playback** before inspecting the requested file, but does not start music. |
| `&PLAY` | On first use without `&INFO`, **silently adopts** the last BLOAD's PSID address and length, validates the PSID header/range, and starts the header's default subtune **without printing a heading, range, title, version, or `PLAYING` message**. If music has already been initialized, silently advances to the next subtune (wrapping at the end). Validation errors can still print diagnostics. |
| `&PLAY=2` | Same **silent** auto-acceptance and validation behavior when first used; plays explicit tune **2** (1-based). Accepts numeric **literals 1–256** within the file's actual tune count. Once the player is resident, changes tunes through its native IRQ-safe stop-and-replay path. |
| `&STOP` | Stops background IRQ playback and silences SID outputs. Leaves the ampersand commands installed; subsequent `&PLAY` or `&PLAY=n` works without BRUN. |

For a PSID previously inspected by `&INFO`, the first `&PLAY` uses that
**confirmed** address range rather than replacing it with DOS metadata.
`&INFO` always shows the original interactive hexadecimal prompts, even
after `&PLAY` or `&STOP`. It intentionally stops current playback and
re-reads the raw PSID header and requested range. **If the PSID executable
has overwritten the staged file bytes during the earlier playback, BLOAD
the raw PSID again before `&INFO`.** The default subtune is still used
internally by bare `&PLAY`, but its number is not displayed by `&INFO`.

The command handler recognizes Applesoft's **STOP token `$B3`** and
**equals token `$D0`** (also accepts literal `=`). The original ampersand
entry is saved for unrecognized commands.

### Example (DOS commands shown at Applesoft prompt)

```text
]BRUN SIDPLAYER
APPLE ][ SID PLAYER V2.4
&PLAY=2 -> PLAY TUNE (DEFAULT=NEXT)
&INFO -> SONG INFO  &STOP -> STOP PLAY

]BLOAD MYSID,A$6000
]&INFO
PSID START  ($HEX): 6000
PSID LENGTH ($HEX): 1234
PSID START $6000  LENGTH $1234
PSID:V2.4   TUNES: 3
TITLE:    EXAMPLE SONG

]&PLAY=2

]&STOP
]&PLAY
```

**Alternative first command:** after the PSID BLOAD, just enter `&PLAY=2`.
Its address-range acknowledgement is automatic, using `$AA72/$AA60`,
but is **silent**: there is no range, metadata, or playback announcement.
There are no editable prompts unless you explicitly request `&INFO`.
`PSID:V2.4` is the player display label; the original PSID v1/v2 header
version is still parsed and validated internally.

## Safety and memory

- PSID staging: `$6000–$7FFF`, complete raw PSID up to 8 KiB.
- Resident player: `$8000–$93FF`; code including all `.RES` padding must
  remain contiguous.
- Music zero-page context: `$9400–$94FF`; interrupted Applesoft zero-page
  backup: `$9500–$95FF`. ProntoDOS starts at `$9600`.
- During **each** `&INFO`, the original Monitor editable input routine
  modifies `$0200–$02FF`, including the current Applesoft command line.
  The handler protects it in a **reserved 256-byte buffer within player
  RAM**, then restores it before returning. To keep parser and music
  zero-page contexts separate, any running song is stopped before inspection.
- The original C64 PSID executable must be compatible with Apple II's 6502,
  must not overwrite resident code, and must meet the existing native player
  range and speed restrictions. No RSID, unsupported CIA-timed songs,
  multisid music or arbitrary C64 peripheral virtualization.

## Build verification

The file `tools/SID_Player_V2_3_DOS_verify.js` assembles through the actual
`ASM_core.js` code path and checks that every byte is in one contiguous
`$8000–$93FF` image. It also checks BRUN's JMP target, the IRQ handler
at `$9300`, state at `$93E0`, the 256-byte protected input backup, and
all key ampersand command entry symbols.

Run `node tools/SID_Player_V2_3_DOS_verify.js`.

**Remaining gate:** verify repeatable `&INFO` editing (before and after playback),
auto-acknowledged first `&PLAY`, `&PLAY=2`, next/wrap, `&STOP`/resume,
and IRQ coexistence in the RetroAppleJS emulator. Actual audio and
Monitor keyboard interactions still require runtime testing.
