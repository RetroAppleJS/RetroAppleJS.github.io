/*
 * LIRON / HD20 autoboot — Pasteboard Script (State Machine mode).
 *
 * This deliberately delegates the 20 MiB image preload and modified ROM
 * selection to the emulator's existing startup flow. It reloads the current
 * emulator page once with the required configuration in the query string.
 *
 * The repository currently ships disks/ProDos/BLANK_HD20.po.gz, not .po.
 * Change imagePath to "disks/ProDos/BLANK_HD20.po" only if you have added
 * that uncompressed file to your deployment's disks/ folder.
 *
 * The startup loader now verifies the real SmartPort unit and refreshes the
 * visible filename. On failure it HALTS autoboot and offers Retry / Choose
 * local .po or .po.gz / Continue without image. For file:// launches the
 * automatic request uses GitHub; the file chooser works offline.
 *
 * IMPORTANT: A blank HD20 image may not contain the ProDOS boot files.
 */
const imagePath = "disks/ProDos/BLANK_HD20.po.gz";
const initialState = "configureAndBoot";
const stateTimeoutMs = 30000;
const states = {
    configureAndBoot: ({ data, console }) => {
        if (typeof window === "undefined" || !window.location)
            throw new Error("This script must run in the emulator browser page.");

        const next = new URL(window.location.href);
        const args = next.searchParams;

        // Explicitly remove the live slot-6 peripheral before switching to
        // LIRON. Apple2IO indexes physical PR#6 as slots[7]. This is a true
        // unmount (devices, I/O actions and memory mapping), not a UI change.
        // The new page will rebuild the slot plan and mount LIRON from scratch.
        const io = typeof apple2plus !== "undefined" && apple2plus
            && typeof apple2plus.hwObj === "function"
            ? apple2plus.hwObj()?.io : null;
        const slot = io?.slots?.[7];
        const installed = slot?.peripheral;
        if (installed && installed.id?.PCODE !== "LIRON") {
            const pcode = installed.id?.PCODE || "unknown";
            if (typeof io.unmount !== "function" || io.unmount(7) !== true)
                throw new Error("Cannot unmount " + pcode + " from PR#6.");
            data.unmounted = pcode;
            console.log("Unmounted " + pcode + " from PR#6.");
        }

        // Preserve other explicitly selected peripheral slots, replacing only PR#6.
        const slots = (args.get("slots") || "").split(",")
            .map(s => s.trim())
            .filter(s => s && !/^6\s*:/.test(s));
        slots.push("6:LIRON");
        args.set("slots", slots.join(","));

        // A2P_RL is the Apple II+ monitor patched to recognize LIRON at boot.
        args.set("sys", "A2P");
        for (const key of ["sys_cpu", "sys_speeds", "sys_display",
                           "sys_slotslogphy", "sys_keyfont"])
            args.delete(key); // Previous model-specific choices may be incompatible.
        args.set("sys_rom", "A2P_RL");

        // The startup loader mounts unit 1 before running any 6502 instructions.
        args.set("HD20_SLOT", "6");
        args.set("HD20_UNIT", "1");
        args.set("HD20_DIR", imagePath);
        args.delete("boot"); // A2P_RL handles the card scan automatically.

        data.bootURL = next.toString();
        console.log("Reloading Apple II+ with LIRON PR#6, A2P_RL ROM and", imagePath);
        console.log("The next page verifies HD20 unit 1; on failure it will "+
            "stop autoboot and offer Retry or local-file selection.");
        if (window.location.protocol === "file:")
            console.warn("Local file:// startup image loading may be blocked; use a web-served copy.");

        window.location.assign(data.bootURL);
        return { done: true };
    }
};
