$filePath = 'C:\Users\LENOVO\.gemini\antigravity\scratch\prestige_laundry\app\static\js\components.js'
$content = [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)

$oldBlock = "              <!-- Interactive Buttons: Restock, Consumption Policy, Logs -->
              <div class=""grid grid-cols-3 gap-1.5 pt-1"">"

$newBlock = "              <!-- EOQ / SS / ROP Indicators (Inventory Analytics) -->
              \${(() => { const m = calcInventoryMetrics(item); return ``
              <div class=""mt-2 bg-slate-50 border border-slate-100 rounded-xl p-2 grid grid-cols-3 gap-1.5 text-center"">
                <div>
                  <div class=""text-[9px] font-bold text-slate-400 uppercase"">Safety Stock</div>
                  <div class=""text-xs font-extrabold text-amber-700 mt-0.5"">\${m.SS} pcs</div>
                </div>
                <div>
                  <div class=""text-[9px] font-bold text-slate-400 uppercase"">EOQ</div>
                  <div class=""text-xs font-extrabold text-brand-700 mt-0.5"">\${m.EOQ} pcs</div>
                </div>
                <div>
                  <div class=""text-[9px] font-bold text-slate-400 uppercase"">ROP</div>
                  <div class=""text-xs font-extrabold text-rose-700 mt-0.5"">\${m.ROP} pcs</div>
                </div>
              </div>`` })()}

              <!-- Interactive Buttons: Restock, Consumption Policy, Logs -->
              <div class=""grid grid-cols-3 gap-1.5 pt-1"">"

if ($content.Contains($oldBlock)) {
    $newContent = $content.Replace($oldBlock, $newBlock)
    [System.IO.File]::WriteAllText($filePath, $newContent, [System.Text.Encoding]::UTF8)
    Write-Host "OK: EOQ/SS/ROP block inserted"
} else {
    # Try with \r\n
    $oldBlockCRLF = "              <!-- Interactive Buttons: Restock, Consumption Policy, Logs -->`r`n              <div class=""grid grid-cols-3 gap-1.5 pt-1"">"
    if ($content.Contains($oldBlockCRLF)) {
        $newContent = $content.Replace($oldBlockCRLF, $newBlock)
        [System.IO.File]::WriteAllText($filePath, $newContent, [System.Text.Encoding]::UTF8)
        Write-Host "OK: EOQ/SS/ROP block inserted (CRLF)"
    } else {
        $idx = $content.IndexOf("Interactive Buttons")
        Write-Host "Target not found. idx=$idx"
        if ($idx -ge 0) { Write-Host $content.Substring($idx, 150) }
    }
}
