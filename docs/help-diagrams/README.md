# Interactive Help diagrams

The three `.scene` files are the editable Sketchy sources. Their generated JSON layouts and the single offline viewer are checked in so deployments can serve the diagrams without a network connection to Sketchy.

To regenerate after editing a scene, install the pinned generator into a scratch directory and run the script from the project root.

```sh
npm install --prefix /tmp/help-sketchy --ignore-scripts --omit=optional @ddkbs/sketchy@0.2.0
node scripts/generate-help-diagrams.mjs /tmp/help-sketchy/node_modules/@ddkbs/sketchy
```

The viewer is copied from the [Sketchy](https://github.com/ddkbs/sketchy) npm release. Its [MIT license](SKETCHY-LICENSE), [third-party notices](SKETCHY-THIRD-PARTY-NOTICES.md), and the licenses for [Rough.js](SKETCHY-ROUGHJS-LICENSE) and the [Kalam font](SKETCHY-KALAM-OFL) are included alongside it.

When upgrading Sketchy, update the script hash in the Help diagram route to match the new viewer.
