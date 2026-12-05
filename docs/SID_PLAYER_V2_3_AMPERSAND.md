# Apple II SID Player V2.3 — Applesoft `&` commands

This version is derived from the native **Phase 2C.2 PSID** player, not from the
unrelated `SID2MB.S` SREG-capture-to-Mockingboard prototype. It runs compatible
original PSID INIT/PLAY routines on the Apple II's **SID expansion card in slot 4**,
using the existing 50/60 Hz IRQ timer and resident music context.

## Install

1. Assemble `asm/AUDIO/SID_PLAYER_V2_3_AMPERSAND.S` in the RetroAppleJS assembler
   with the RetroAppleJS dialect and transfer the contiguous `$8000–$93F5`
   assembled image to the emulator. Code and data must not be relocated.
2. Stage the **raw, unchanged PSID v1/v2 file** in `$6000–$7FFF` using
   **Peripheral controls → SID → PSID**, optionally supplying the 8-byte
   `SIDF` transfer record at `$9430`.
3. With the machine code stored as a DOS binary file, use `BRUN SIDPLAYER`.
   During development, `CALL 32768` performs the same installation.
4. The player displays:

   ```text
   APPLE ][ SID PLAYER V2.3
   &PLAY=2 -> PLAY TUNE (DEFAULT=NEXT)
   &INFO -> SONG INFO  &STOP -> STOP PLAY
   ```

## Interactive commands

| Applesoft statement | Operation |
|---|---|
| `&INFO` | On first call, asks to confirm the PSID start/length and displays title, PSID version, number of subtunes, and default subtune; **does not play**. After first playback, reports cached title, count and current subtune, without rereading overwritten staging RAM. |
| `&PLAY=2` | Plays subtune **2**, counting from 1. Accepts literal decimal `1` through `256`, subject to PSID's actual tune count and timer-speed compatibility. |
| `&PLAY` | Starts the default subtune if not yet playing; otherwise selects the next subtune, wrapping at the end. |
| `&STOP` | Stops background IRQ playback and silences SID output while leaving the Applesoft command hook installed. |

`&PLAY=2` also works as the first command: if necessary, the player
invokes the same initial inspection as `&INFO` before starting.

The handler installs a `JMP` at Applesoft's ampersand vector
`$03F5–$03F7`, preserving the previous three-byte handler entry and
chaining unknown commands to it. `&STOP` is parsed as Applesoft's
single-byte **STOP token (`$B3`)**, not as four ASCII characters. A
subtune is a **decimal literal**, not an arbitrary BASIC expression.
After a colon, BASIC may continue to another statement.

## Memory and compatibility

- Player code `$8000–$93F5`; PSID staging `$6000–$7FFF`.
- Music zero-page shadow `$9400–$94FF`; foreground zero-page backup
  `$9500–$95FF`; ProntoDOS `$9600+`.
- The first `&INFO` temporarily uses `$5F00–$5FFF` to protect Applesoft's
  `$0200–$02FF` command line while the Monitor's keyboard-input routine runs.
  This is HGR2 memory and can disturb the displayed HGR2 screen; the scratch
  is not retained once the prompt has returned.
- A PSID's original executable payload must fit below `$8000` and
  must not conflict with the system or resident code.
- CIA-timed songs, RSID, C64 hardware-dependent player behavior,
  unsupported opcodes, and incompatible load ranges are not supported.
- This is not a Mockingboard AY/SREG playback route; it needs the
  RetroAppleJS SID peripheral in **slot 4**.

Run `node tools/SID_Player_V2_3_verify.js` to validate actual output from
`ASM_core.js`, code contiguity, vector entry, SID marker, and address bounds.
Sound and Applesoft interactive behavior must also be tested in RetroAppleJS.
