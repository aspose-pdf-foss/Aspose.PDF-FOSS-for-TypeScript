# Render only the generated pairs in the probe's new run directory, without a UI.
param([Parameter(Mandatory)][string]$Directory, [Parameter(Mandatory)][uint32]$Width,
    [Parameter(Mandatory)][uint32]$Height)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$pdf = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]
$options = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType=WindowsRuntime]::new()
$options.BitmapEncoderId = [Windows.Graphics.Imaging.BitmapEncoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]::PngEncoderId
$methods = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Length -eq 1
}
$load = ($methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }).MakeGenericMethod($pdf)
$render = $methods | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' }
foreach ($file in Get-ChildItem -LiteralPath $Directory -Filter '*.pdf' -File) {
    $src = [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream([IO.File]::OpenRead($file.FullName))
    try {
        $doc = $load.Invoke($null, @($pdf::LoadFromStreamAsync($src))).GetAwaiter().GetResult()
        if ($doc.PageCount -ne 1) { throw 'Expected one page' }
        $page = $doc.GetPage(0)
        $dst = [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream([IO.File]::Open(
            ($file.FullName + '.png'), [IO.FileMode]::CreateNew, [IO.FileAccess]::ReadWrite))
        try {
            $options.DestinationWidth = $Width
            $options.DestinationHeight = $Height
            $action = $page.RenderToStreamAsync($dst, $options)
            $render.Invoke($null, @($action)).GetAwaiter().GetResult() | Out-Null
        } finally { $dst.Dispose(); $page.Dispose() }
    } finally { $src.Dispose() }
}
(Get-Item "$env:SystemRoot/System32/Windows.Data.Pdf.dll").VersionInfo.FileVersion
