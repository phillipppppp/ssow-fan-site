# ============================================================
# Whale World: tests for the login box (tools/world-login.cmd).
#
#   powershell -ExecutionPolicy Bypass -File tools\test-world-login.ps1
#   ... -Picture C:\some\folder     also takes a picture of the main screen with the box on it
#
# This one opens the real box on the real screen for a few seconds,
# because the question is whether you can see it. It is started by the
# desktop, like with a double-click: Windows' own login box was there
# then, but invisible. Saving is tried in a folder of its own, so your
# own login is never read and never changed.
# ============================================================

param([string]$Picture)

$script = Join-Path $PSScriptRoot 'world-login.ps1'
$passed = 0; $failed = 0
function Test($title, $job) {
    try { & $job; $script:passed++; Write-Host "ok    $title" } catch { $script:failed++; Write-Host "FAIL  $title`n        $($_.Exception.Message)" }
}
function Is($yes, $what) { if (-not $yes) { throw $what } }

Add-Type -AssemblyName System.Drawing, UIAutomationClient, UIAutomationTypes
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class Seen { public IntPtr Handle; public string Title; public int Left, Top, Right, Bottom, Dpi, Cloaked, Covered; public bool OnTop, InFront; }
public static class Desk {
    delegate bool Each(IntPtr h, IntPtr l);
    [StructLayout(LayoutKind.Sequential)] public struct Box { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct Spot { public int X, Y; }
    [StructLayout(LayoutKind.Explicit)] struct Key { [FieldOffset(0)] public short Type; [FieldOffset(4)] public int Down; [FieldOffset(8)] public short Times; [FieldOffset(10)] public short Code; [FieldOffset(12)] public short Scan; [FieldOffset(14)] public char Letter; [FieldOffset(16)] public int State; }
    [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr l);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Spot p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint a, uint b, out Box r, uint c);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out Box v, int s);
    [DllImport("kernel32.dll")] static extern bool FreeConsole();
    [DllImport("kernel32.dll")] static extern bool AttachConsole(uint p);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateFile(string n, uint a, uint s, IntPtr x, uint c, uint f, IntPtr t);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool WriteConsoleInput(IntPtr h, Key[] k, int n, out int done);
    /* the main screen without the taskbar, and all of it */
    public static Box Work() { Box r; SystemParametersInfo(48, 0, out r, 0); return r; }
    public static int[] Screen() { return new[] { GetSystemMetrics(0), GetSystemMetrics(1) }; }
    /* the window of a process that is as big as a login box, as Windows knows it; null: there is none */
    public static Seen Find(int process) {
        Seen found = null;
        EnumWindows((h, l) => {
            uint p; GetWindowThreadProcessId(h, out p); Box r;
            if (p != process || !IsWindowVisible(h) || DwmGetWindowAttribute(h, 9, out r, 16) != 0 || r.Right - r.Left < 100 || r.Bottom - r.Top < 100) return true;
            var t = new StringBuilder(200); GetWindowText(h, t, 200);
            found = new Seen { Handle = h, Title = t.ToString(), Left = r.Left, Top = r.Top, Right = r.Right, Bottom = r.Bottom, Dpi = GetDpiForWindow(h), OnTop = (GetWindowLong(h, -20) & 8) != 0, InFront = GetForegroundWindow() == h };
            DwmGetWindowAttribute(h, 14, out found.Cloaked, 4);
            /* nine spots of it: what would a click there hit? */
            for (int i = 1; i < 6; i += 2) for (int k = 1; k < 6; k += 2) { var at = new Spot { X = r.Left + (r.Right - r.Left) * i / 6, Y = r.Top + (r.Bottom - r.Top) * k / 6 }; if (GetAncestor(WindowFromPoint(at), 2) != h) found.Covered++; }
            return false; }, IntPtr.Zero);
        return found;
    }
    /* presses Enter in the black window of a process, for its "Press any key to continue" */
    public static void Enter(int process) {
        FreeConsole(); if (!AttachConsole((uint)process)) return;
        var h = CreateFile("CONIN$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); int n;
        WriteConsoleInput(h, new[] { new Key { Type = 1, Down = 1, Times = 1, Code = 13, Letter = '\r' }, new Key { Type = 1, Down = 0, Times = 1, Code = 13, Letter = '\r' } }, 2, out n); FreeConsole();
    }
}
'@
[void][Desk]::SetProcessDPIAware()

# waits until something is there, at most so many seconds
function Wait($seconds, $what) { $end = (Get-Date).AddSeconds($seconds); do { $r = & $what; if ($r) { return $r }; Start-Sleep -Milliseconds 100 } while ((Get-Date) -lt $end) }
# the login boxes that were started since this test began: never one that was open before
$from = Get-Date
$before = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | ForEach-Object { $_.ProcessId })
function Mine { Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'world-login\.ps1' -and $_.ProcessId -ne $PID -and $before -notcontains $_.ProcessId } | Select-Object -First 1 }

# what you can press and type into, by its name on the screen
$Auto = [Windows.Automation.AutomationElement]
function Part($handle, $name, $kind) {
    $is = New-Object Windows.Automation.AndCondition (New-Object Windows.Automation.PropertyCondition $Auto::NameProperty, $name), (New-Object Windows.Automation.PropertyCondition $Auto::ControlTypeProperty, ([Windows.Automation.ControlType]::$kind))
    $e = $Auto::FromHandle($handle).FindFirst('Descendants', $is)
    if (-not $e) { throw "there is no $kind called '$name'" }
    $e
}
function Press($handle, $name) { (Part $handle $name Button).GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Start-Sleep -Milliseconds 250 }
function Type-In($handle, $name, $text) { (Part $handle $name Edit).GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue($text) }
function Says($handle) { ($Auto::FromHandle($handle).FindAll('Descendants', (New-Object Windows.Automation.PropertyCondition $Auto::ControlTypeProperty, ([Windows.Automation.ControlType]::Text))) | ForEach-Object { $_.Current.Name }) -join ' ' }

# ---------- can you see it? started like with a double-click ----------

$real = Join-Path $env:LOCALAPPDATA 'whale-world\indexer.xml'
$stamp = if (Test-Path $real) { (Get-Item $real).LastWriteTimeUtc } else { 'none' }
$none = 0; $desktop = (New-Object -ComObject Shell.Application).Windows().FindWindowSW(0, 0, 8, [ref]$none, 1)
$desktop.Document.Application.ShellExecute((Join-Path $PSScriptRoot 'world-login.cmd'), '', $PSScriptRoot, 'open', 1)
$run = Wait 20 { Mine }
$box = if ($run) { Wait 20 { [Desk]::Find($run.ProcessId) } }
if ($box) { Start-Sleep -Milliseconds 900; $box = [Desk]::Find($run.ProcessId) }

Test 'the box opens' { Is $run 'world-login.cmd did not start'; Is $box 'there is no box after 20 seconds' }
if ($box) {
    $work = [Desk]::Work(); $screen = [Desk]::Screen(); $wide = ($box.Right - $box.Left) * 96 / $box.Dpi; $high = ($box.Bottom - $box.Top) * 96 / $box.Dpi
    if ($Picture) {
        $p = New-Object Drawing.Bitmap $screen[0], $screen[1]; $g = [Drawing.Graphics]::FromImage($p); $g.CopyFromScreen(0, 0, 0, 0, $p.Size); $p.Save((Join-Path $Picture 'login-screen.png'))
        Write-Host "      the box: $($box.Left),$($box.Top) to $($box.Right),$($box.Bottom) on a screen of $($screen[0]) x $($screen[1])"
    }
    Test 'Windows really draws it' { Is ($box.Cloaked -eq 0) "it is there, but Windows keeps it invisible (cloaked = $($box.Cloaked))" }
    Test 'it is in the centre of the main screen' {
        $x = ($box.Left + $box.Right) / 2 - ($work.Left + $work.Right) / 2; $y = ($box.Top + $box.Bottom) / 2 - ($work.Top + $work.Bottom) / 2
        Is ([Math]::Abs($x) -le 12 -and [Math]::Abs($y) -le 12) "it is $x, $y pixels away from the centre"
        Is ($box.Left -ge $work.Left -and $box.Top -ge $work.Top -and $box.Right -le $work.Right -and $box.Bottom -le $work.Bottom) 'a part of it is not on the screen'
    }
    Test 'it is on top of all other windows, and what you type goes into it' {
        Is $box.OnTop 'other windows can cover it'
        Is ($box.Covered -eq 0) "something lies over it: $($box.Covered) of 9 spots"
        Is $box.InFront 'another window has the keyboard'
    }
    Test 'it has a normal size' { Is ($wide -ge 380 -and $wide -le 700 -and $high -ge 240 -and $high -le 520) "it is $wide x $high" }
    Test 'it can be closed without saving anything' {
        Press $box.Handle 'Cancel'
        Is (Wait 5 { -not (Get-Process -Id $run.ProcessId -ErrorAction SilentlyContinue) }) 'it is still open'
        Is ($stamp -eq $(if (Test-Path $real) { (Get-Item $real).LastWriteTimeUtc } else { 'none' })) 'your own login has changed'
    }
}
if ($run) {                                  # only what this test has started
    Stop-Process -Id $run.ProcessId -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 400
    $black = Get-CimInstance Win32_Process -Filter "ProcessId=$($run.ParentProcessId)"
    if ($black.Name -eq 'cmd.exe' -and $black.CreationDate -ge $from) { [Desk]::Enter($black.ProcessId) }
}

# ---------- does it keep what you type? in a folder of its own ----------

$folder = Join-Path ([IO.Path]::GetTempPath()) ('whale-login-' + [Guid]::NewGuid().ToString('N')); $home_ = $env:LOCALAPPDATA
[void](New-Item -ItemType Directory $folder)
try {
    $env:LOCALAPPDATA = $folder; $file = Join-Path $folder 'whale-world\indexer.xml'; $secret = 'P@ss "w0rd" <&> ' + [char]0xE9 + '-1'
    $own = Start-Process powershell -ArgumentList '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $script + '"') -WindowStyle Hidden -PassThru
    $at = Wait 20 { [Desk]::Find($own.Id) }
    Test 'with an empty field it says so and stays open' {
        Is $at 'there is no box after 20 seconds'
        Press $at.Handle 'Save'
        Is ((Says $at.Handle) -match 'both') "it says: $(Says $at.Handle)"
        Type-In $at.Handle 'Name' 'whale'; Press $at.Handle 'Save'
        Is (-not $own.HasExited -and -not (Test-Path $file)) 'it was saved without a password'
    }
    Test 'what you type is kept, encrypted, and only the gate gets it' {
        Type-In $at.Handle 'Name' '  whale user '; Type-In $at.Handle 'Password' $secret; Press $at.Handle 'Save'
        Is (Wait 5 { $own.HasExited }) 'it is still open'
        Is (Test-Path $file) 'nothing was saved'
        Is (-not (Get-Content $file -Raw).Contains('w0rd')) 'the password can be read in the file'
        $back = & powershell -NoProfile -ExecutionPolicy Bypass -File $script -Read | ConvertFrom-Json
        Is ($back.user -ceq 'whale user' -and $back.password -ceq $secret) "it came back as '$($back.user)' and a password of $($back.password.Length) letters"
    }
    # the same box for OpenSea: only a key
    $key = Join-Path $folder 'whale-world\opensea.xml'
    $own = Start-Process powershell -ArgumentList '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $script + '"'), '-OpenSea' -WindowStyle Hidden -PassThru
    $at = Wait 20 { [Desk]::Find($own.Id) }
    Test 'for OpenSea it asks for a key and for nothing else' {
        Is $at 'there is no box after 20 seconds'
        Is ($at.Title -match 'OpenSea' -and (Says $at.Handle) -match 'OpenSea' -and (Says $at.Handle) -notmatch 'indexer') "it says: $($at.Title) / $(Says $at.Handle)"
        Is ($at.Cloaked -eq 0 -and $at.OnTop -and $at.Covered -eq 0) 'you can not see all of it'
        $named = try { Part $at.Handle 'Name' Edit } catch { $null }; Is (-not $named) 'it asks for a name'
        Press $at.Handle 'Save'; Is ((Says $at.Handle) -match 'paste the key') "it says: $(Says $at.Handle)"
        Type-In $at.Handle 'Key' '  0123456789abcdef0123456789abcdef '; Press $at.Handle 'Save'
        Is (Wait 5 { $own.HasExited }) 'it is still open'
        Is (-not (Get-Content $key -Raw).Contains('0123456789abcdef')) 'the key can be read in the file'
        $back = & powershell -NoProfile -ExecutionPolicy Bypass -File $script -OpenSea -Read | ConvertFrom-Json
        Is ($back.key -ceq '0123456789abcdef0123456789abcdef') "it came back with $($back.key.Length) letters"
        $other = & powershell -NoProfile -ExecutionPolicy Bypass -File $script -Read | ConvertFrom-Json
        Is ($other.user -ceq 'whale user') 'the login for the indexer has changed'
    }
    Test 'and deleted when you want that, each one alone' {
        [void](& powershell -NoProfile -ExecutionPolicy Bypass -File $script -OpenSea -Forget)
        Is (-not (Test-Path $key) -and (Test-Path $file)) 'the wrong one is gone, or none'
        [void](& powershell -NoProfile -ExecutionPolicy Bypass -File $script -Forget)
        Is (-not (Test-Path $file)) 'it is still there'
    }
} finally {
    $env:LOCALAPPDATA = $home_
    if ($own -and -not $own.HasExited) { $own.Kill() }
    Remove-Item $folder -Recurse -Force
}

Write-Host "`n$passed passed, $failed failed"
exit $(if ($failed) { 1 } else { 0 })
