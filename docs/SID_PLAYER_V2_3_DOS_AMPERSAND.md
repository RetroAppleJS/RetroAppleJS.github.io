# Apple II SID Player V2.3 — DOS-native Applesoft ampersand commands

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
   APPLE ][ SID PLAYER V2.3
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
| `&INFO` | **Every time**, presents editable hexadecimal **PSID START** and **PSID LENGTH** pre-filled from the last DOS BLOAD. Return accepts or Backspace edits each value. After validation, displays `PSID:V2   TUNES: 3` (illustrative) and `TITLE: ...`. No introduction, redundant range echo, or default-subtune line. Stops any current playback before inspecting; never starts music. |
| `&PLAY` | If no PSID was inspected with `&INFO`, silently adopts the last BLOAD's PSID address and length, validates the header/range, and starts its default subtune **without prompting, printing metadata/status, or emitting a linefeed**. Once initialized, advances to the next subtune, wrapping at the end. |
| `&PLAY=2` | Likewise silent. Selects subtune **2** (1-based); accepts literal values **1–256** within the PSID's actual tune count. Uses the native IRQ-safe stop-and-replay path for resident tune changes. |
| `&STOP` | Silently stops background IRQ playback and silences SID outputs **without status text or extra linefeed**. Leaves the commands installed for a subsequent `&PLAY` or `&PLAY=n`. |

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
APPLE ][ SID PLAYER V2.3
&PLAY=2 -> PLAY TUNE (DEFAULT=NEXT)
&INFO -> SONG INFO  &STOP -> STOP PLAY

]BLOAD MYSID,A$6000
]&INFO
PSID START  ($HEX): 6000
PSID LENGTH ($HEX): 1234
PSID:V2   TUNES: 3
TITLE:    EXAMPLE SONG

]&PLAY=2
]&STOP
]&PLAY
```

**Alternative first command:** after the PSID BLOAD, just enter `&PLAY=2`.
It silently accepts the last DOS BLOAD address and length
(`$AA72/$AA60`), validates them, and starts the requested subtune. No
metadata, status text, or newlines are printed by either `&PLAY` or `&STOP`
during normal operation. `&INFO` remains the only command that prints the
editable range prompts and song metadata. Error messages may still be
shown for invalid files or unsupported timing.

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

**Remaining gate:** verify the compact `&INFO` presentation and that
successful `&PLAY`, `&PLAY=n`, and `&STOP` add no output, including after
the previous tune stops or changes. The assembler/structural checks do not
replace interactive emulator and audio tests.
