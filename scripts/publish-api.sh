#!/bin/sh
# Publish a runtime-only snapshot. No client, media, or upload directories belong on the API host.
set -eu
cd "$(git rev-parse --show-toplevel)"
source_commit=$(git rev-parse HEAD)
tree=$(git ls-tree "$source_commit:backend" package.json package-lock.json src | git mktree)
branch=render-api
if [ -n "$(git ls-remote --heads origin "$branch")" ]; then
	git fetch --no-tags origin "refs/heads/$branch:refs/remotes/origin/$branch"
	parent=$(git rev-parse "refs/remotes/origin/$branch")
	if [ "$tree" = "$(git rev-parse "$parent^{tree}")" ]; then
		echo "Backend already published"
		exit 0
	fi
	set -- -p "$parent"
else
	set --
fi
release=$(git commit-tree "$tree" "$@" -m "Deploy Soundlane API from $source_commit")
git push origin "$release:refs/heads/$branch"
