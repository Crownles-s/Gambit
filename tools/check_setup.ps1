# Run only on the ephemeral Windows CI host. Guard against replacing an existing app.
$ErrorActionPreference = "Stop"
if ($env:GITHUB_ACTIONS -ne "true" -or $env:RUNNER_OS -ne "Windows") {
    throw "This setup test requires an isolated Windows runner"
}
$target = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Gambit Chess\Gambit.exe"
$registration = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GambitChess"
if ((Test-Path $target) -or (Test-Path $registration)) { throw "An installation already exists" }
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
function Invoke-GambitDialog([System.Diagnostics.Process]$Process, [string]$Name) {
    $limit = (Get-Date).AddSeconds(25)
    do {
        Start-Sleep -Milliseconds 200
        $windows = [System.Windows.Automation.AutomationElement]::RootElement.FindAll(
            [System.Windows.Automation.TreeScope]::Children,
            [System.Windows.Automation.PropertyCondition]::new(
                [System.Windows.Automation.AutomationElement]::ProcessIdProperty, $Process.Id))
        foreach ($win in $windows) {
            if ($win.Current.Name -ne "Gambit Setup") { continue }
            $button = $win.FindFirst([System.Windows.Automation.TreeScope]::Descendants,
                [System.Windows.Automation.PropertyCondition]::new(
                    [System.Windows.Automation.AutomationElement]::NameProperty, $Name))
            if ($null -ne $button) {
                $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
                Start-Sleep -Milliseconds 400
                return
            }
        }
    } while ((Get-Date) -lt $limit)
    throw "Setup did not present $Name"
}
function Test-GambitSetup([string[]]$Choices) {
    $setup = Start-Process dist/Gambit-Setup-x64.exe -PassThru
    try {
        foreach ($choice in $Choices) { Invoke-GambitDialog $setup $choice }
        if (!$setup.WaitForExit(10000)) { throw "Setup did not exit" }
    } finally { if (!$setup.HasExited) { $setup.Kill() } }
}
Test-GambitSetup -Choices @("Cancel")
if (Test-Path $target) { throw "Cancelled setup installed files" }
Test-GambitSetup -Choices @("Yes","OK")
if ((Get-FileHash $target).Hash -ne (Get-FileHash dist/Gambit-Windows-x64.exe).Hash) { throw "Installation mismatch" }
Test-GambitSetup -Choices @("Yes","OK")
$command = (Get-ItemProperty -LiteralPath $registration).UninstallString
if ($command -ne ('"' + $target + '" --uninstall')) { throw "Unexpected uninstall command" }
$remove = Start-Process -FilePath $target -ArgumentList '--uninstall' -PassThru
try {
    Invoke-GambitDialog $remove "Yes"
    Invoke-GambitDialog $remove "OK"
    if (!$remove.WaitForExit(10000)) { throw "Uninstall did not exit" }
} finally { if (!$remove.HasExited) { $remove.Kill() } }
if ((Test-Path $target) -or (Test-Path $registration)) { throw "Registered removal failed" }
Test-GambitSetup -Choices @("Yes","OK")
Test-GambitSetup -Choices @("No","Yes","OK")
if (Test-Path $registration) { throw "Uninstall registration left behind" }
if (Test-Path $target) { throw "Setup did not remove the application" }
if (!(Test-Path "$env:APPDATA/GambitChess/Gambit.html")) { throw "Setup deleted the profile" }
if ((Get-Content "$env:APPDATA/GambitChess/Profile/upgrade.marker" -ErrorAction Stop) -ne '5.6.0') {
    throw "Setup or uninstall removed the profile marker"
}
