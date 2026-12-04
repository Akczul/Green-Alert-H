// Regresión real: compiler ABI de CMake y subherramienta restat, sin compilar la app.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const image=process.env.APK_TOOLCHAIN_TEST_IMAGE||'greenalert-apk-prepare-local:ff4c84256a7b05b8';
const program=String.raw`set -euo pipefail
probe=$(mktemp -d /tmp/ga-ninja-probe.XXXXXX)
printf 'cmake_minimum_required(VERSION 3.22)\nproject(Probe CXX)\nadd_executable(probe main.cpp)\n' > "$probe/CMakeLists.txt"
printf 'int main(){return 0;}\n' > "$probe/main.cpp"
/opt/android-sdk/cmake/3.22.1/bin/cmake -S "$probe" -B "$probe/build" -G Ninja \
 -DCMAKE_MAKE_PROGRAM=/opt/android-sdk/cmake/3.22.1/bin/ninja \
 -DCMAKE_TOOLCHAIN_FILE=/opt/android-sdk/ndk/27.1.12297006/build/cmake/android.toolchain.cmake \
 -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-24
/opt/android-sdk/cmake/3.22.1/bin/ninja -C "$probe/build" -j99
/opt/android-sdk/cmake/3.22.1/bin/ninja -C "$probe/build" -t restat build.ninja
echo 'CMAKE_NINJA_REGRESION_OK'`;
const result=spawnSync('docker',['run','--rm','--pull','never','--network','none','--cpus','1','--memory','256m','--memory-swap','256m',
  '--mount',`type=bind,source=${path.join(root,'apps/mobile/docker/ninja-limited.sh')},target=/opt/android-sdk/cmake/3.22.1/bin/ninja,readonly`,
  '--entrypoint','bash',image,'-c',program],{cwd:root,stdio:'inherit',windowsHide:true,timeout:120000});
process.exitCode=result.status??1;
