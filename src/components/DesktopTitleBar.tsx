/**
 * Legacy export kept as a no-op because the native Windows Electron titlebar
 * (drag region, double-click maximize, and 44px caption overlay) is now
 * seamlessly unified into TopHeader.tsx so the app never renders duplicate bars.
 */
export function DesktopTitleBar(_props: {
  projectTitle?: string;
  onOpenApiKeySettings?: () => void;
}) {
  return null;
}
