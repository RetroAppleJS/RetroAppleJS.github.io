# HGRA animation binary format — version 1

This format is produced by **Save HGR Animation Binary…** in
`tools/HGR_ANIM_STUDIO.html`. It is independent of the editable Animation
Studio JSON. The binary contains the initial image, frame timing and
successive HGR updates; it does not contain RGB frames, difference maps,
manual edit history or an executable player.

All multi-byte integers are unsigned, little-endian. All addresses are
offsets relative to an 8192-byte Apple II HGR memory page; a future player
can add its chosen screen base ($2000 or $4000).

## File layout

| Offset | Size | Meaning |
| --- | ---: | --- |
| 0 | 4 | ASCII magic `HGRA` (48 47 52 41 hex) |
| 4 | 1 | Format version: 1 |
| 5 | 1 | Visible graphics height: 160 or 192 |
| 6 | 1 | Flags: bit 0 = looping; all other bits zero |
| 7 | 1 | Vertical granularity for X/Y records: 1, 2, 4 or 8 |
| 8 | 4 | Number of selected image frames N (at least 2) |
| 12 | 4 | Initial frame duration in milliseconds |
| 16 | 8192 | Initial HGR page, including its nonvisible bytes |
| 8208 | variable | Transition records in animation order |

There are N−1 records in a linear animation and N records in a looping
animation. The final looping record targets the first image again. There
is no end marker and no padding between records.

Each record consists of:

| Relative offset | Size | Meaning |
| --- | ---: | --- |
| 0 | 1 | Encoding mode (see below) |
| 1 | 2 | Payload size, excluding the seven-byte record header |
| 3 | 4 | Duration of the destination frame in milliseconds |
| 7 | payload size | Encoded update |

A missing frame duration is represented by zero; fractional durations are
rounded to the nearest millisecond. Delays retain the durations recorded
by ConvertHGR for the selected GIF frames; skipped source frames are not
included in the duration.

## HGR addressing

For screen scanline y and byte column c (0 through 39):

```text
offset = ((y & 7) << 10) + (((y >> 3) & 7) << 7)
       + floor(y / 64) * 40 + c
```

All update values are native HGR bytes, including bit 7 (phase).
Only visible graphics bytes are updated in either graphics mode.

## Encoding modes

### 0 — No writes

The payload length is zero. The destination frame's duration is still
included in the record header.

### 1 — Packed address runs

The payload is a sequence of runs in increasing physical HGR memory
order. Each run starts with a little-endian 16-bit header:

* Bits 0–12: starting HGR page offset.
* Bits 13–15: length code. Codes 0–6 represent lengths 1–7.
* Code 7: one additional unsigned byte gives the length (8–255).

The run header is followed immediately by the specified number of HGR
bytes. The decoder copies these bytes into consecutive addresses. Runs
do not cross outside the HGR page. The payload length terminates the
sequence. The encoder never includes unused or excluded addresses.

Example: `14 44 AA BB CC` (hex) writes three bytes starting at offset
$0414. The header word is $4414 (length code 2).

### 2 — Full byte bitmap

The first height × 5 bytes (800 in mixed mode, 960 in full mode)
are a bit map in visual scanline order. Bit index `y*40+c`
identifies HGR byte column c on scanline y. Bits within each bitmap
byte are least-significant-bit first. The remaining bytes are HGR
values for set bits, in increasing scanline order (y then c).
There is exactly one data byte for each set bit.

### 3 — Independent X/Y bitmaps

The payload begins with a 5-byte horizontal bit mask for the 40
HGR byte columns, followed by a vertical group mask of
ceil(ceil(height / granularity) / 8) bytes. Both masks are LSB first;
unused high bits in the last vertical mask byte are zero.

A byte is selected only when both its column bit and its scanline
group bit are set. A scanline y belongs to group floor(y/granularity).
Data bytes follow in visual scanline order (y then c), one byte per
selected position. With height 160 and granularity 4, these masks
occupy exactly 10 bytes. The general record header adds 7 bytes.

The encoder uses this mode only if the two masks represent the
candidate byte set exactly. It does not add unintended intersections.

## Encoding policy and verification

The offline encoder initializes a simulated screen from the first
HGR page. For each transition, it evaluates the final edited mask
against the **simulated** screen, not just the previous source HGR
image. It considers the exact set of different selected bytes and,
when useful, the full selected set (including already-correct bytes).
It chooses the smallest payload among the supported modes, breaking
ties by fewer writes and then lower mode number.

An independent JavaScript record decoder applies the chosen encoding
to a second simulated screen and verifies byte-for-byte equality
with the intended masked update. It is an export verification helper,
not the Apple II player.

Manual exclusions are authoritative. Thresholds and excluded regions
may cause the displayed image to differ from the original destination
HGR image. The analysis reports the number of differing visible HGR
bytes. In a looping project it also checks whether the closing record
returns the simulated screen to the initial visible image. A nonzero
mismatch is reported as a warning, not silently repaired; the user can
edit the masks and export again.

The binary is a compact, standalone data file. This version does not
specify a 6502 implementation, load address for animation data, page
flipping, video synchronization, audio, or playback speed guarantees.
