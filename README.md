# Capsule+ Flasher

Web flasher and codeplug editor for **Capsule+**, tactical HUD firmware for the Baofeng DM-32UV.

**Site:** <https://w5adh.github.io/capsule-plus-flasher/>

Everything runs in the browser. Your radio, backups and files never leave your computer.

## Requirements

- **Chrome or Edge on a desktop computer.** The flasher uses Web Serial, which Firefox and Safari lack.
- The DM-32UV's programming cable.
- The site must be served over `https://` or from `localhost`.

**Always keep the backup the flasher offers before installing.** Capsule+ is in development: use it at your own
risk, on frequencies you are licensed for.

## Where the firmware comes from

The flasher serves the images in `firmware/dm32/`, listed in `data/releases.json`. The **Sync firmware** workflow
(`.github/workflows/sync-firmware.yml`) checks the latest `CapsulePlus_v<version>` release of
[w5adh/capsule-plus](https://github.com/w5adh/capsule-plus) every 30 minutes and installs it. A release needs
`SHA256SUMS` and `capsule-plus-dm32-<version>.bin` / `.json`, as capsule-plus's `tools/build.py` makes them.
Run it by hand from **Actions → Sync firmware → Run workflow**.

To install a release by hand instead:

```sh
python3 tools/set_firmware.py path/to/capsule-plus-dm32-<version>.json
```

It refuses an image that doesn't match its manifest and checksum, and any image that carries or reaches the AMBE codec.

A build that isn't released yet can still be installed: on the Firmware step, choose **Use my own firmware build** and
select its manifest, then its .bin.

## The AMBE codec

This repository never carries the AMBE+2 codec (proprietary to DVSI). The flasher takes it from the radio's own flash
during the backup, or from the original manufacturer firmware file you pick, and merges it inside the browser. Nothing
is uploaded.

## Hosting

Settings → Pages → Deploy from a branch: `main`, folder `/ (root)`. `.nojekyll` makes Pages serve files as they are.

## Licenses

MIT (`LICENSE`); where everything comes from and the third-party notices are in `NOTICE`.
