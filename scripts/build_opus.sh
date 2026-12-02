#!/usr/bin/env bash
# Builds libopus (third_party/opus, a submodule pinned to v1.5.2) as a static library for the C++
# tests: float build, no SIMD intrinsics, no DNN features (the same choice as the app builds).
#   scripts/build_opus.sh <output dir>     -> <output dir>/libopus.a
# Requires `git submodule update --init third_party/opus`.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
src="$root/third_party/opus"
out="${1:?output dir}"
[ -f "$src/include/opus.h" ] || { echo "third_party/opus is missing: git submodule update --init third_party/opus" >&2; exit 1; }
mkdir -p "$out/obj"
# The file lists of the upstream makefiles (backslash-continued "VAR = \" blocks).
list() {
  awk -v v="$1" '{ sub(/\r$/, "") } $1 == v && $2 == "=" { on = 1; next } on { print; if ($0 !~ /\\$/) on = 0 }' "$src/$2" |
    tr -d '\\' | tr ' \t' '\n\n' | grep '\.c$' || true
}
files="$(list CELT_SOURCES celt_sources.mk; list SILK_SOURCES silk_sources.mk; list SILK_SOURCES_FLOAT silk_sources.mk;
         list OPUS_SOURCES opus_sources.mk; list OPUS_SOURCES_FLOAT opus_sources.mk)"
flags=(-O2 -fPIC -DOPUS_BUILD -DUSE_ALLOCA -DHAVE_LRINTF -DHAVE_LRINT '-DPACKAGE_VERSION="1.5.2"'
       -I"$src/include" -I"$src/celt" -I"$src/silk" -I"$src/silk/float" -I"$src/src" -I"$src/dnn")
objects=()
for f in $files; do
  o="$out/obj/$(echo "$f" | tr '/' '_').o"
  ${CC:-gcc} "${flags[@]}" -c "$src/$f" -o "$o"
  objects+=("$o")
done
rm -f "$out/libopus.a"
ar rcs "$out/libopus.a" "${objects[@]}"
echo "$out/libopus.a (${#objects[@]} files)"
