# ============================================================
# The login for the SSoW indexer, for Whale World's gate.
#
#   Double-click tools/world-login.cmd: a small window in the middle of
#   the main screen asks for the name and the password. Windows encrypts
#   them for your user account and keeps them outside of this folder, so
#   they can never get into the repo or OneDrive. Nobody sees them in a
#   chat.
#
#   -Read    for tools/world-phone.js: hands them to the gate
#   -Forget  deletes them again
# ============================================================

param([switch]$Read, [switch]$Forget)

$file = Join-Path $env:LOCALAPPDATA 'whale-world\indexer.xml'

if ($Read) {
    if (Test-Path $file) {
        $login = (Import-Clixml $file).GetNetworkCredential()
        @{ user = $login.UserName; password = $login.Password } | ConvertTo-Json -Compress
    }
    exit
}
if ($Forget) {
    if (Test-Path $file) { Remove-Item $file }
    Write-Host 'The login is deleted.'
    exit
}

# A window of our own, which belongs to no other window. Windows has a login box too (Get-Credential), but it hangs on
# the window of the program that started PowerShell. After a double-click that is an invisible one of the Explorer, and
# what belongs to an invisible window is not drawn either.
Add-Type -AssemblyName PresentationFramework
$box = [Windows.Markup.XamlReader]::Parse(@'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Login for the SSoW indexer" Width="480" Height="352" ResizeMode="NoResize" Topmost="True" FontFamily="Segoe UI" FontSize="14"
        Background="{x:Static SystemColors.WindowBrush}" Foreground="{x:Static SystemColors.WindowTextBrush}">
    <StackPanel Margin="26,20,26,0">
        <TextBlock FontSize="17" FontWeight="SemiBold" TextWrapping="Wrap">Name and password for the SSoW indexer</TextBlock>
        <TextBlock Margin="0,5,0,12" TextWrapping="Wrap">For indexer.secretsocietyofwhales.com. Windows keeps them encrypted on this computer, only for you.</TextBlock>
        <Label Target="{Binding ElementName=User}" Padding="0,0,0,4">_Name</Label>
        <TextBox x:Name="User" AutomationProperties.Name="Name" Height="34" Padding="7,0" VerticalContentAlignment="Center" />
        <Label Target="{Binding ElementName=Pass}" Padding="0,0,0,4" Margin="0,10,0,0">_Password</Label>
        <PasswordBox x:Name="Pass" AutomationProperties.Name="Password" Height="34" Padding="7,0" VerticalContentAlignment="Center" />
        <TextBlock x:Name="Say" Height="22" Margin="0,8,0,4" FontWeight="SemiBold" />
        <StackPanel Orientation="Horizontal" HorizontalAlignment="Right">
            <Button x:Name="Save" IsDefault="True" Width="104" Height="34">Save</Button>
            <Button IsCancel="True" Width="104" Height="34" Margin="10,0,0,0">Cancel</Button>
        </StackPanel>
    </StackPanel>
</Window>
'@)
$user = $box.FindName('User'); $pass = $box.FindName('Pass')
$main = [Windows.SystemParameters]::WorkArea                      # the main screen, without the taskbar
$box.Left = $main.Left + ($main.Width - $box.Width) / 2
$box.Top = $main.Top + ($main.Height - $box.Height) / 2
$box.Add_ContentRendered({ [void]$box.Activate(); [void]$user.Focus() })
$box.FindName('Save').Add_Click({
    if ($user.Text.Trim() -and $pass.SecurePassword.Length) { $box.DialogResult = $true; return }
    $box.FindName('Say').Text = 'Please type both, the name and the password.'
    if ($user.Text.Trim()) { [void]$pass.Focus() } else { [void]$user.Focus() }
})
Write-Host 'The login box is in the middle of your main screen.'
if (-not $box.ShowDialog()) { Write-Host 'Nothing was saved.'; exit }
$login = New-Object Management.Automation.PSCredential $user.Text.Trim(), $pass.SecurePassword
New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
$login | Export-Clixml $file
Write-Host 'Saved, only for you on this computer. Start Whale World again to use it.'
