#!/usr/bin/env bash
set -euo pipefail

# Workers Builds uses Ubuntu 24.04 without root access.
# Give Chromium its missing runtime libraries without modifying the build image.
qa=$(mktemp -d)
trap 'rm -rf -- "$qa"' EXIT
mkdir -p "$qa/lists/partial" "$qa/packages" "$qa/runtime"
cat > "$qa/sources.list" <<'APT'
deb https://archive.ubuntu.com/ubuntu noble main universe
deb https://archive.ubuntu.com/ubuntu noble-updates main universe
deb https://security.ubuntu.com/ubuntu noble-security main universe
APT

apt_options=(
  -o "Dir::Etc::sourcelist=$qa/sources.list"
  -o "Dir::Etc::sourceparts=-"
  -o "Dir::State::lists=$qa/lists"
  -o Acquire::Retries=2
)
apt-get "${apt_options[@]}" update
apt-get "${apt_options[@]}" -s --no-install-recommends install \
  libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 \
  libcairo2 libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 \
  libnspr4 libnss3 libpango-1.0-0 libx11-6 libxcb1 libxcomposite1 \
  libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 fonts-wqy-zenhei \
  > "$qa/install-plan"

mapfile -t packages < <(awk '/^Inst / {print $2}' "$qa/install-plan")
if (( ${#packages[@]} )); then
  (cd "$qa/packages" && apt-get "${apt_options[@]}" download "${packages[@]}")
  for package in "$qa/packages/"*.deb; do
    dpkg-deb -x "$package" "$qa/runtime"
  done
fi

cat > "$qa/fonts.conf" <<XML
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <include>/etc/fonts/fonts.conf</include>
  <dir>$qa/runtime/usr/share/fonts</dir>
</fontconfig>
XML

python3 -m venv .venv
.venv/bin/python -m pip install -r tools/requirements-qa.txt
.venv/bin/python -m playwright install chromium
export LD_LIBRARY_PATH="$qa/runtime/usr/lib/x86_64-linux-gnu:$qa/runtime/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export FONTCONFIG_FILE="$qa/fonts.conf"
npm run check:public
npm run verify
