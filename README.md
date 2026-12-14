# Jisr

**A free bridge from Photoshop and Illustrator to After Effects.**

Jisr is a small panel for Photoshop and Illustrator. Pick your layers, press a button, and they land in your open After Effects project, ready to animate.

Made by [JKey Motion](https://jkeymotion.com). Free and open source.

## What it does

**In Photoshop**
- **Push Layers**: send the selected layers to After Effects as separate layers.
- **Send as PSD**: send the document as a PSD and import it as a composition.
- **Send Artboard**: send an artboard to After Effects as its own composition.

**In Illustrator**
- **Push**: send the selected artwork to After Effects as layers.
- **Send as AI**: send the document as an AI file and import it.
- **Push as Image**: send the selection as an image layer.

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
