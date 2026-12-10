@echo off
setlocal
cd /d "%~dp0"
node scripts\verify-candidate.cjs || exit /b 1
where git >nul 2>&1 || (echo Install Git for Windows and retry. & exit /b 1)
if not exist .git (
  git init -q || exit /b 1
)
git add -- . || exit /b 1
git diff --cached --quiet || git -c user.name="Cycle Bud Build" -c user.email="build@localhost" commit -qm "Cycle Bud v0.8 combined Home and ride recovery preview" || exit /b 1
call npm ci || exit /b 1
call npm test || exit /b 1
set "EXPO_PUBLIC_SUPABASE_URL="
set "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="
set "EXPO_PUBLIC_MAPBOX_TOKEN="
call npx --yes eas-cli@27.10.0 env:exec preview "node scripts/check-preview-config.cjs" --non-interactive || exit /b 1
call npx --yes eas-cli@27.10.0 build --platform android --profile preview --non-interactive
exit /b %errorlevel%
