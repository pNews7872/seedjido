# 베드락 전용 서버로 청크 미리 만들기 (서버 폴더에 넣고 실행)
# 실행: 이 파일을 bedrock_server.exe 와 같은 폴더에 두고, 그 폴더에서
#   powershell -ExecutionPolicy Bypass -File pregen.ps1
# 오버월드 -1024~1024, 네더 -512~512 를 10x10 청크 구역 10개씩 불러와서 생성함 (구역 하나는 100청크까지)

$wait = 40          # 구역 묶음마다 기다리는 초 (땅이 덜 생기면 늘리기)
$owR  = 1024        # 오버월드 반경 (블록, 16의 배수여야 함)
$neR  = 512         # 네더 반경 (블록, 16의 배수여야 함)

$p = New-Object System.Diagnostics.Process
$p.StartInfo.FileName = Join-Path $PSScriptRoot "bedrock_server.exe"
$p.StartInfo.WorkingDirectory = $PSScriptRoot
$p.StartInfo.UseShellExecute = $false
$p.StartInfo.RedirectStandardInput = $true
$p.Start() | Out-Null
function Send($c) { $p.StandardInput.WriteLine($c); $p.StandardInput.Flush() }

Write-Host "서버 켜는 중... 30초 기다림"
Start-Sleep 30
Send ""   # 첫 줄에 붙는 BOM 문자 버리기 (Unknown command 오류 한 번은 정상)

function Gen($prefix, $r) {
    $boxes = @()
    for ($x = -$r; $x -lt $r; $x += 160) { for ($z = -$r; $z -lt $r; $z += 160) { $boxes += ,@($x, $z) } }
    $n = 0
    for ($i = 0; $i -lt $boxes.Count; $i += 10) {
        $batch = $boxes[$i..([Math]::Min($i + 9, $boxes.Count - 1))]
        $k = 0
        foreach ($b in $batch) {
            $x2 = $b[0] + 159; $z2 = $b[1] + 159
            Send "$prefix tickingarea add $($b[0]) 0 $($b[1]) $x2 0 $z2 g$k"
            $k++
        }
        $n += $batch.Count
        Write-Host "$prefix 구역 $n / $($boxes.Count)"
        Start-Sleep $wait
        Send "$prefix tickingarea remove_all"
        Send "save hold"; Start-Sleep 3; Send "save resume"   # 묶음마다 저장
        Start-Sleep 2
    }
}

Gen "" $owR
Gen "execute in nether run" $neR

Write-Host "저장하고 끄는 중..."
Send "save hold"
Start-Sleep 5
Send "save resume"
Start-Sleep 3
Send "stop"
$p.StandardInput.Close()
if (-not $p.WaitForExit(60000)) { Write-Host "서버가 안 꺼져서 강제로 끔 (저장은 이미 끝남)"; $p.Kill() }
Write-Host "끝. worlds 폴더의 월드를 압축해서 보내 주세요."
