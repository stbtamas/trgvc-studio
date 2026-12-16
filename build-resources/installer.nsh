; Custom Electron Builder NSIS hooks for TRGVC Studio
; - Enables crisp Windows 10/11 HiDPI rendering (ManifestDPIAware true) and studio branding
; - Adds modern branded Welcome & Finish wizard pages (automatically skipped on silent in-place updates)
; - Preserves user login session (IndexedDB/Local Storage/Cookies/Preferences) and .env across in-place updates
; - Migrates/protects existing profile even when upgrading from older builds whose uninstaller cleared AppData
; - Preserves desktop/taskbar shortcuts during in-place updates (${isUpdated})
; - Performs clean AppData removal ONLY on explicit user uninstall (${IfNot} ${isUpdated})

!macro customHeader
  ManifestDPIAware true
  BrandingText "TRGVC Studio v${VERSION}"
!macroend

!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !define MUI_WELCOMEPAGE_TITLE "Welcome to ${PRODUCT_NAME}"
  !define MUI_WELCOMEPAGE_TITLE_3LINES
  !define MUI_WELCOMEPAGE_TEXT "Install ${PRODUCT_NAME} v${VERSION} - the native Windows desktop workstation for beat-reactive audio visualization, mastering, multi-track video editing, photo darkroom, and synced lyric videos.$\r$\n$\r$\n- Standalone native Windows app (zero browser dependencies)$\r$\n- Hardware-accelerated 4K/HEVC export & offline audio engine$\r$\n- One-click in-place updates that preserve your account & settings$\r$\n$\r$\nClick Next to choose your installation options."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !define MUI_FINISHPAGE_RUN_TEXT "Launch ${PRODUCT_NAME} now"
  !endif
  !define MUI_FINISHPAGE_TITLE "${PRODUCT_NAME} is Ready"
  !define MUI_FINISHPAGE_TITLE_3LINES
  !define MUI_FINISHPAGE_TEXT "${PRODUCT_NAME} v${VERSION} has been installed on your computer.$\r$\n$\r$\nLaunch it anytime from your Desktop or Start Menu. To enable AI Studio features, configure your Gemini API key in-app or via Start Menu > TRGVC Studio > Configure Gemini API Key.$\r$\n$\r$\nClick Finish to close Setup."
  !insertmacro MUI_PAGE_FINISH
!macroend

!macro customInit
  ; Safety backup BEFORE any previous version's uninstaller runs during an upgrade:
  ; protects Firebase Auth IndexedDB, Local Storage, Cookies, Preferences, and .env
  IfFileExists "$APPDATA\TRGVC Studio\*.*" 0 skipProfileBackup
    RMDir /r "$TEMP\trgvc-upgrade-profile-backup"
    CreateDirectory "$TEMP\trgvc-upgrade-profile-backup"
    CopyFiles /SILENT "$APPDATA\TRGVC Studio\.env" "$TEMP\trgvc-upgrade-profile-backup"
    CopyFiles /SILENT "$APPDATA\TRGVC Studio\Preferences" "$TEMP\trgvc-upgrade-profile-backup"
    CopyFiles /SILENT "$APPDATA\TRGVC Studio\Local State" "$TEMP\trgvc-upgrade-profile-backup"
    IfFileExists "$APPDATA\TRGVC Studio\IndexedDB\*.*" 0 +3
      CreateDirectory "$TEMP\trgvc-upgrade-profile-backup\IndexedDB"
      CopyFiles /SILENT "$APPDATA\TRGVC Studio\IndexedDB\*.*" "$TEMP\trgvc-upgrade-profile-backup\IndexedDB"
    IfFileExists "$APPDATA\TRGVC Studio\Local Storage\*.*" 0 +3
      CreateDirectory "$TEMP\trgvc-upgrade-profile-backup\Local Storage"
      CopyFiles /SILENT "$APPDATA\TRGVC Studio\Local Storage\*.*" "$TEMP\trgvc-upgrade-profile-backup\Local Storage"
    IfFileExists "$APPDATA\TRGVC Studio\Network\*.*" 0 +3
      CreateDirectory "$TEMP\trgvc-upgrade-profile-backup\Network"
      CopyFiles /SILENT "$APPDATA\TRGVC Studio\Network\*.*" "$TEMP\trgvc-upgrade-profile-backup\Network"
    IfFileExists "$APPDATA\TRGVC Studio\Session Storage\*.*" 0 +3
      CreateDirectory "$TEMP\trgvc-upgrade-profile-backup\Session Storage"
      CopyFiles /SILENT "$APPDATA\TRGVC Studio\Session Storage\*.*" "$TEMP\trgvc-upgrade-profile-backup\Session Storage"
  skipProfileBackup:
!macroend

!macro customInstall
  ; Restore user login/profile backup if an older version's uninstaller wiped %APPDATA%\TRGVC Studio
  CreateDirectory "$APPDATA\TRGVC Studio"
  IfFileExists "$TEMP\trgvc-upgrade-profile-backup\*.*" 0 skipProfileRestore
    IfFileExists "$APPDATA\TRGVC Studio\.env" +2 0
      CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\.env" "$APPDATA\TRGVC Studio"
    IfFileExists "$APPDATA\TRGVC Studio\Preferences" +2 0
      CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\Preferences" "$APPDATA\TRGVC Studio"
    IfFileExists "$APPDATA\TRGVC Studio\Local State" +2 0
      CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\Local State" "$APPDATA\TRGVC Studio"
    IfFileExists "$APPDATA\TRGVC Studio\IndexedDB\*.*" +4 0
      IfFileExists "$TEMP\trgvc-upgrade-profile-backup\IndexedDB\*.*" 0 +3
        CreateDirectory "$APPDATA\TRGVC Studio\IndexedDB"
        CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\IndexedDB\*.*" "$APPDATA\TRGVC Studio\IndexedDB"
    IfFileExists "$APPDATA\TRGVC Studio\Local Storage\*.*" +4 0
      IfFileExists "$TEMP\trgvc-upgrade-profile-backup\Local Storage\*.*" 0 +3
        CreateDirectory "$APPDATA\TRGVC Studio\Local Storage"
        CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\Local Storage\*.*" "$APPDATA\TRGVC Studio\Local Storage"
    IfFileExists "$APPDATA\TRGVC Studio\Network\*.*" +4 0
      IfFileExists "$TEMP\trgvc-upgrade-profile-backup\Network\*.*" 0 +3
        CreateDirectory "$APPDATA\TRGVC Studio\Network"
        CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\Network\*.*" "$APPDATA\TRGVC Studio\Network"
    IfFileExists "$APPDATA\TRGVC Studio\Session Storage\*.*" +4 0
      IfFileExists "$TEMP\trgvc-upgrade-profile-backup\Session Storage\*.*" 0 +3
        CreateDirectory "$APPDATA\TRGVC Studio\Session Storage"
        CopyFiles /SILENT "$TEMP\trgvc-upgrade-profile-backup\Session Storage\*.*" "$APPDATA\TRGVC Studio\Session Storage"
    RMDir /r "$TEMP\trgvc-upgrade-profile-backup"
  skipProfileRestore:

  CreateDirectory "$SMPROGRAMS\TRGVC Studio"
  IfFileExists "$INSTDIR\resources\windows\configure-api-key-silent.vbs" 0 +2
    CreateShortCut "$SMPROGRAMS\TRGVC Studio\Configure Gemini API Key.lnk" \
      "$SYSDIR\wscript.exe" \
      '"$INSTDIR\resources\windows\configure-api-key-silent.vbs"' \
      "$INSTDIR\resources\windows\trgvc-studio.ico" 0 \
      SW_SHOWNORMAL "" "Add, update, or remove your Gemini API key for AI Studio features"

  ; Preserve any existing user .env in writable %APPDATA%; create clean template on first install
  IfFileExists "$APPDATA\TRGVC Studio\.env" skipEnvInit 0
    IfFileExists "$INSTDIR\resources\.env.example" 0 skipEnvInit
      CopyFiles /SILENT "$INSTDIR\resources\.env.example" "$APPDATA\TRGVC Studio\.env"
  skipEnvInit:
!macroend

!macro customUnInstall
  ; During an in-place upgrade (${isUpdated}), NEVER delete shortcuts, pinned icons, or user profile/login data!
  ${IfNot} ${isUpdated}
    Delete "$SMPROGRAMS\TRGVC Studio\Configure Gemini API Key.lnk"
    RMDir "$SMPROGRAMS\TRGVC Studio"
    ; Remove persisted studio settings, Chromium storage, caches, logs, and config only on true uninstall
    RMDir /r "$APPDATA\TRGVC Studio"
    RMDir /r "$APPDATA\trgvc-studio"
    RMDir /r "$LOCALAPPDATA\TRGVC Studio"
    RMDir /r "$LOCALAPPDATA\trgvc-studio"
    RMDir /r "$LOCALAPPDATA\trgvc-studio-updater"
  ${EndIf}
!macroend
