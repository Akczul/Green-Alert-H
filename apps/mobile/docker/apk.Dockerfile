# syntax=docker/dockerfile:1.7
# Compilación reproducible de la APK de evaluación en Linux.
# Evita el límite Win32 de 260 caracteres que bloqueó Ninja/CMake en Windows
# (ver docs/compilacion-android-local.md). Solo produce el artefacto; no publica nada.
#
# Usar npm run apk:docker: prepara esta imagen y ejecuta Gradle/CMake mediante
# docker run con memoria/CPU/PID acotados. No hay un RUN nativo ilimitado en BuildKit.
FROM node:24.11.1-bookworm AS prepare

ARG CMDLINE_TOOLS_BUILD=15859902
ARG CMDLINE_TOOLS_SHA256
ENV ANDROID_HOME=/opt/android-sdk \
    JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 \
    GRADLE_USER_HOME=/gradle \
    CI=1
ENV PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH

RUN apt-get update \
 && apt-get install -y --no-install-recommends openjdk-17-jdk-headless unzip \
 && rm -rf /var/lib/apt/lists/*

# Herramientas oficiales de Google con hash comprobado.
RUN curl -fsSLo /tmp/clt.zip "https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS_BUILD}_latest.zip" \
 && echo "${CMDLINE_TOOLS_SHA256}  /tmp/clt.zip" | sha256sum -c - \
 && mkdir -p "$ANDROID_HOME/cmdline-tools" \
 && unzip -q /tmp/clt.zip -d /tmp/clt \
 && mv /tmp/clt/cmdline-tools "$ANDROID_HOME/cmdline-tools/latest" \
 && rm -rf /tmp/clt /tmp/clt.zip

# Mismos paquetes SDK documentados para Expo SDK 58 / React Native 0.88.
RUN yes | sdkmanager --licenses > /dev/null \
 && sdkmanager 'platform-tools' 'platforms;android-37.0' 'build-tools;37.0.0' 'ndk;27.1.12297006' 'cmake;3.22.1' > /dev/null

# Build-Tools 36 lo exige el plugin Android de React Native; preinstalado para no descargarlo en pleno Gradle.
RUN sdkmanager 'build-tools;36.0.0' > /dev/null

WORKDIR /src
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

COPY . .

# La URL de compilación es solo el valor inicial: la app permite elegir el servidor al iniciar sesión.
ARG EXPO_PUBLIC_API_URL
ARG EXPO_PUBLIC_ALLOW_HTTP=false
ARG GREENALERT_LOCAL_TLS_TRUST=false
ARG ANDROID_ABIS=arm64-v8a
ENV EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL} \
    EXPO_PUBLIC_ALLOW_HTTP=${EXPO_PUBLIC_ALLOW_HTTP} \
    GREENALERT_LOCAL_TLS_TRUST=${GREENALERT_LOCAL_TLS_TRUST}
RUN test -n "$EXPO_PUBLIC_API_URL" || (echo "Define EXPO_PUBLIC_API_URL" >&2; exit 1)
RUN npx expo prebuild --platform android --no-install

# Instalar el límite después de npm/prebuild conserva esas capas al ajustar el wrapper.
RUN mv "$ANDROID_HOME/cmake/3.22.1/bin/ninja" "$ANDROID_HOME/cmake/3.22.1/bin/ninja.real" \
 && cp /src/docker/ninja-limited.sh "$ANDROID_HOME/cmake/3.22.1/bin/ninja" \
 && chmod 755 "$ANDROID_HOME/cmake/3.22.1/bin/ninja" \
 && "$ANDROID_HOME/cmake/3.22.1/bin/ninja" --version \
 && "$ANDROID_HOME/cmake/3.22.1/bin/ninja" -t list > /dev/null

# La compilación nativa se ejecuta con docker run y límites cgroup en el driver.
# No usar un RUN BuildKit sin límites de memoria para alojar Gradle/CMake.
ENTRYPOINT ["/bin/bash", "/src/docker/compile-apk.sh"]
