# HGRA player — first native 6502 implementation

Source: [`asm/GFX/HGRA_PLAYER.S`](../asm/GFX/HGRA_PLAYER.S).
Uses NMOS 6502 instructions and the RetroAppleJS `ASM_core.js` raJS
dialect. Implements the existing [HGRA v2 binary format](HGR_ANIMATION_BINARY.md)
without changing the exporter.

## Memory map

| Address range | Purpose |
| --- | --- |
| $1000–$1C40 | Free of player code |
| $1C41–$1FFF | Complete player, 959 bytes, including tables and state |
| $2000–$3FFF | Displayed HGR page 1, initial image and subsequent updates |
| $4000–$400F | HGRA v2 header |
| $4010–$5FFF | Serialized transition records (read-only during playback) |

Entry is $1C41 (decimal 7233). The assembly is right-aligned with no
padding before the HGR page. The verification script checks the exact
end address; changes in code length require adjusting ORG.

## Loading and running

Assemble the source using ASM_core.js and save its contiguous machine
code as a DOS binary file, e.g. HGRA.PLAYER, with load address $1C41.
Import the Animation Studio's raw .hgra payload as an Apple DOS binary
file with load address $2000. The disk importer must provide the DOS
binary-file metadata; the raw payload begins with HGR image bytes.

From a short/empty Applesoft program, reserve the player's memory
before loading either binary:

```basic
HIMEM:7233
BLOAD HGRA.PLAYER,A$1C41
BLOAD MR_OIZO.HGRA,A$2000
CALL 7233
```

Check in the studio that the entire animation fits in HGR page 2 (total
file size at most 16384 bytes). Do not use HGR or HGR2 after loading:
the Applesoft graphics initialization can clear the loaded data.
The player selects graphics, HIRES, page 1 and mixed/full mode using
the Apple II soft switches without clearing the screen.

Any key stops playback and returns to text/BASIC. A linear animation
holds the last image until a key is pressed; a looping animation
restarts the stream after the closing record. Reload the animation
before making another CALL: page 1 has been modified by playback.
A loop that the studio reports as not closing exactly is not silently
repaired by the player.

## Decoder and timing

All four modes are implemented:

- 0: empty record; wait for its duration.
- 1: native packed address runs, including extended lengths.
- 2: full byte bitmap with scanline-order literals.
- 3: independent X/Y masks with 1, 2, 4 or 8 scanline granularity.

The player honors the 32-bit millisecond delays in HGRA v2 via an
approximate software delay intended for a 1 MHz CPU. Decode time is
additional, so achieved frame rate depends on encoding and density.
This is a foreground proof of concept: no vertical synchronization,
interrupt-driven scheduling, audio playback or cycle optimization.
IRQ is disabled during playback and restored on exit. The caller's
zero page $06–$0D and stack are restored; A contains the status on
return, X/Y are scratch. Keys are polled during delays and between
records, not inside a record decoder.

The player accepts 2–65535 frames (the upper two frame-count bytes
must be zero). Record headers and payloads are bounded to $6000
exclusive, and run writes are bounded to HGR page 1. This is not a
general hostile-file parser: it does not know the actual DOS BLOAD
length and malformed records may partly update page 1 before an
error is detected. Use a valid export from Animation Studio.

After returning, `PRINT PEEK(8168)` reads HGRA_STATUS at $1FE8:

| Value | Meaning |
| --- | --- |
| 0 | Normal keyboard exit |
| 1 | Invalid or unsupported HGRA header |
| 2 | Invalid record or outside page-2 bounds |

## Verification

Run from the repository root:

```sh
node tools/HGRA_Player_verify.js
```

This assembles the actual source with ASM_core.js and uses the real
RetroAppleJS CPU emulator. It verifies code layout, all four modes for
both display heights and four granularities, byte-exact screen writes,
unchanged animation stream, repeated loop closure from the real
exporter, long runs, malformed records, bounds, keyboard exit and
restoration of caller state. Actual DOS BLOAD/interactive playback on
the Apple II is not yet verified.
