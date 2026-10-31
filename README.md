# dprint/check v3.2.0

This is the generated JavaScript Action package for [v3.2.0](https://github.com/kjanat/dprint-check/releases/tag/v3.2.0). It was built from source commit [`e30a168`](https://github.com/kjanat/dprint-check/commit/e30a16865623f32d380b090737dcfa14dcd5a0b0).

## Usage

~~~yaml
- uses: kjanat/dprint-check@v3.2.0
~~~

## Provenance

- Bundle attestation: [view on GitHub](https://github.com/kjanat/dprint-check/attestations/62217012)
- Checksum manifest: [`SHA256SUMS`](https://github.com/kjanat/dprint-check/blob/v3.2.0/SHA256SUMS)
- Immutable release: [v3.2.0](https://github.com/kjanat/dprint-check/releases/tag/v3.2.0)
## Verify

~~~sh
release_dir="$(mktemp -d)"
test "$(gh release view v3.2.0 -R kjanat/dprint-check --json isDraft --jq .isDraft)" = false
test "$(gh api repos/kjanat/dprint-check/commits/v3.2.0 --jq .commit.verification.verified)" = true
mkdir -p "$release_dir/dist"
gh release download v3.2.0 -R kjanat/dprint-check --pattern SHA256SUMS --dir "$release_dir"
gh release download v3.2.0 -R kjanat/dprint-check --pattern main.mjs --dir "$release_dir/dist"
gh release download v3.2.0 -R kjanat/dprint-check --pattern post.mjs --dir "$release_dir/dist"
if command -v sha256sum >/dev/null; then
  (cd "$release_dir" && sha256sum --check SHA256SUMS)
else
  (cd "$release_dir" && shasum -a 256 --check SHA256SUMS)
fi
gh attestation verify "$release_dir/dist/main.mjs" --repo kjanat/dprint-check --source-digest e30a16865623f32d380b090737dcfa14dcd5a0b0
gh attestation verify "$release_dir/dist/post.mjs" --repo kjanat/dprint-check --source-digest e30a16865623f32d380b090737dcfa14dcd5a0b0
~~~