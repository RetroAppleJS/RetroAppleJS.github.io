# Apple II+ emulator, assembler & debugger in JavaScript 

<a href="https://retroapplejs.github.io"><img src="/res/appleIIplus_bck_650_v3.png?raw=true" width=30% align="left" href="https://retroapplejs.github.io" /></a>

Unlike other emulation engines, **RetroAppleJS** wraps a complete AppleII+ IDE toolchain featuring an emulator, assembler and debugger bundled in one client-side JavaScript web application. Yes indeed, this project **runs as-is, locally on any browser, no server required**.

Back in 1980, a few young curious minds like me were passionate about coding on the Apple II+.  Machine coding was likey the only way to get something done gracefully on its CPU called **6502**, a low-cost ($25) & low-spec chip originally designed for calculators.  Several [sources](/docs/CREDITS.md) made this project possible, serving as a tribute to the pioneers of home computing.  Even for those unfamiliar with the Apple II, it is still today a great platform to understand the foundations of computer hardware, operating systems, firmware, expansion architecture, and low-level software development.  Enjoy the elegance of 8-bit computing, clever math tricks, and one of the few machine code instruction sets simple enough to code by hand.

## Install & Run
  
- **install:** No install required.  Just __download__ the entire repo (unzipping the .zip file) locally and __run__ index.html on any JavaScript capable browser, or run directly in github.io just here below:
- **w/o install:**  ==> [Run last version directly](https://retroapplejs.github.io)
- **portable:**  ==> [Run as one file](https://retroapplejs.github.io/dist/RetroAppleJS.html)
- **floppy bootable** ==> [Run last version (incl. DOS3.3 bootdisk) directly](https://retroapplejs.github.io/index.html?D1_DIR=Apple%20DOS%203.3.dsk&boot=true)  (booting takes avg. ~90s)
- **harddisk bootable** ==> [Run last version (incl. ProDOS and modified ROM for LIRON autoboot) directly](https://retroapplejs.github.io/index.html?sys=A2P&sys_rom=A2P_RL&slots=3:VIDEX,5:DISKII,6:LIRON&HD20_SLOT=6&HD20_UNIT=1&HD20_DIR=disks/ProDos/BLANK_HD20.po.gz)

## Getting started

1) Inside the assembler, tap the **'Assemble'** button
2) Tap the **'send byte code to emulator'** button
3) Inside the emulator (boot a disk or hit the reset button), tap the **'paste'** button
4) Type **6000G** to run the code at address 6000h, that's it !

<a href=https://retroapplejs.github.io/index.html#tab2><img src="/res/Start_Step12.png?raw=true" width=100% /></a>

<br>
Other assembler listings can be found here: (https://github.com/RetroAppleJS/RetroAppleJS.github.io/tree/main/asm), feel free to copy any of those in the left pane of the assembler and proceed the same way as described here above.

## Vintage Lab

<a href=https://retroapplejs.github.io/tools/TOOLS_CATALOG.html><img src="/res/VintageLab256.png?raw=true" width=100% /></a>

Explore our [vintage computing laboratory](https://retroapplejs.github.io/tools/TOOLS_CATALOG.html), an exciting hub where all the components of the emulator are thoroughly tested and refined before being transformed into the retro-inspired recipes. Each of these components is a distinct project, meticulously crafted to allow you to delve into the complexities of our vast codebase in a fun and engaging way. Here, you can watch as we use a variety of techniques, including boiling, baking, smoking, and aging, to ensure that every component is primed and ready for use. Whether you're a developer looking to explore new codebases or a tech enthusiast interested in the history of computing, 

## Module overview

### Emulator

Run Apple II+ software, boot disk images, paste BASIC or assembly listings, and configure expansion cards and attached devices. The emulator includes JavaScript and WebAssembly CPU options, several video renderers, and a live system step debugger.

### Assembler

Edit and assemble 6502 source code, inspect the listing and symbols, and send the result directly to the emulator or debugger. Source conversion tools and supported directives help reuse vintage listings.

### Debugger

Step through 6502 code and inspect the disassembly, CPU trace, registers, flags, and memory. Import assembler symbols or emulator memory captures, and save or reload a debugging session as a `.DEB` file.

## User manuals

[EMULATOR.md](https://github.com/RetroAppleJS/RetroAppleJS.github.io/blob/main/docs/EMULATOR.md)  
[ASSEMBLER.md](https://github.com/RetroAppleJS/RetroAppleJS.github.io/blob/main/docs/ASSEMBLER.md)
[DEBUGGER.md](https://github.com/RetroAppleJS/RetroAppleJS.github.io/blob/main/docs/DEBUGGER.md)     
[6502.md](https://github.com/RetroAppleJS/RetroAppleJS.github.io/blob/main/docs/6502.md)
[PERIPHERALS.md](https://github.com/RetroAppleJS/RetroAppleJS.github.io/blob/main/docs/PERIPHERALS.md)  
[TOOLS.md](https://github.com/RetroAppleJS/RetroAppleJS.github.io/blob/main/docs/TOOLS.md)  

Note that the markdown files here above must be compiled by a tool called [Docs_updater.html](https://retroapplejs.github.io/tools/ConfigFile_updater.html), into a JavaScript file included in the main application, called _COM_CONFIG.js_ located [here](/res/COM_CONFIG.js). In short, do not manually update this JavaScript file.

## Feature wish-list

Completed items remain checked; unchecked items are planned or still need further development.

- [x] EMULATOR: Experimental DITHER2 color HGR capture
- [x] EMULATOR: KATAKANA apple][ J-plus keyboard & font logic
- [x] EMULATOR: Pasteboard macro scripting with keyboard/paddle/mouse recording, playback, and conditional stops
- [x] EMULATOR: Switch between US and Japanese Apple II keyboard layouts
- [x] EMULATOR: Mockingboard sound emulation
- [x] EMULATOR: Extend Mockingboard with voice emulation
- [x] EMULATOR: Add memory expansion peripherals to complete compatibility (MS16K, SATURN, LEGEND, RAMFAC)
- [x] EMULATOR: Extended URL instant configuration options
- [x] EMULATOR: LIRON HD20 & UNIDISK - lossless pako track-by-track compression/decompression (see [implementation and RAM limits](docs/LIRON_TRACK_COMPRESSION.md))
- [x] EMULATOR: HGR/HGR2/GR screen capture (.bin / .png / .animgif with timer or variable interval stopframe)
- [x] EMULATOR: VIDEO vaporlock compatibility (detect and display vertical blank)
- [x] EMULATOR: Peripherals optionally expose a generic scriptable port facade together with a machine-readable API contract. EMU_PORT_SCRIPT consumes that interface and provides a reusable JavaScript scripting console. Serial Pro should be the first peripheral using it.
- [x] EMULATOR: SYSTEM selector for all implemented APPLE II models, with OS ROM or character ROM picker
- [x] ASSEMBLER - disassembler tool
- [x] RETRO LAB: Real-time camera processing and a configurable [ConvertHGR tool](tools/ConvertHGR.html)
- [x] RETRO LAB: HGR paint tool (https://hgrtool.art/imgedit.html)
- [x] RETRO LAB: HGR anim studio
- [ ] Disassemble all available peripheral ROMs
- [ ] DOCUMENTATION: Expand the documentation and examples in [asm](asm/)
- [ ] TOOLS: Integrate number-base conversion, binary-file conversion, and pasteboard byte-stream generation into a common popup tool

## Contribute

This project is built with HTML/JavaScript, CSS, Markdown documentation, and 6502 assembly source code. Contributions in any of these fields are welcome. Read the [contribution guide](CONTRIBUTING.md) and [coding style guide](docs/CODING_STYLE.md), and use the wish-list and latest developments to find areas where you can help.

### Latest developments

#### Apple II peripherals emulation

<img src="/res/appleIIplus_motherboard_p1_650.png?raw=true" width=40% align="right" />

Expansion cards can be mounted or ejected through the slot configuration interface. Cards own their memory-mapped I/O and ROM behaviour; attached devices provide functions such as video output, serial terminals, disk storage, and camera input through named ports.

The current implementations include:

| Peripheral | Current scope |
| --- | --- |
| Disk II | Floppy controller emulation, disk image loading/saving, and configurable drive arrangements, including DuoDisk |
| 16K Language Card | Microsoft-compatible bank-switched RAM expansion in slot 0 |
| Videx VideoTerm | 80-column display, resident firmware, character ROMs, and a separate video output device |
| ThunderClock Plus | Real-time clock, interrupt generation, and emulated BSR/X-10 output |
| Serial Pro | Serial interface and real-time clock from Applied Engineering, with an attached browser terminal and an optional GPT serial peer [demo](https://retroapplejs.github.io/index.html?sys=A2P&slots=2:SPC,6:DISKII&pscriptMode=state&pscript=eJx9U1Fv2jAQfu-vcDNNcrTIhdLRCZSiDniI2ooIxtM0VW58IV6NHdnOEKL574sTSOlKl5dYd9939_m7c6KksYhLbjkVC0sthN6TUtYbniV1yrjYD74GVdgHE_Y71fcmZ8LdGUKOM6BmKxOEdzTPBQQOowSUfnjjEAg1JK7COn-Zi8KQbDN7-o19wtWwxvAUc0WMUNb87P0akRw0zzPQVIwIZyMSj2eT6XkYeot47PnIZlptkIQNmmqtNPYWFZ6KWCu05sZwuaruhuL5p0vPf9_g-n8NJtHiLopO9Zhw84yi6J8O_UOH5po5tVnosQpqLpaWC263F4vpPLq9f4zns8fx_Wx8R5h59o5JNTykG8otqk0iLkIEN3aWpoJLwP3Xe9RoYtQaMAtvGKlbhqH7-X5jOULviynKDsV2zodBP2Ca_4FBN3DUct-gBGHgUKWRp8Hk1QH2ClOwSYadMcv5PXbcQKiEWq4kyTSk_r5SLfb8QCbq-SNPmdpIJw-llAtgA-R9aVlu1wrTVmwEPW3d_tUKuLTfbrWmW9yIa4nUBb8XaQoav1FUk4kAubJZNfDuVa_X77y8nE8flo9rVUjrNEVruoIGGlwH3qTrBY2_H1yhJu71HxaibAamSOVJJSt7cBhgcbt5y2hE8B58PC-TVAhLMs7gVDrJC2LALnIAhq86nT3E6u2p4WtwbxS3Dhzn3BF3v3baGmXKJRXiZKE3bbuvlHaPq0dfbdnq-DG6FzhE43jp5mKVBoasQhX588EkDbbQEu2YkjCwuoDSxcuzcvgXQQp87w&utm_source=chatgpt.com)  |
| AppleMouse II Interface | Original slot ROM with PIA command/handshake emulation and host mouse input |
| LIRON / Apple 3.5 Disk Interface | SmartPort transport with attached UniDisk 3.5 and HD20 block-storage devices [demo](https://retroapplejs.github.io/index.html?sys=A2P&sys_rom=A2P_RL&slots=3:VIDEX,5:DISKII,6:LIRON&HD20_SLOT=6&HD20_UNIT=1&HD20_DIR=disks/ProDos/BLANK_HD20.po.gz) |
| Mockingboard | Iconic sound card from Sweet Micro Systems [demo](https://retroapplejs.github.io/index.html?sys=A2P&slots=4:MOCK,6:DISKII&pscriptMode=state&pscript=eNqNU11v2jAUfedXXDJVcrTIhX7QCdShFSotqhBoLU_TNJn4hniEOLKdIkT577MTSgMd2_wSxz4-5_je40hm2oDIhBEsfTTMINyCt5RFZrxeIyp3tVt-EkuUhRlpu99p2fG6mzOTuDNc6IU-nxqRCrM-X8poIbL5TDLF25TrxSGbY9k0wI5SqgtMr7MIyIbleYoBOKhMcevD7ecd0I2KQUh7ugRe5GmhabIaz34RnwrZ2yNFDERIqlNp9PfrH32aoxJ5goqlfSp4n04G4-E9NG-t89F48OD5-6NumETJFWS4gnulpCLeqHYfWAqt7Y8tG0y-fbjy_BO6N3_XHYaPD2H4L-WhrSuE4ZFopy5alUXGcSoy1z-2YsJUFaKuLTQV2oyrbdI5crs7RrVcIuGu3pxWPbUe3cT3ax1w4z29ZPyVfuOu3u0EwJV4xm47KDm2NdEtYKrxiLO6gkKd28nbHWI0UUJKF70DvHPefIVTufBPFO7r09MEPPi4p6Yuf4U-oqvkZ-sqmY5kKjLz6YtSbE0qK3sC5hbvijhGRfw_2CpZaIrZ3BbRNbp9dXnZacHLCzTvR9OfZeKduXDJ5ljBA7gJbCDaXrAr-QHr6VyUXBAzkSKvJ2L71mJJFcbWfDJyWOSTfSCnYZ-S2iGFplAZeDMp3eMveYLy41b-943W06Ejq2VoIjjWheqQKC-oRvOYI3Jy1WqdgCl0HshR6K28Dd-ceHd20z0OZsBynEEsFVxcg0aL4to7Qeqm5OK6dVL1wFz7AHYgP5hMXT6MVMjBSLDQM-99ZTdcZtg1qsDtrryNbe830PGgVw&utm_source=chatgpt.com) |
| SID chip | Imaginary sound card with SID synthesiser chip [demo](https://retroapplejs.github.io/index.html?pscript=eNqFVV1z4jYUfc-vUNwZRt44BpJtNjHjzRAgW89CYYA8tJuUUSwRVIzkkeQklPLfey3bYdkkW2ZgbN2jc8_9pF5Hk6iL8Gj8y0fXy599qpf2_QzeKZuTLDGIcp0mZI1WkjIPjZQURnaHE3sBHaHfvozb_kEshTaIC244SSaGGBY6KhOOp_PnKV8xmZmBDpvnDfi0Srw16nADyIDotYjxhqRpwgKydcPPmwOESl4Z2vOTNMm0v3ga3v-NXZ_L1gtiJTNhQiy8ZXmxMuiQS18n0uhv4q5lDXyOtZ8yxdMFUyS59Dm99EedYbcXhuHSVcxkSrwJrdUOgS0T1hsWrmsWSj6hnlJSYQfy5hxhcdx0jxwk4zhLOaOO2_pOTWrVxESMXjg7kE_CBVMau9-Wd57MIYWDWef6y2w06Q-nuSH1hPui6lD6KWRhT8AS3NqLaE54snMNOBYbn2jNHwTWHiiIxFx6m11gQUG3rRzAq5KPXHP5nVJcgLze4Gam19qw1eyBGeyWlwqrrxhUVZlLH9vzbf5ThPOr50DLgKri9ZPndKPJ1ygqdNahG6EDIB7B_2FoAiVDAyLIA1OICIp2YvNcGiUTjcjcgFXHYDGMFm60f2AzZNYpk_M8FMXmIGoxyK2M7uK5iaDezjwTsYE4HbcK_X18ERJLNNtUhSjdUBlnKybMITBmAkYHKkqdWq069yFTvYTlj1friGJnF87MdqfjFv6tAnsyZsCjII-vsV6F2dWrFN1ljzxmUymTe_nMNNzecBo41B5rpyjwFr7kiXCDiB-nma-ZmaSMUfyx0bCAygijv_QTSehwPk8gIrzJvQZnHlX8kQVNLyVmAewA0_V2Rrmsl1uk9FQRKXYvpcF7Z4Y9Gz9_vpZqzAhd4w003So1QR1fBn_9eyvcW_3hru6ZYnsEF_nqKHiLaYpXNLRrA6a8HPqfkFc0ZzuaH_B5LbE-cm6V85a5pOsqGFf8E8D7_ra7-EE7dq76w3bXbtDZqN_-o_AKTVWxrthKqjVkj1B8evLp7MKFjm2eNNw3tuGT4oYVKO_83G3ZgepF6Pgz6vSjt_wOxrNh9OfQz_077o_Sxje_5xveCjt9bbYM1_329Piq1576xWC_11fNvb6yBLX_DbjxfHHa67kwUc39PZv_7-T_SPckXu6tutfFdDrtfh_lSTmvilqsd7ShUrDAqIxBUbbw_Q8wxkIB&pscriptMode=state)|
| Dithertizer II (`DITHER`) | Monochrome camera capture compatible with the original DSCAN 4.2 driver |
| Color capture extension (`DITHER2`) | Experimental ConvertHGR-based capture that preserves HGR color-phase bits [demo](https://retroapplejs.github.io/index.html?sys=A2P&slots=6:DISKII,7:DITHER2&pscriptMode=state&pscript=eNqNVF1v2jAUfedXuJkmORpyoO1oBeqqDrqVaRWID2lvlUluwJ1jR7ZTxmj---wkoEC7bn7B2Oeee33OvQml0AYxwQyjfGqoAXSFvERmwgyY_un1GmGB0O5qxhKQmbnXFtNp2bW7TalZubjIhujg65cfwYCZFSjDfoNCwyEaKPYEikQFYyPORGiYFEgDh9D0aQKKYh9tG8iukpJJS0jTlMNpyjNNVuvR4hH7hMlegWIxwkyS6ffR7FTam0v_mrDomoz7o8EtOrmy1QyGs7vbyannFwFumZWSayRgjW6VkgrvIChhWjOxtEKg8eTdhedXSSRRECvQq3unCERjUCy1D6N8Prwm-AVsAE8shJmUfCF_gcZbFnW9qDjUXhNFENOMmwfNpele5DY8b9QFdsKWIuwd6CKqNyJEeFuI0SzkkRxyH119qsBuHUrZ2587nTBdU2ZKNYnziHCmzSiOOROAO75PtEwAR44xIqWZVkC38f1aDrdeUkka7ai2xcM69qHO7267WXDktXJyBFzDEWepgNUvtRvXgGWSGEy4wt7KmFR3g0DRNVnatsoWmQZlYwwIQ0KZBBMwSt64kr5ND_5UeNs0QUKZCDz0oaiI6JQzg73A80lCUwwilBHMJ8O-TGwNltcnj5KJAlGrfifoya5WIn_6r3SV1QXdzWZj5BLusc7iTB_RlW9fbErzHcmcCXN5oxTdVL7tCag7_JzFMSj8WlkFC-EgltZBNwLt87OzTgs9P6OT2_v5w76phgldQglvooumHZW216z8PmB9fWjc8wouFFPGIfLqBu93CkymBPIWUhqvBOTN4sed_G9f1_tNh3b6DFmxCOotXoeEaUY0mGkKEOHzVqsGM2rzRi8rcFXhI1X_NlXH0W6L2x9bBwlzFDNBOX8r7UG97cPwf852JZkdwSX2-uM5sgTve8UXDIUF2ppAow0yEoGgCwutW1UZtI1sx3eNyiCvXGrkvT8XNNEK&utm_source=chatgpt.com) |

The Videx implementation targets **VideoTerm**; UltraTerm is not currently implemented. The HD20 device is presented through the emulated SmartPort bus. Mockingboard currently has a placeholder implementation, while Saturn RAM and Super Serial Card are not enabled in the main application.

Recent work has expanded the distinction between cards, attached devices, and their ports. Disk II and SmartPort devices now have topology-aware controls and media displays. Videx video output and Serial Pro terminal connections use the same device framework.

Camera capture also follows this model: ejecting either Dithertizer card detaches its camera device and releases the host camera stream. For the historical `DITHER` card, JavaScript and WASM supply the same luminance signal; **DSCAN performs the four threshold captures and Bayer dithering**. The separate `DITHER2` extension converts camera frames to color HGR through selectable JavaScript/WASM backends and captures an embedded HGR sample when the camera is off.

Contributions remain welcome for missing peripherals, ROM references, hardware behaviour, and compatibility testing with original Apple II software. See the [peripheral architecture](docs/PERIPHERALS_DEV.md), [Dithertizer guide](docs/DITHERTIZER.md), and [color capture notes](docs/DITHER2_COLOR_CAPTURE.md).

#### Assembler and debugger integration

Assembler output now carries symbols into the debugger, making listings and traces easier to follow. Debugger sessions can be saved and reloaded, and emulator memory captures can be inspected with matching symbol tables. See the [debugger manual](docs/DEBUGGER.md) and [system step-trace manual](docs/STEP_TRACE_MANUAL.md).
