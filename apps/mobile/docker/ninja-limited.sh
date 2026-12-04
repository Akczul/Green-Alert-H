#!/bin/bash
set -euo pipefail
case "${APK_NATIVE_JOBS:-1}" in 1|2) ;; *) echo 'APK_NATIVE_JOBS debe ser 1 o 2' >&2; exit 64;; esac
# Las opciones globales deben ir ANTES de -t; restat/compdb tienen su propio parser.
# Retirar cualquier -j del llamador evita que este deshaga el cupo del servidor.
args=()
skip=false
for arg in "$@"; do
  if $skip; then skip=false; continue; fi
  case "$arg" in
    -j|--jobs) skip=true ;;
    -j[0-9]*|--jobs=*) ;;
    *) args+=("$arg") ;;
  esac
done
exec "${0}.real" "-j${APK_NATIVE_JOBS:-1}" "${args[@]}"
