#!/bin/bash
set -euo pipefail
mkdir -p /out
trap 'code=$?; for metric in memory.peak memory.events cpu.stat cpu.max memory.max; do if [ -r "/sys/fs/cgroup/$metric" ]; then cat "/sys/fs/cgroup/$metric" > "/out/$metric"; fi; done; exit "$code"' EXIT
cd /src/android
# Un solo worker Gradle, Kotlin en el mismo proceso y heap/JVM acotados.
./gradlew :app:assembleRelease --no-daemon --max-workers=1 --no-parallel --build-cache \
  '-Dorg.gradle.jvmargs=-Xmx1024m -XX:MaxMetaspaceSize=384m -XX:ActiveProcessorCount=2 -Dfile.encoding=UTF-8' \
  -Pkotlin.compiler.execution.strategy=in-process \
  "-PreactNativeArchitectures=${ANDROID_ABIS:-arm64-v8a}"
mkdir -p /out
cp app/build/outputs/apk/release/app-release.apk /out/greenalert.apk
"$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --print-certs /out/greenalert.apk > /out/firma.txt
"$ANDROID_HOME/build-tools/37.0.0/aapt" dump badging /out/greenalert.apk > /out/contenido.txt
unzip -l /out/greenalert.apk >> /out/contenido.txt
grep -q 'assets/index.android.bundle' /out/contenido.txt
sha256sum /out/greenalert.apk > /out/greenalert.apk.sha256
