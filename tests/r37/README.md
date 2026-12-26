# R37 source and focused verification

Exact final (see root c.js) and physical candidate hashes are verified by verify-ui-diff.cjs. Run `node tests/r37/test-remote.cjs`, `node tests/r37/test-legacy-equivalence.cjs`, `node tests/r37/test-legacy-startup.cjs` and `node tests/r37/verify-ui-diff.cjs`.

For reproducible build in a disposable copy of this folder: install the official TypeScript 5.9.3 package (`npm install --no-save --ignore-scripts typescript@5.9.3`); then `node apply-remote.cjs` and `node build-integrated.cjs pretransform-r37.js candidate-r37.js`. Build checks the SHA256 of the compiler and exact baseline, checks ES5 parse and token equivalence. Generated helpers from TypeScript (Apache-2.0, license reproduced here). No compiler or SDK dependencies are committed. `git diff --no-index baseline-r36.js candidate-r37.js` reproduces the integrated patch. Compare generated SHA256 with published c.js (520374 bytes).
