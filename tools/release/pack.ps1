# PowerShell 7. Use the checked-in sources, the current dist and a fresh launcher.
# Run after the build and tests. Never include caches, browser data or Git metadata.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath "$PSScriptRoot\..\..").Path
$version = (Get-Content -LiteralPath "$root\package.json" -Raw | ConvertFrom-Json).version
$baseName = "BLUEWATER-v$version"
$out = Join-Path $root 'release'
[void][IO.Directory]::CreateDirectory($out)
$zipPath = Join-Path $out "$baseName.zip"
if (Test-Path -LiteralPath $zipPath) { throw "Already exists. Keep the previous archive in a separate folder before packaging again." }
$top = @('.gitattributes','.gitignore','package.json','pnpm-lock.yaml','README.md','diagnostics.html',
    'index.html','tsconfig.json','vite.config.ts','Start BLUEWATER.cmd','BLUEWATER-v1.exe')
$folders = @('src','public','assets','tools','tests','docs','dist')
$files = @(foreach ($name in $top) { Get-Item -Force -LiteralPath (Join-Path $root $name) })
foreach ($name in $folders) {
    $files += Get-ChildItem -File -Recurse -Force -LiteralPath (Join-Path $root $name) |
        Where-Object { $_.Name -ne '.gitkeep' -and $_.Name -ne 'Thumbs.db' }
}
foreach ($name in @('dist/index.html','dist/NOTICES.txt','docs/v1/panel.jpg','docs/v1/gameplay.mp4')) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $name))) { throw "Missing $name" }
}
foreach ($license in Get-ChildItem -File -LiteralPath "$root\public\licenses") {
    $copy = Join-Path "$root\dist\licenses" $license.Name
    if ((Get-FileHash -LiteralPath $copy).Hash -ne (Get-FileHash -LiteralPath $license.FullName).Hash) {
        throw 'Rebuild dist to include the current license files.'
    }
}
$archive = [IO.Compression.ZipFile]::Open($zipPath, [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in ($files | Sort-Object FullName)) {
        $key = [IO.Path]::GetRelativePath($root, $file.FullName).Replace('\','/')
        if ($key -match '(^|/)(\.env|\.git/|node_modules/|test-results/|tmp/)|\.(key|pem|log)$' -or
                ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Unexpected file $key" }
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file.FullName, "$baseName/$key",
            [IO.Compression.CompressionLevel]::Optimal)
    }
} finally { $archive.Dispose() }
$hash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash
"$hash  $baseName.zip" | Set-Content -Encoding ascii -LiteralPath "$zipPath.sha256"
Write-Output "$($files.Count) files packed in $zipPath"
Write-Output "$hash  $baseName.zip"
