param(
    [ValidateSet("All", "Android", "Desktop")]
    [string]$Target = "All"
)
$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
function Invoke-Build {
    param([string]$Executable, [string[]]$BuildArguments)
    & $Executable @BuildArguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE" }
}
Push-Location $repoRoot
try {
    if ($Target -in @("All", "Android")) {
        Invoke-Build -Executable (Join-Path $repoRoot "gradlew.bat") -BuildArguments @(':app:assembleDebug')
    }
    if ($Target -in @("All", "Desktop")) {
        Set-Location (Join-Path $repoRoot "desktop")
        Invoke-Build -Executable "npm.cmd" -BuildArguments @('ci')
        Invoke-Build -Executable "npm.cmd" -BuildArguments @('run', 'build', '--', '--ci', '--', '--locked')
    }
} finally { Pop-Location }
