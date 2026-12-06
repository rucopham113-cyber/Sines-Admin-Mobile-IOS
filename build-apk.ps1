$ErrorActionPreference = "Stop"

$jdk = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$ndk = "$sdk\ndk\26.3.11579264"
$bt  = "$sdk\build-tools\34.0.0"
$ks  = "$env:USERPROFILE\.android\sines-admin-release.jks"

$env:JAVA_HOME = $jdk
$env:ANDROID_HOME = $sdk
$env:NDK_HOME = $ndk
$env:CARGO_TARGET_DIR = "$env:USERPROFILE\.cargo-target-sines-admin"
$env:PATH = "$env:USERPROFILE\.cargo\bin;$jdk\bin;$sdk\cmdline-tools\latest\bin;$sdk\platform-tools;$env:PATH"

Set-Location $PSScriptRoot
npm.cmd run tauri android build -- --apk --target aarch64
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$relDir   = Join-Path $PSScriptRoot "src-tauri\gen\android\app\build\outputs\apk\universal\release"
$unsigned = Join-Path $relDir "app-universal-release-unsigned.apk"
$aligned  = Join-Path $relDir "app-universal-release-aligned.apk"
$signed   = Join-Path $PSScriptRoot "SinesAdmin_1.9.0_arm64-release.apk"

& "$bt\zipalign.exe" -f -p 4 $unsigned $aligned
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& "$bt\apksigner.bat" sign --ks $ks --ks-key-alias sinesadmin --ks-pass pass:sinesadmin2026 --key-pass pass:sinesadmin2026 --out $signed $aligned
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Built & signed APK: $signed"
