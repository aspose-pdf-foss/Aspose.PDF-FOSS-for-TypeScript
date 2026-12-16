# sxh9.9: manual Windows experiment, outside the package and npm test.
# Only synthetic pages and the local Microsoft PDF driver. Never use a default.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing

function Assert-ProbeQueue([string]$Name) {
    if ($Name -ne 'Microsoft Print to PDF') { throw 'Refusing any other printer' }
    $queue = Get-Printer -Name $Name -ErrorAction Stop
    if ($queue.Name -ne $Name -or
        $queue.DriverName -ne 'Microsoft Print To PDF' -or
        $queue.PortName -ne 'PORTPROMPT:' -or $queue.Type -ne 'Local') {
        throw 'Expected the local Microsoft Print to PDF queue and driver'
    }
}

function Invoke-ProbeJob([string]$OutputPath, [int]$CancelAt = 0) {
    Assert-ProbeQueue $printer
    $job = [System.Drawing.Printing.PrintDocument]::new()
    try {
        $job.DocumentName = 'sxh9.9-' + [IO.Path]::GetFileName($OutputPath)
        $job.PrintController = [System.Drawing.Printing.StandardPrintController]::new()
        $settings = $job.PrinterSettings
        $settings.PrinterName = $printer
        if (!$settings.IsValid -or $settings.PrinterName -ne $printer) { throw 'Queue unavailable' }
        $settings.PrintToFile = $true
        $settings.PrintFileName = $OutputPath
        $settings.Copies = 1
        $sheet = $job.DefaultPageSettings
        $sheet.Landscape = $false
        $letter = $settings.PaperSizes | Where-Object Kind -eq Letter | Select-Object -First 1
        if ($null -eq $letter) { throw 'Letter paper unavailable' }
        $sheet.PaperSize = $letter
        $sheet.Margins = [System.Drawing.Printing.Margins]::new(50, 100, 75, 125) # L,R,T,B in 1/100 inch

        $state = @{ Drawn = 0; Calls = 0; EndEvent = $null }
        $job.add_PrintPage({
            param($sender, $eventArgs)
            $state.Calls++
            if ($state.Calls -eq $CancelAt) {
                $eventArgs.Cancel = $true
                return
            }
            $number = $order[$state.Drawn]
            $image = [System.Drawing.Image]::FromFile((Join-Path $directory "$number.png"))
            try {
                $eventArgs.Graphics.DrawImage($image, $eventArgs.MarginBounds)
            } finally { $image.Dispose() }
            $state.Drawn++
            $eventArgs.HasMorePages = $state.Drawn -lt $order.Count
        })
        $job.add_EndPrint({
            param($sender, $eventArgs)
            # The controller can update Cancel after the event handler returns.
            $state.EndEvent = $eventArgs
        })
        $job.Print()
        if ($null -eq $state.EndEvent) { throw 'EndPrint did not fire' }
        Write-Output "Drawn $($state.Drawn), callbacks $($state.Calls), final Cancel $($state.EndEvent.Cancel)"
        $expected = if ($CancelAt) { $CancelAt - 1 } else { $order.Count }
        $callbacks = if ($CancelAt) { $CancelAt } else { $order.Count }
        if ($state.EndEvent.Cancel -ne [bool]$CancelAt -or $state.Drawn -ne $expected -or
            $state.Calls -ne $callbacks) { throw 'Unexpected print lifecycle' }
    } finally { $job.Dispose() }
}

# Request pages 2 through 3 twice in copy order. Expand once in the host.
$printer = 'Microsoft Print to PDF'
try {
    Assert-ProbeQueue 'missing-queue'
    throw 'Unexpected printer accepted'
} catch {
    if ($_.Exception.Message -ne 'Refusing any other printer') { throw }
}
$first = 2
$last = 3
$copies = 2
$order = @(for ($copy = 1; $copy -le $copies; $copy++) { $first..$last })
$directory = Join-Path ([IO.Path]::GetTempPath()) ('sxh9-9-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $directory | Out-Null
Write-Output "Output directory $directory"
$fixture = Join-Path $PSScriptRoot 'probe-windows-print.mjs'
node $fixture prepare $directory
if ($LASTEXITCODE) { throw 'Portable PDF check failed' }

$printed = Join-Path $directory 'printed.pdf'
Invoke-ProbeJob $printed
node $fixture verify $directory
if ($LASTEXITCODE) { throw 'Windows output check failed' }

$cancelled = Join-Path $directory 'cancelled.pdf'
Invoke-ProbeJob $cancelled -CancelAt 2
if ((Test-Path -LiteralPath $cancelled) -and (Get-Item -LiteralPath $cancelled).Length) {
    throw 'The PDF driver left nonempty output after cancellation'
}
Write-Output 'PASS: refused unknown printer, Microsoft Print to PDF, range 2-3, two copies, asymmetric margins, cancelled second job.'
