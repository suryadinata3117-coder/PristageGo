$filePath = 'C:\Users\LENOVO\.gemini\antigravity\scratch\prestige_laundry\app\static\js\components.js'
$content = [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)

# Fix 1: Stock display - add pcs conversion for ml items
$old1 = '                  <div class="text-base font-extrabold text-brand-800">'+"`r`n"+'                    ${item.current_stock.toLocaleString(''id-ID'')} <span class="text-xs font-bold text-slate-600">${item.unit}</span>'+"`r`n"+'                  </div>'+"`r`n"+'                </div>'+"`r`n"+'                <div>'+"`r`n"+'                  <div class="text-[10px] text-slate-400 font-medium">Batas Peringatan</div>'+"`r`n"+'                  <div class="text-xs font-bold text-slate-700 mt-1">'+"`r`n"+'                    ${item.min_stock_alert.toLocaleString(''id-ID'')} ${item.unit}'+"`r`n"+'                  </div>'

$new1 = '                  <div class="text-base font-extrabold text-brand-800">'+"`r`n"+'                    ${item.current_stock.toLocaleString(''id-ID'')} <span class="text-xs font-bold text-slate-600">${item.unit}</span>'+"`r`n"+'                  </div>'+"`r`n"+'                  ${item.unit === "ml" && item.notes && item.notes.includes("pcs") ? `<div class="text-[9px] text-slate-500">(${Math.floor(item.current_stock / 30)} pcs @30ml)</div>` : ""}'+"`r`n"+'                </div>'+"`r`n"+'                <div>'+"`r`n"+'                  <div class="text-[10px] text-slate-400 font-medium">Batas Peringatan</div>'+"`r`n"+'                  <div class="text-xs font-bold text-slate-700 mt-1">'+"`r`n"+'                    ${item.min_stock_alert.toLocaleString(''id-ID'')} ${item.unit}'+"`r`n"+'                  </div>'+"`r`n"+'                  ${item.unit === "ml" && item.notes && item.notes.includes("pcs") ? `<div class="text-[9px] text-slate-500">(min ${Math.ceil(item.min_stock_alert / 30)} pcs)</div>` : ""}'

if ($content.Contains($old1)) {
    $newContent = $content.Replace($old1, $new1)
    [System.IO.File]::WriteAllText($filePath, $newContent, [System.Text.Encoding]::UTF8)
    Write-Host "OK: Stock display updated"
} else {
    Write-Host "Stock display target NOT FOUND, skipping"
}

# Fix 2: Deduct amount display - show pcs for ml-unit detergent
$old2 = '                  <span>Pengurangan Otomatis: <b>${item.deduct_amount} ${item.unit}</b> (${modeLabel})</span>'
$new2 = '                  <span>Pengurangan Otomatis: <b>${item.deduct_amount} ${item.unit}${item.unit === "ml" && item.notes && item.notes.includes("pcs") ? ` (${item.deduct_amount/30} pcs)` : ""}</b> (${modeLabel})</span>'

if ($content.Contains($old2)) {
    $content = $content.Replace($old2, $new2)
    [System.IO.File]::WriteAllText($filePath, $content, [System.Text.Encoding]::UTF8)
    Write-Host "OK: Deduct display updated"
} else {
    Write-Host "Deduct display target NOT FOUND, skipping"
}
