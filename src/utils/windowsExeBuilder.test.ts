import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOneClickBootstrapScript,
  buildPe64InstallerStub,
  buildPowerShellCommandLine,
  buildWindowsSelfExtractingExe,
  parsePe64HeaderSummary,
  PE64_STUB_BYTE_LENGTH,
} from './windowsExeBuilder';
import { WINDOWS_INSTALLER_ROOT_DIR } from './windowsInstallerKit';

test('buildPe64InstallerStub emits a spec-compliant Windows PE32+ x64 executable', () => {
  const stub = buildPe64InstallerStub({ timestampSec: 1760000000 });
  assert.equal(stub.length, PE64_STUB_BYTE_LENGTH);

  const summary = parsePe64HeaderSummary(stub);
  assert.equal(summary.dosMagic, 'MZ');
  assert.equal(summary.eLfanew, 0x80);
  assert.equal(summary.peSignature, 'PE\0\0');
  assert.equal(summary.machine, 0x8664); // AMD64
  assert.equal(summary.optionalMagic, 0x020b); // PE32+
  assert.equal(summary.numberOfSections, 3);
  assert.equal(summary.addressOfEntryPoint, 0x1000);
  assert.equal(summary.imageBase, 0x0000000140000000n);
  assert.equal(summary.sectionAlignment, 0x1000);
  assert.equal(summary.fileAlignment, 0x200);
  assert.equal(summary.subsystem, 2); // IMAGE_SUBSYSTEM_WINDOWS_GUI
  assert.equal(summary.dllCharacteristics & 0x0140, 0x0140); // DYNAMIC_BASE | NX_COMPAT
  assert.equal(summary.stubByteLength, PE64_STUB_BYTE_LENGTH);

  // Verify sections
  assert.deepEqual(
    summary.sections.map((s) => s.name),
    ['.text', '.rdata', '.data']
  );
  assert.equal(summary.sections[0].virtualAddress, 0x1000);
  assert.equal(summary.sections[1].virtualAddress, 0x2000);
  assert.equal(summary.sections[2].virtualAddress, 0x3000);

  // Verify KERNEL32.dll imports
  assert.equal(summary.importedDll, 'KERNEL32.dll');
  assert.deepEqual(summary.importedFunctions, [
    'GetModuleFileNameW',
    'SetEnvironmentVariableW',
    'CreateProcessW',
    'WaitForSingleObject',
    'CloseHandle',
    'ExitProcess',
  ]);
});

test('embedded .data command line decodes to hardened silent GUI one-click installer script', () => {
  const stub = buildPe64InstallerStub({ rootFolderName: WINDOWS_INSTALLER_ROOT_DIR });
  const summary = parsePe64HeaderSummary(stub);
  const textSec = summary.sections[0];
  const rawText = stub.subarray(textSec.pointerToRawData, textSec.pointerToRawData + textSec.virtualSize);
  // Verify CREATE_NO_WINDOW (0x08000000) is passed as dwCreationFlags to CreateProcessW
  assert.ok(
    rawText.includes(Buffer.from([0x48, 0xc7, 0x44, 0x24, 0x28, 0x00, 0x00, 0x00, 0x08])),
    'Expected CREATE_NO_WINDOW creation flags in .text'
  );

  const dataSec = summary.sections[2];
  const rawData = stub.subarray(dataSec.pointerToRawData, dataSec.pointerToRawData + dataSec.sizeOfRawData);

  // Decode UTF-16LE null-terminated command line
  let endBytes = rawData.length;
  for (let i = 0; i + 1 < rawData.length; i += 2) {
    if (rawData[i] === 0 && rawData[i + 1] === 0) {
      endBytes = i;
      break;
    }
  }
  assert.ok(endBytes < dataSec.sizeOfRawData - 256, 'Expected comfortable .data buffer headroom');
  const cmdLine = rawData.subarray(0, endBytes).toString('utf16le');
  assert.equal(cmdLine, buildPowerShellCommandLine(WINDOWS_INSTALLER_ROOT_DIR));
  assert.ok(cmdLine.startsWith('powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand '));

  const encoded = cmdLine.split('-EncodedCommand ')[1];
  const decodedScript = Buffer.from(encoded, 'base64').toString('utf16le');
  assert.equal(decodedScript, buildOneClickBootstrapScript(WINDOWS_INSTALLER_ROOT_DIR));
  assert.ok(decodedScript.includes('$env:TRGVC_INSTALLER_EXE'));
  assert.ok(decodedScript.includes('GetFullPath'));
  assert.ok(decodedScript.includes('StartsWith($r,[StringComparison]::OrdinalIgnoreCase)'));
  assert.ok(decodedScript.includes(`${WINDOWS_INSTALLER_ROOT_DIR}\\windows\\setup-gui.ps1`));
  assert.ok(decodedScript.includes(`${WINDOWS_INSTALLER_ROOT_DIR}\\windows\\install.ps1`));
  assert.ok(decodedScript.includes('-Unattended'));
  assert.ok(decodedScript.includes('MessageBox'));
});

test('buildWindowsSelfExtractingExe appends a valid offset-adjusted PKZIP archive after the PE stub', () => {
  const installScript = Buffer.from('Write-Host "Installing TRGVC Studio"\r\n', 'utf8');
  const pkgJson = Buffer.from('{"name":"trgvc-studio","version":"2.0.0"}', 'utf8');

  const exe = buildWindowsSelfExtractingExe([
    { name: `${WINDOWS_INSTALLER_ROOT_DIR}/windows/install.ps1`, data: installScript },
    { name: `${WINDOWS_INSTALLER_ROOT_DIR}/package.json`, data: pkgJson },
  ]);

  // Starts with valid PE32+ header
  const summary = parsePe64HeaderSummary(exe);
  assert.equal(summary.dosMagic, 'MZ');
  assert.equal(summary.peSignature, 'PE\0\0');

  // Local file header begins immediately after the PE stub
  assert.equal(exe.readUInt32LE(PE64_STUB_BYTE_LENGTH), 0x04034b50);

  // EOCD at the end points to Central Directory at exact file-relative offset >= PE64_STUB_BYTE_LENGTH
  const eocdOffset = exe.length - 22;
  assert.equal(exe.readUInt32LE(eocdOffset), 0x06054b50);
  assert.equal(exe.readUInt16LE(eocdOffset + 10), 2);

  const cdOffset = exe.readUInt32LE(eocdOffset + 16);
  assert.ok(cdOffset > PE64_STUB_BYTE_LENGTH);
  assert.equal(exe.readUInt32LE(cdOffset), 0x02014b50);

  // First central directory entry points directly to PE64_STUB_BYTE_LENGTH local file header
  const firstLocalHeaderOffset = exe.readUInt32LE(cdOffset + 42);
  assert.equal(firstLocalHeaderOffset, PE64_STUB_BYTE_LENGTH);
  assert.equal(exe.readUInt32LE(firstLocalHeaderOffset), 0x04034b50);
});
