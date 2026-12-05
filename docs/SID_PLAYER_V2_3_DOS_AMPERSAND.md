# Apple II SID Player V2.4 — DOS-native Applesoft ampersand commands

**Implementation:** `asm/AUDIO/SID_PLAYER_V2_3_DOS_AMPERSAND.S`

This adapts the DOS 3.3/ProntoDOS native PSID source (Phase 2C.2 compact-screen
player). It retains original PSID v1/v2 header interpretation and 6502
INIT/PLAY execution, SID timer IRQ, song-speed checks, and address validation.
It **does not** use the unrelated `SID2MB.S` SREG/Mockingboard playback route.

## Install / DOS BLOAD ordering

1. Configure RetroAppleJS's native **SID expansion card in slot 4** and boot
   ProntoDOS (resident at `$9600` or higher).
2. Assemble the entire source with RetroAppleJS `ASM_core.js` (dialect
   `raJS`). The **new ORG is `$84D1`**, not `$8000`. The two
   256-byte zero-page context buffers are now emitted as part of the
   contiguous DOS binary, ending exactly at `$95FF`.
3. Save as a DOS **binary file** (type B) named `SIDPLAYER` with
   start address **`$84D1`** and length **4,399 bytes (`$112F`)**:

   ```text
   BSAVE SIDPLAYER,A$84D1,L$112F
   ```

   Use the assembled origin and length, not earlier `BSAVE` values
   (`$8000` / `$0F0A`). If you change the code, the address alignment
   must be verified again before creating a new DOS binary.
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

## BRUN return and memory protection

DOS 3.3/ProntoDOS starts at `$9600`, but Applesoft ordinarily also uses
the RAM **below** that address for string storage. Merely relocating machine
code into `$84D1–$95FF` does not protect it from Applesoft memory allocation.

On `BRUN SIDPLAYER`, the installer now:

1. Lowers `MEMSIZ` (`$73/$74`) and `FRETOP` (`$6F/$70`) to **`$84D1`**,
   protecting the entire SID player/shadows. An already lower HIMEM is
   preserved. This follows the pointer changes used by the Applesoft
   `HIMEM:` statement; like `HIMEM:`, it should be installed before
   creating BASIC string variables, since existing string variables are
   not relocated.
2. Installs the Applesoft ampersand vector at `$03F5–$03F7`.
3. Prints the greeting and returns via DOS's documented warmstart
   entry **`JMP $03D0`**, not a potentially unsafe `RTS` after
   DOS-intercepted output.

`BRUN SIDPLAYER` should return to `]` before you use `BLOAD`.
If `&PLAY` cannot start, the error message now includes a diagnostic
digit: **1** invalid native descriptor, **2** missing SID card/unsupported
slot, or **3** executable payload/checksum failure. Internal status 4
means playback is already active and does not print that error. Success
remains silent.

## SID card identification and error 2

The V2.4 IRQ player is hardwired to **physical slot 4**. At the Applesoft
prompt, `PRINT PEEK(49344)` reads slot-4 I/O address `$C0C0`. It must
return **83 decimal (`$53`)**, the RetroAppleJS SID-card signature.

The previous `FIND_SID` scanned *all* slot I/O addresses and returned
the first peripheral reading `$53`, rejecting it unless it was slot 4.
Another peripheral in an earlier slot could therefore cause
`SID 2B1 ERROR 2` even with a working SID card at `$C0C0`.

Now `FIND_SID` probes **`$C0C0` directly**, returns carry clear with
`X=$40` on success, and carry set otherwise. CPU-level regression tests
verify that an earlier peripheral returning `$53` cannot mask the SID
card in slot 4. A missing or wrongly mounted SID still reports error 2;
this fix does not emulate or automatically install a SID card.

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
APPLE ][ SID PLAYER V2.4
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

## Why a shorter source previously produced the same binary size

The original source used assembler padding directives:

```asm
.RES $8800-PAD_TO_CONTROLS,$00
.RES $9300-PAD_TO_IRQ,$00
.RES $93E0-PAD_TO_STATE,$00
```

As the messages got shorter, the `.RES` gaps grew. The output length
remained **5,110 bytes**, even though fewer bytes contained instructions
or useful text.

The fully packed code also removes the former `$8800` replay boundary.
All replay, IRQ and state references are resolved by the assembler;
no direct `CALL $8800` compatibility is needed. The relocated image
now also includes the two live zero-page shadow allocations. This
increases the DOS **file** length by 512 bytes, but does **not** add
512 bytes to the memory the player already needs.

| Build stage | Original byte length | Result |
|---|---:|---|
| Historical fixed-layout binary | 5,110 | `$8000–$93F5` |
| Packed IRQ and state, fixed replay | 4,036 | `$8000–$8FC3` |
| Fully packed, pre-relocation | **3,850** | **`$8000–$8F09`**, shadows separately at `$9400/$9500` |
| Right-aligned below ProntoDOS (original) | 4,362 | `$84F6–$95FF`, including both 256-byte shadows |
| BRUN/HIMEM-protected revision | 4,408 | `$84C8–$95FF`, including both shadows |
| **Slot-4-specific detection revision** | **4,399** | **`$84D1–$95FF`**, including both shadows |

The core executable/data portion is now **3,887 bytes**, including the protected BRUN startup. The DOS
binary is now **4,399 bytes** because it contains the two shadow
buffers previously reserved outside the file. The new `BRUN` entry
is `$84D1`; all internal addresses move automatically. There is no
change to PSID decoding, playback logic or ampersand commands.

## Safety and memory

- PSID staging: `$6000–$7FFF`, complete raw PSID up to 8 KiB.
- `$8000–$84D0`: free RAM below the relocated player (1,233 bytes).
- `$84D1–$93FF`: 3,887 executable and permanent data bytes, including
  the 256-byte BASIC command-line backup.
- `$9400–$94FF`: 256-byte native descriptor/music zero-page shadow.
- `$9500–$95FF`: 256-byte foreground zero-page shadow.
- `$9600+`: ProntoDOS, not touched by the new binary.
- The only supported entry is `BRUN SIDPLAYER`, which uses the DOS binary
  header to load and execute at `$84D1`. Direct `CALL 32768` is no
  longer valid. The internal replay, IRQ and state addresses move with
  the new ORG and remain symbolic.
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

The `tools/SID_Player_V2_3_DOS_verify.js` script assembles the source
through the actual `ASM_core.js` code path. Its relocation checks require
a **fully contiguous `$84D1–$95FF` image** of **4,399 bytes**, with
the entry JMP at `$84D1`, core bytes ending at `$93FF`, initialized
zero-page shadow allocations at `$9400` and `$9500`, and no emitted
bytes in ProntoDOS's `$9600+` range. It verifies the 6502 startup in a
CPU emulator, the new DOS warmstart return, HIMEM/FRETOP reservation,
ampersand vector installation, and a synthetic PSIDv2 file's first
silent `&PLAY` through native parser, checksum, INIT and IRQ setup.

These are CPU-level smoke tests, not yet a full emulator test with
ProntoDOS's actual I/O hooks and SID audio hardware.

Run `node tools/SID_Player_V2_3_DOS_verify.js`.

**Remaining gate:** verify the compact `&INFO` presentation and that
successful `&PLAY`, `&PLAY=n`, and `&STOP` add no output, including after
the previous tune stops or changes. The assembler/structural checks do not
replace interactive emulator and audio tests.
