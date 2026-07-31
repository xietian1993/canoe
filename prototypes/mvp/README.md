# Canoe MVP prototype production

This directory is the canonical delivery location for the MVP high-fidelity prototype boards and their contact sheet. The inventory, per-screen purpose, copy requirements, and production status are maintained in [prototype-manifest.md](prototype-manifest.md).

## Generation workflow

For every artifact in the manifest:

1. Generate the image with the built-in image-generation tool.
2. Inspect the generated image at full resolution.
3. Verify every required Chinese label at full resolution. Reject and regenerate the image if any required Chinese label is garbled, incorrect, or unreadable.
4. Copy the approved image to its exact canonical path in this directory.
5. Check the image against both the approved product specification and the approved visual anchor before marking its manifest status as complete.

Do not add, rename, or substitute prototype artifacts outside the manifest without updating the inventory first.
