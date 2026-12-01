; KaraokeLink installer hooks (Tauri NSIS).
;
; Built-in Wi-Fi: Windows usually classifies the PC's own Wi-Fi (Wi-Fi Direct / Mobile hotspot,
; served by Internet Connection Sharing on 192.168.137.0/24) as a Public network, while the
; first-run firewall prompt only allows KaraokeLink on Private networks. This rule allows the app
; on Public networks *only* for phones on that hotspot subnet, so ordinary public Wi-Fi (cafes,
; hotels) stays blocked.
;
; The installer runs per user without admin rights, so netsh is started elevated (one UAC prompt)
; and only when the rule is missing: updates that find the rule do not prompt again. If the user
; declines, the app still explains the Public-network case and opens the firewall settings.
; The rule is not removed on uninstall (updates may run the old uninstaller, which would prompt
; twice); it only matches this program's path, so it does nothing once the app is gone.

!define KL_FW_RULE "KaraokeLink built-in Wi-Fi"

!macro NSIS_HOOK_POSTINSTALL
  Push $0
  Push $1
  nsExec::ExecToStack '"$SYSDIR\netsh.exe" advfirewall firewall show rule name="${KL_FW_RULE}"'
  Pop $0 ; exit code: 0 = a rule with this name exists
  Pop $1 ; output (unused)
  StrCmp $0 "0" kl_fw_done 0
    DetailPrint "Allowing KaraokeLink on its built-in Wi-Fi (192.168.137.0/24) in Windows Firewall"
    ExecShell "runas" "$SYSDIR\netsh.exe" 'advfirewall firewall add rule name="${KL_FW_RULE}" dir=in action=allow program="$INSTDIR\${MAINBINARYNAME}.exe" profile=public remoteip=192.168.137.0/24 enable=yes' SW_HIDE
  kl_fw_done:
  Pop $1
  Pop $0
!macroend
