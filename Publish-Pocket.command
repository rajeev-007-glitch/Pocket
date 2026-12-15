#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
tag=v0.7.0-preview.3
file=Pocket-0.7.0-preview.3.apk
dir="releases/$tag"
repo=rajeev-007-glitch/Pocket
rev=$(git rev-parse "$tag^{commit}")
[[ "$(git remote get-url origin)" == "https://github.com/$repo.git" ]] || { echo "Check the GitHub origin."; exit 1; }
git diff --exit-code "$rev" -- "$dir/NOTES.md" "$dir/SHA256SUMS"
(cd "$dir" && shasum -a 256 -c SHA256SUMS)
gh api "repos/$repo" --jq .full_name
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push --atomic origin "$rev:refs/heads/main" "refs/tags/$tag:refs/tags/$tag"
if ! gh release view "$tag" -R "$repo" >/dev/null 2>&1; then
  gh release create "$tag" "$dir/$file" "$dir/SHA256SUMS" -R "$repo" --verify-tag --prerelease --title 'Pocket 0.7.0 preview 3 · Transaction editor and Liquid Glass' --notes-file "$dir/NOTES.md"
fi
if [[ "$(gh release view "$tag" -R "$repo" --json isDraft --jq .isDraft)" == true ]]; then
  gh release upload "$tag" "$dir/$file" "$dir/SHA256SUMS" -R "$repo" --clobber
  gh release edit "$tag" -R "$repo" --draft=false --prerelease
fi
actual=$(gh release download "$tag" -R "$repo" --pattern "$file" --output - | shasum -a 256 | awk '{print $1}')
[[ "$actual" == "$(awk '{print $1}' "$dir/SHA256SUMS")" ]] || { echo 'Release checksum mismatch'; exit 1; }
gh release view "$tag" -R "$repo" --json url,isDraft,isPrerelease
