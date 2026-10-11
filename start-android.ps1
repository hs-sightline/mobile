param([string]$Serial = '')
$ErrorActionPreference = 'Stop'
$mobileRoot = $PSScriptRoot
$projectRoot = Split-Path $mobileRoot -Parent
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$adb = Join-Path $sdk 'platform-tools\adb.exe'
$node = (Get-Command node.exe).Source
$jbr = 'C:\Program Files\Android\Android Studio\jbr'
if (Test-Path -LiteralPath $jbr) { $env:JAVA_HOME = $jbr }
if (!(Test-Path -LiteralPath $adb)) { throw 'Android SDK platform-tools is missing. Install it in Android Studio > SDK Manager.' }
if (!$env:JAVA_HOME -or !(Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin\java.exe'))) { throw 'Set JAVA_HOME to the Java 21 JBR included with Android Studio.' }
if (!(Test-Path -LiteralPath (Join-Path $mobileRoot 'node_modules\expo\bin\cli'))) { throw 'Run npm ci in the mobile directory before starting the app.' }
if (!(Test-Path -LiteralPath (Join-Path $projectRoot '.venv\Scripts\python.exe'))) { throw 'Run the project setup.ps1 first to install the PC analysis server.' }
$env:ANDROID_HOME = $sdk
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:EXPO_NO_TELEMETRY = '1'
if ($env:NODE_OPTIONS -notmatch '--dns-result-order=') { $env:NODE_OPTIONS = ($env:NODE_OPTIONS + ' --dns-result-order=ipv4first').Trim() }
# android/ is generated from app.json and plugins/ (Expo prebuild) and is not committed to git.
if (!(Test-Path -LiteralPath (Join-Path $mobileRoot 'android\gradlew.bat'))) {
 Write-Host 'Generating the Android project (expo prebuild)...'
 Push-Location $mobileRoot
 try { & $node 'node_modules/expo/bin/cli' prebuild --platform android --no-install; if ($LASTEXITCODE -ne 0) { throw 'expo prebuild failed.' } } finally { Pop-Location }
}
$logs = Join-Path $projectRoot 'tmp'
New-Item -ItemType Directory -Path $logs -Force | Out-Null
function HasEndpoint([string]$url) { try { $null = Invoke-RestMethod -Uri $url -TimeoutSec 3; return $true } catch { return $false } }
if (!(HasEndpoint 'http://127.0.0.1:8765/api/mobile/cameras')) {
 Write-Host 'Starting the local Sightline analysis server...'
 Start-Process -FilePath (Join-Path $projectRoot '.venv\Scripts\python.exe') -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8765' -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'rn-server.log') -RedirectStandardError (Join-Path $logs 'rn-server-error.log') | Out-Null
 for ($i=0;$i -lt 30;$i++) { if (HasEndpoint 'http://127.0.0.1:8765/api/mobile/cameras') { break }; Start-Sleep -Seconds 1 }
 if (!(HasEndpoint 'http://127.0.0.1:8765/api/mobile/cameras')) { throw 'Could not start the analysis server. Check tmp/rn-server-error.log; close any older Sightline server using port 8765.' }
}
function GetReadyEmulators { @(& $adb devices | Where-Object { $_ -match '^emulator-\d+\s+device$' } | ForEach-Object { ($_ -split '\s+')[0] }) }
$targetSerial = $Serial.Trim()
if ($targetSerial -and $targetSerial -notmatch '^emulator-\d+$') { throw 'This launcher builds x86_64 for Android emulators. Use an emulator serial such as emulator-5556.' }
$available = @(GetReadyEmulators)
if (!$targetSerial -and $available -contains 'emulator-5556') { $targetSerial = 'emulator-5556' }
if (!$targetSerial) {
 $devAvdLauncher = Join-Path $projectRoot 'tmp\rn-avd\start-sightline-emulator.ps1'
 if (Test-Path -LiteralPath $devAvdLauncher) {
  & $devAvdLauncher
  $targetSerial = 'emulator-5556'
 } elseif ($available.Count -eq 1) { $targetSerial = $available[0] }
 elseif ($available.Count -gt 1) { throw 'More than one emulator is running. Run start-android.ps1 -Serial emulator-XXXX to select one.' }
 else { throw 'Open Android Studio > Device Manager, start an x86_64 emulator, and try again.' }
}
Write-Host "Waiting for $targetSerial to finish booting..."
$booted = $false
for ($i=0;$i -lt 120;$i++) {
 if (@(GetReadyEmulators) -contains $targetSerial) {
  $bootComplete = (& $adb -s $targetSerial shell getprop sys.boot_completed 2>$null | Out-String).Trim()
  if ($bootComplete -eq '1') { $booted = $true; break }
 }
 Start-Sleep -Seconds 2
}
if (!$booted) { throw "Emulator $targetSerial did not finish booting. Check Android Studio Device Manager or tmp/rn-avd/launch-error.log." }
$abi = (& $adb -s $targetSerial shell getprop ro.product.cpu.abi | Out-String).Trim()
if ($abi -ne 'x86_64') { throw "This launcher builds x86_64 only; selected emulator ABI is $abi." }
if (!(HasEndpoint 'http://127.0.0.1:8081/status')) {
 Write-Host 'Starting the React Native Metro server...'
 Start-Process -FilePath $node -ArgumentList '--dns-result-order=ipv4first','node_modules/expo/bin/cli','start','--localhost','--port','8081' -WorkingDirectory $mobileRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'rn-metro.log') -RedirectStandardError (Join-Path $logs 'rn-metro-error.log') | Out-Null
}
for ($i=0;$i -lt 45;$i++) { if (HasEndpoint 'http://127.0.0.1:8081/status') { break }; Start-Sleep -Seconds 1 }
if (!(HasEndpoint 'http://127.0.0.1:8081/status')) { throw 'Metro did not start. Check tmp/rn-metro-error.log and whether port 8081 is already in use.' }
& $adb -s $targetSerial reverse tcp:8081 tcp:8081
if ($LASTEXITCODE -ne 0) { throw 'Could not connect the emulator to Metro.' }
& $adb -s $targetSerial reverse tcp:8765 tcp:8765
if ($LASTEXITCODE -ne 0) { throw 'Could not connect the emulator to the analysis server.' }
Push-Location (Join-Path $mobileRoot 'android')
try { & .\gradlew.bat assembleDebug -PreactNativeArchitectures=x86_64 --max-workers=2 --console=plain; if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' } } finally { Pop-Location }
& $adb -s $targetSerial install -r (Join-Path $mobileRoot 'android\app\build\outputs\apk\debug\app-debug.apk')
if ($LASTEXITCODE -ne 0) { throw 'Could not install APK.' }
& $adb -s $targetSerial shell am start -n com.sightline.mobile/.MainActivity
if ($LASTEXITCODE -ne 0) { throw 'Could not launch Sightline. Check the Android emulator.' }
Write-Host 'Sightline is running. Edit App.tsx or src/; Metro refreshes the app.'
