# Jisr

**A free bridge from Photoshop and Illustrator to After Effects.**

Jisr is a small panel for Photoshop and Illustrator. Pick your layers, press a button, and they land in your open After Effects project, ready to animate.

Made by [JKey Motion](https://jkeymotion.com). Free and open source.

## What it does

**In Photoshop**
- **Push Layers**: send the selected layers to After Effects, with text and shapes still editable.
- **Push as Image**: send your selection as one image.
- **Send as PSD**: send the whole file and import it as a comp.
- **Artboard as Comp**: send an artboard as a comp, with groups as nested comps.
- **Send Artboard**: send an artboard as one image.

**In Illustrator**
- **Push**: send the selected artwork, with text and shapes still editable.
- **Push Separated**: send each object on its own layer.
- **Push as Image**: send your selection as one image.
- **Push Images Separated**: send each object as its own image.
- **Send as AI**: send the file as vectors that stay sharp at any size.
- **Send Artboard**: send an artboard as a PNG, for reference.

## Download

Get the latest version from the [Releases page](../../releases/latest), or from [jkeymotion.com](https://jkeymotion.com/tools/jisr/).

The download is one `Jisr.zxp` file that works on both macOS and Windows.

## Install

1. Download `Jisr.zxp`.
2. Install it with a ZXP installer, such as the free [ZXP Installer by aescripts](https://aescripts.com/learn/zxp-installer/).
3. Restart Photoshop or Illustrator.
4. Open the panel from **Window › Extensions › Jisr**.

Keep After Effects open while you use Jisr. The panel sends your layers to the project that is open there.

## Requirements

- Photoshop or Illustrator CC 2017 or later
- After Effects, open at the same time
- macOS or Windows

## Found a bug or want to help?

Open an [issue](../../issues) to report a problem or suggest an idea. Pull requests with fixes are welcome.

## Project files

- `CSXS/manifest.xml`: the panel's manifest (hosts, version, size)
- `index.html`: the panel's interface
- `jsx/host.jsx`: the scripts that run in Photoshop, Illustrator and After Effects

## License

[MIT](LICENSE) © 2026 JKey Motion
