#!/bin/bash
set -eu
cd "$(dirname "$0")"
root="$HOME/.cache/plethora-dust"
mkdir -p "$root"
cc -shared -fPIC guard.c -lseccomp -o "$root/guard.so"
sfw uv python install 3.13.15
sfw uv pip install --python 3.13.15 --target "$root/packages" --only-binary :all: -r requirements.txt
ln -sfn "$(dirname "$(dirname "$(uv python find --managed-python 3.13.15)")")" "$root/python"
node sandbox.ts
