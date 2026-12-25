# Use an input folder outside this public project.
param(
    [Parameter(Mandatory=$true)][string]$InputDirectory,
    [Parameter(Mandatory=$true)][string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$entryPoint = Join-Path $PSScriptRoot '../report.mjs'
$now = Get-Date
$destination = Join-Path $OutputDirectory $now.ToString('yyyyMMdd-HHmmss')
& node $entryPoint --input $InputDirectory --date $now.ToString('yyyy-MM-dd') --out $destination
if ($LASTEXITCODE -ne 0) { throw 'Report failed. Review the validation message.' }
