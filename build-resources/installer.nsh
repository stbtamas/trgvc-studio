; Custom Electron Builder NSIS hooks for TRGVC Studio
; - Adds Start Menu shortcut for Configure Gemini API Key
; - Initializes local .env from .env.example on fresh install while preserving existing .env on upgrades

!macro customInstall
  CreateDirectory "$SMPROGRAMS\TRGVC Studio"
  IfFileExists "$INSTDIR\resources\windows\configure-api-key-silent.vbs" 0 +2
    CreateShortCut "$SMPROGRAMS\TRGVC Studio\Configure Gemini API Key.lnk" \
      "$SYSDIR\wscript.exe" \
      '"$INSTDIR\resources\windows\configure-api-key-silent.vbs"' \
      "$INSTDIR\resources\windows\trgvc-studio.ico" 0 \
      SW_SHOWNORMAL "" "Add, update, or remove your Gemini API key for AI Studio features"

  ; Preserve any existing user .env in writable %APPDATA%; create clean template on first install
  CreateDirectory "$APPDATA\TRGVC Studio"
  IfFileExists "$APPDATA\TRGVC Studio\.env" skipEnvInit 0
    IfFileExists "$INSTDIR\resources\.env.example" 0 skipEnvInit
      CopyFiles /SILENT "$INSTDIR\resources\.env.example" "$APPDATA\TRGVC Studio\.env"
  skipEnvInit:
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\TRGVC Studio\Configure Gemini API Key.lnk"
  RMDir "$SMPROGRAMS\TRGVC Studio"
  ; Remove all persisted studio settings, Chromium storage, caches, logs, and config on uninstall
  RMDir /r "$APPDATA\TRGVC Studio"
  RMDir /r "$APPDATA\trgvc-studio"
  RMDir /r "$LOCALAPPDATA\TRGVC Studio"
  RMDir /r "$LOCALAPPDATA\trgvc-studio"
  RMDir /r "$LOCALAPPDATA\trgvc-studio-updater"
!macroend
