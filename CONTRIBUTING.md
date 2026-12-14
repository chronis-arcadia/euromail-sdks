# Contributing to EuroMail SDKs

Choose the SDK you want to work on. Both test suites run without a EuroMail account or API key. Start each command block at the repository root.

## JavaScript and TypeScript

Use Node.js 20.3 or newer and npm.

```sh
cd javascript
npm ci
npm test
node cli.mjs help
npm pack
```

The TypeScript source lives in `javascript/src`. The build produces ES modules and type declarations under `javascript/dist`. Tests use an injected fetch implementation. Check the tarball contents when adding files to the public package.

## Python

Use Python 3.10 or newer in an activated virtual environment.

```sh
cd python
python -m unittest discover -s tests -v
python -m pip install build twine
python -m build
python -m twine check --strict dist/*
```

Source lives in `python/euromail_sdk`. Keep both the synchronous and asynchronous interfaces covered when changing client behavior.

## Propose a change

- Include a focused test for any behavior change. Use example addresses and local fixtures.
- Update the relevant SDK guide and runnable examples if the public interface changes.
- Keep generated archives and local configuration out of Git.
- For a [bug report](https://github.com/chronis-arcadia/euromail-sdks/issues), include the package version, runtime version and a minimal example. Remove keys, message contents, recipient addresses and webhook signatures.

The two SDKs have independent versions. Local packaging commands produce archives only. Maintainers can follow the [release guide](RELEASING.md) to check the three archives and publish selected versions manually.
