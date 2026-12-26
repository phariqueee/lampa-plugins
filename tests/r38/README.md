# R38 source and verification

Run `node tests/r38/test-rebuild.cjs` and `node tests/r38/test-settings-order.cjs` from the repository. The rebuild checks exact intermediate and final SHA256, ES5 token proof and both release JS copies.

The optional browser chooser fixture uses synthetic native Lampa UI and pinned upstream sources from https://github.com/yumata/lampa-source/tree/478af7498abdb7c97f9a9430798216fbf284a9ad . Native source and jQuery are not vendored here; use your authorized local copy of that revision, place the named source files under tests/r38/upstream as read by run-chooser-browser.cjs, set CHROME_BIN if needed, then run `node tests/r38/run-chooser-browser.cjs`. It tests only synthetic files on local loopback; no actual playback. Reference test details and observed results are in the release changelog.
