# Tạo / thu hồi mã mời vào thư viện chung.
#   Tạo mã:      powershell -File .\scripts\invite.ps1 -Name "Minh"
#   Mã chủ:      powershell -File .\scripts\invite.ps1 -Name "Đạt" -Owner
#   Thu hồi:     powershell -File .\scripts\invite.ps1 -Remove "Minh"
#   Xem danh sách: powershell -File .\scripts\invite.ps1 -List
#
# Mã gốc chỉ hiện MỘT LẦN ở đây. Cloudflare chỉ giữ bản băm SHA-256 (không ai đọc ngược ra mã được).
# Danh sách bản băm lưu ở access-keys.json trong thư mục CHA của repo (ngoài repo, không đưa lên GitHub).
# Chuyển máy: chép access-keys.json sang thư mục cha của repo trên máy mới. Thiếu file này script sẽ không cho sửa,
# vì ghi đè lên Cloudflare sẽ làm mất hết mã của bạn bè.
param([string]$Name, [switch]$Owner, [string]$Remove, [switch]$List, [switch]$Fresh)
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8     # gõ được tên có dấu
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$repo = Split-Path $PSScriptRoot -Parent
$store = Join-Path (Split-Path $repo -Parent) 'access-keys.json'
$portable = Join-Path (Split-Path $repo -Parent) '.tools\node\node.exe'
$node = if (Test-Path $portable) { $portable } else { (Get-Command node -ErrorAction SilentlyContinue).Source }
$keys = @{}
if (Test-Path $store) {
  (Get-Content $store -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $keys[$_.Name] = $_.Value }
} elseif (-not $Fresh) {
  "Không thấy $store"
  'Máy mới: chép file access-keys.json từ máy cũ vào đúng chỗ trên rồi chạy lại.'
  'Cố tình làm lại từ đầu (MỌI mã cũ sẽ hết hiệu lực): thêm -Fresh.'
  exit 1
}

if ($List) {
  if (-not $keys.Count) { 'Chưa có mã mời nào.' } else { $keys.Values | ForEach-Object { '- {0}{1}' -f $_.name, $(if ($_.owner) { ' (chủ thư viện)' }) } }
  exit 0
}
if (-not $Name -and -not $Remove) {
  $Name = (Read-Host 'Tên hiển thị của người được mời (vd. Đạt, Minh)').Trim()
  if (-not $Name) { 'Chưa nhập tên.'; exit 1 }
}
if ($Remove) {
  $hit = @($keys.Keys | Where-Object { $keys[$_].name -eq $Remove })
  if (-not $hit.Count) { "Không có ai tên '$Remove'."; exit 1 }
  $hit | ForEach-Object { $keys.Remove($_) }
  "Đã thu hồi mã của $Remove."
} elseif ($Name) {
  if (@($keys.Values | Where-Object { $_.name -eq $Name }).Count) { "Đã có người tên '$Name'. Hãy -Remove trước hoặc dùng tên khác."; exit 1 }
  $bytes = New-Object byte[] 18
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $code = 'nhac-' + ([Convert]::ToBase64String($bytes) -replace '\+', 'x' -replace '/', 'y' -replace '=', '')
  $sha = [Security.Cryptography.SHA256]::Create()
  $hash = -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($code)) | ForEach-Object { $_.ToString('x2') })
  $keys[$hash] = [ordered]@{ name = $Name; owner = [bool]$Owner }
} else { Get-Content $PSCommandPath -TotalCount 8; exit 0 }

# Lưu danh sách và cập nhật lên Cloudflare
$json = ($keys | ConvertTo-Json -Compress -Depth 3)
if (-not $keys.Count) { $json = '{}' }
[IO.File]::WriteAllText($store, $json, (New-Object Text.UTF8Encoding $false))
if (-not $node) { 'Không tìm thấy Node. Cài Node 20+ rồi chạy lại.'; exit 1 }
$env:PATH = (Split-Path $node) + ';' + $env:PATH
Set-Location $repo
$tmp = [IO.Path]::GetTempFileName()
[IO.File]::WriteAllText($tmp, $json, (New-Object Text.UTF8Encoding $false))
cmd /c "`"$node`" node_modules\wrangler\bin\wrangler.js secret put ACCESS_KEYS < `"$tmp`"" | Select-String 'Success|ERROR'
Remove-Item $tmp

if ($code) {
  ''
  '================ MÃ MỜI ================'
  "  Người dùng : $Name$(if ($Owner) { ' (chủ thư viện)' })"
  "  Mã        : $code"
  '  Mở app    : https://nhac.lethiendat0505.workers.dev'
  '========================================'
  'Mã chỉ hiện một lần này. Gửi riêng cho người đó (Zalo/Messenger), đừng đăng công khai.'
}
