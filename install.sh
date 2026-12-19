#!/usr/bin/env bash
# ADJUTANT DECK — Linux / macOS installer
# From the web:   curl -fsSL https://raw.githubusercontent.com/acequint0/adjutant-deck/main/install.sh | bash
# From a folder:  bash install.sh
set -euo pipefail

REPO_URL="https://github.com/acequint0/adjutant-deck.git"
APP_DIR="${ADJUTANT_HOME:-$HOME/.local/share/adjutant-deck}"
BIN_DIR="${ADJUTANT_BIN:-$HOME/.local/bin}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || pwd)"

# 1. Get the files
if [ -f "$SCRIPT_DIR/src/index.ts" ]; then
  APP_DIR="$SCRIPT_DIR"
  echo "==> Using the project folder: $APP_DIR"
elif [ -f "$APP_DIR/src/index.ts" ]; then
  if [ -d "$APP_DIR/.git" ] && command -v git >/dev/null 2>&1; then
    echo "==> Updating $APP_DIR"
    git -C "$APP_DIR" pull --ff-only
  else
    echo "==> Project folder already at $APP_DIR"
  fi
else
  if ! command -v git >/dev/null 2>&1; then
    echo "git is needed to download the project. Install git and run this again."
    exit 1
  fi
  echo "==> Downloading ADJUTANT DECK to $APP_DIR"
  mkdir -p "$(dirname "$APP_DIR")"
  git clone --depth 1 "$REPO_URL" "$APP_DIR"
fi

# 2. Install Bun if it is missing
if ! command -v bun >/dev/null 2>&1; then
  if [ -x "$HOME/.bun/bin/bun" ]; then
    export PATH="$HOME/.bun/bin:$PATH"
  else
    echo "==> Installing Bun"
    curl -fsSL https://bun.sh/install | bash
    export PATH="$HOME/.bun/bin:$PATH"
  fi
fi
if ! command -v bun >/dev/null 2>&1; then
  echo "Bun is not on PATH. Add ~/.bun/bin to PATH and run this again."
  exit 1
fi
echo "==> Bun: $(command -v bun)"

# 3. Install dependencies
echo "==> Installing dependencies"
(cd "$APP_DIR" && bun install)

# 4. Create the launcher command
mkdir -p "$BIN_DIR"
cat > "$BIN_DIR/adjutant" <<EOF
#!/usr/bin/env bash
exec bun "$APP_DIR/src/index.ts" "\$@"
EOF
chmod +x "$BIN_DIR/adjutant"
echo "==> Launcher: $BIN_DIR/adjutant"

# 5. Add the launcher folder to PATH in shell config files if it is missing
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *)
    for rc in "$HOME/.bashrc" "$HOME/.zshrc" "$HOME/.profile"; do
      [ -f "$rc" ] || continue
      if ! grep -qF "$BIN_DIR" "$rc"; then
        printf '\nexport PATH="%s:$PATH"\n' "$BIN_DIR" >> "$rc"
        echo "==> Added $BIN_DIR to PATH in $rc"
      fi
    done
    ;;
esac

echo
echo "ADJUTANT DECK is installed."
echo "  Open a new terminal and run:  adjutant"
echo "  Then open:                    http://127.0.0.1:8777"
echo "  Phone URL:                    printed when the server starts (allow the port in your firewall)"
echo "  Note: the phone URL needs the PC's local IP address, for example http://192.168.1.20:8777"
