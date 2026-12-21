# Maintainer: Plethora Developers
pkgname=plethora
pkgver=1.9.2
pkgrel=1
pkgdesc="Plethora - Spaced repetition and incremental reading for effective learning"
arch=('x86_64')
url="https://plethora.app"
license=('Apache-2.0')
depends=('webkit2gtk-4.1' 'gtk3' 'libappindicator-gtk3' 'librsvg' 'xdotool' 'gstreamer' 'gst-plugins-base' 'gst-plugins-good' 'gst-plugins-bad' 'gst-libav' 'ffmpeg')
optdepends=('gst-plugins-ugly: additional legacy audio/video codecs')
makedepends=('cargo' 'pnpm' 'git')
options=('!lto')  # Disable LTO to avoid compilation issues

# NOTE: Due to Rust compiler stack overflow, you MUST set RUST_MIN_STACK=536870912
# Example: RUST_MIN_STACK=536870912 makepkg -si

prepare() {
  cd "$srcdir"
  # Install frontend dependencies
  pnpm install
}

build() {
  cd "$srcdir"
  # Build the Tauri application
  # NOTE: RUST_MIN_STACK must be set to 536870912 (512MB) to avoid stack overflow
  pnpm tauri build --target x86_64-unknown-linux-gnu
}

package() {
  cd "$srcdir"

  # Install the binary
  install -Dm755 "src-tauri/target/x86_64-unknown-linux-gnu/release/plethora-tauri" "$pkgdir/usr/bin/plethora"

  # Install desktop file
  install -Dm644 "plethora.desktop" "$pkgdir/usr/share/applications/plethora.desktop"

  # Install icons
  install -Dm644 "src-tauri/icons/128x128.png" "$pkgdir/usr/share/icons/hicolor/128x128/apps/plethora.png"
  install -Dm644 "src-tauri/icons/32x32.png" "$pkgdir/usr/share/icons/hicolor/32x32/apps/plethora.png"
  install -Dm644 "src-tauri/icons/icon.png" "$pkgdir/usr/share/icons/hicolor/512x512/apps/plethora.png"
}
