# Upload captured trainer-guide screenshots to an ephemeral GitHub intake branch.
# GitHub Actions (.github/workflows/extract-guide-pr.yml) automatically extracts
# skills via Gemini, opens a Draft PR, and deletes the temporary intake branch.
#
# Placement: tools/screenshot/upload_to_intake.ps1
# NOTE: Keep this file ASCII-only for Windows PowerShell 5.1 compatibility.

param(
    [Parameter(Mandatory = $true)]
    [string]$Event,

    [Parameter(Mandatory = $true)]
    [string]$Race,

    [string]$ShotsRoot = (Join-Path $env:USERPROFILE "uma-shots"),

    [string]$Remote = "origin"
)

$ErrorActionPreference = "Stop"

if ($Event -notmatch '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$') {
    Write-Error "Event must match ^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$ (e.g. 2027-01_CM)."
    exit 1
}

$eventDir = Join-Path $ShotsRoot $Event
if (-not (Test-Path $eventDir)) {
    Write-Error "Screenshot folder not found: $eventDir"
    exit 1
}

$images = Get-ChildItem -Path $eventDir -Recurse -File | Where-Object {
    $_.Extension -in @(".png", ".jpg", ".jpeg", ".webp")
}
if ($images.Count -eq 0) {
    Write-Error "No screenshot images found under: $eventDir"
    exit 1
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$workflowSrc = Join-Path $repoRoot ".github\workflows\extract-guide-pr.yml"
if (-not (Test-Path $workflowSrc)) {
    Write-Error "Workflow file not found: $workflowSrc"
    exit 1
}

$remoteUrl = (git -C $repoRoot remote get-url $Remote).Trim()
if (-not $remoteUrl) {
    Write-Error "Could not resolve git remote URL for '$Remote'."
    exit 1
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$branchName = "intake/$Event-$timestamp"
$tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("uma-intake-" + $timestamp)

Write-Host "Preparing ephemeral intake branch: $branchName ($($images.Count) images)"

try {
    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

    # Include the workflow file in the orphan branch so GitHub Actions triggers on push
    $workflowDestDir = Join-Path $tempDir ".github\workflows"
    New-Item -ItemType Directory -Path $workflowDestDir -Force | Out-Null
    Copy-Item -Path $workflowSrc -Destination (Join-Path $workflowDestDir "extract-guide-pr.yml") -Force

    $intakeDir = Join-Path $tempDir ("intake\" + $Event)
    New-Item -ItemType Directory -Path $intakeDir -Force | Out-Null

    # Copy folder structure (1_nige/super/*.png, etc.)
    Copy-Item -Path (Join-Path $eventDir "*") -Destination $intakeDir -Recurse -Force

    # Write UTF-8 metadata.json (no BOM) so GitHub Actions knows event & race
    $metaObj = @{
        event       = $Event
        race        = $Race
        created_at  = (Get-Date).ToString("o")
        image_count = $images.Count
    }
    $metaJson = $metaObj | ConvertTo-Json -Depth 4
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path $intakeDir "metadata.json"), $metaJson, $utf8NoBom)

    # Create a tiny orphan commit containing ONLY the workflow + intake files and push
    git -C $tempDir init -b $branchName | Out-Null
    git -C $tempDir config user.name "uma-capture-bot"
    git -C $tempDir config user.email "uma-capture-bot@users.noreply.github.com"
    git -C $tempDir add .
    git -C $tempDir commit -m "intake: $Event ($($images.Count) screenshots)" | Out-Null
    git -C $tempDir remote add origin $remoteUrl
    git -C $tempDir push --force origin "HEAD:refs/heads/$branchName"

    [console]::beep(1000, 120)
    [console]::beep(1300, 160)
    Write-Host ""
    Write-Host "Uploaded successfully to branch: $branchName"
    Write-Host "GitHub Actions will extract skills, create a Draft PR, and delete the intake branch."
}
finally {
    if (Test-Path $tempDir) {
        Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

Write-Host ""
Read-Host "Press Enter to close"
