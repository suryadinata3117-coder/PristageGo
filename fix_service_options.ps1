$filePath = 'C:\Users\LENOVO\.gemini\antigravity\scratch\prestige_laundry\app\static\js\components.js'
$content = [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)

$oldText = 'data-type="${s.service_type || ''wash_and_dry''}">'
$newText = 'data-type="${s.service_type || ''wash_and_dry''}" data-t-cuci="${s.process_time_cuci || 45}" data-t-kering="${s.process_time_kering || 45}" data-t-setrika="${s.process_time_setrika_per_kg || 15}" data-t-lipat="${s.process_time_lipat_per_kg || 5}">'

if ($content.Contains($oldText)) {
    $newContent = $content.Replace($oldText, $newText)
    [System.IO.File]::WriteAllText($filePath, $newContent, [System.Text.Encoding]::UTF8)
    Write-Host "OK: Replaced service option data attributes"
} else {
    Write-Host "NOT FOUND - searching raw..."
    $idx = $content.IndexOf('data-type=')
    if ($idx -ge 0) {
        Write-Host "Found data-type at $idx : $($content.Substring($idx, [Math]::Min(200, $content.Length - $idx)))"
    }
}
