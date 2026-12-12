# Sugarworks falling sand

Open Sugarworks on the farm map and choose **Sand puzzle**. **Full-screen gameplay** expands the workshop to the game viewport. **Exit full screen** restores the management controls while the current board keeps running. Sugarworks remembers the preference in the farm save.

Choose the front container in a column. The conveyor holds five at a time and releases each full container automatically. Undo and Restart reuse the paid batch. The production queue uses the usual ingredient, payment, grade, equipment and stock rules.

A completed board shows the finished artwork while the batch settles. Its receipt records the grade and actual destination quantities when the sugar is delivered. **Next level** prepares the next artwork without charging until **Play a batch**. The eight-artwork rotation starts over after Koi Pond.

New paid jobs save the artwork ID, container selection log and exact simulation tick. Replays restore the board, conveyor, grains in transit and the order of the remaining containers. Older falling-sand jobs retain their original unrestricted queues until finished. An older square-removal job can still migrate onto its original paid batch.

The production level catalogue is generated from the existing library and approved palette using the repository's Sharp install. Regenerate the catalogue and its restricted-queue solution fixtures with `node scripts/sunpatch-sand-progression.mjs`. Keep published level data stable for paid batches that may still be in progress.

```sh
node --test --test-isolation=none tests/sunpatch-sugarworks-sand.test.mjs tests/sunpatch-sugarworks.test.cjs
SUNPATCH_SUGARWORKS=1 SUNPATCH_VIEWPORT=820x1180 node tests/browser/sunpatch-layout.cjs
SUNPATCH_ENGINE=webkit SUNPATCH_SUGARWORKS=1 SUNPATCH_VIEWPORT=1180x820 node tests/browser/sunpatch-layout.cjs
```

The browser runner uses Playwright and the existing farm fixture. Set `SUNPATCH_SUGARWORKS_MANAGED=1` to also check the managed checkpoint bridge.
