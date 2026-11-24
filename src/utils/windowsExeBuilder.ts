import { createZipBuffer, type ZipEntryInput } from './zipBuilder';
import { WINDOWS_INSTALLER_ROOT_DIR } from './windowsInstallerKit';

/**
 * Spec-compliant Windows PE32+ (AMD64 / x64) one-click self-extracting installer builder.
 *
 * Produces a genuine Windows PE32+ executable (`installer.exe`) with:
 * - Valid DOS header (`MZ`) + DOS stub + `PE\0\0` header + PE32+ Optional Header (`0x020B`)
 * - ASLR (`DYNAMIC_BASE`) & DEP (`NX_COMPAT`) compatible position-independent x64 machine code
 * - Standard `KERNEL32.dll` Import Directory (`GetModuleFileNameW`, `SetEnvironmentVariableW`,
 *   `CreateProcessW`, `WaitForSingleObject`, `CloseHandle`, `ExitProcess`)
 * - Silent `CREATE_NO_WINDOW` launch of embedded PowerShell bootstrap (`-EncodedCommand`) that
 *   opens `installer.exe` with shared read access, extracts the appended ZIP payload into
 *   `%TEMP%\VEXORA-Setup-<pid>` with canonical path-traversal validation, launches the native
 *   GUI setup (`windows\setup-gui.ps1`, falling back to `windows\install.ps1 -Unattended`),
 *   and removes temporary staging files on completion.
 * - Appended PKZIP payload whose Central Directory & EOCD offsets are shifted by the PE stub
 *   length so every standard ZIP reader (including .NET `System.IO.Compression.ZipArchive`)
 *   can read `installer.exe` directly without offset errors.
 */

const FILE_ALIGNMENT = 0x200;
const SECTION_ALIGNMENT = 0x1000;
const IMAGE_BASE = 0x0000000140000000n;

const TEXT_RVA = 0x1000;
const TEXT_RAW_OFFSET = 0x0200;
const TEXT_RAW_SIZE = 0x0200;

const RDATA_RVA = 0x2000;
const RDATA_RAW_OFFSET = 0x0400;
const RDATA_RAW_SIZE = 0x0200;

const DATA_RVA = 0x3000;
const DATA_RAW_OFFSET = 0x0600;
const DATA_RAW_SIZE = 0x2000; // 8192 bytes (4096 WCHARs) for writable UTF-16LE PowerShell command line
const DATA_VIRTUAL_SIZE = 0x4100; // Extra RAM tail zero-initialized by Windows loader

// Offsets inside .data (virtual memory RVAs)
const CMDLINE_RVA = DATA_RVA + 0x0000; // 8192 bytes (4096 WCHARs) writable command line
const EXE_PATH_BUF_RVA = DATA_RVA + 0x2000; // 8192 bytes (4096 WCHARs) for GetModuleFileNameW
const STARTUP_INFO_RVA = DATA_RVA + 0x4000; // 104 bytes STARTUPINFOW
const PROC_INFO_RVA = DATA_RVA + 0x4080; // 24 bytes PROCESS_INFORMATION

const SIZE_OF_IMAGE = 0x8000; // DATA_RVA (0x3000) + alignUp(0x4100, 0x1000) = 0x8000
export const PE64_STUB_BYTE_LENGTH = DATA_RAW_OFFSET + DATA_RAW_SIZE; // 0x2600 = 9728 bytes

const ENV_VAR_NAME = 'VEXORA_INSTALLER_EXE';

const KERNEL32_IMPORTS = [
  'GetModuleFileNameW',
  'SetEnvironmentVariableW',
  'CreateProcessW',
  'WaitForSingleObject',
  'CloseHandle',
  'ExitProcess',
] as const;

export interface BuildWindowsExeOptions {
  /** Root folder inside the embedded ZIP archive containing `windows/install.ps1`. */
  rootFolderName?: string;
  /** Optional build timestamp (defaults to current time). */
  timestampSec?: number;
}

export interface Pe64HeaderSummary {
  dosMagic: string;
  eLfanew: number;
  peSignature: string;
  machine: number;
  numberOfSections: number;
  optionalMagic: number;
  addressOfEntryPoint: number;
  imageBase: bigint;
  sectionAlignment: number;
  fileAlignment: number;
  sizeOfImage: number;
  sizeOfHeaders: number;
  subsystem: number;
  dllCharacteristics: number;
  importDirectoryRva: number;
  importDirectorySize: number;
  iatDirectoryRva: number;
  iatDirectorySize: number;
  sections: Array<{
    name: string;
    virtualSize: number;
    virtualAddress: number;
    sizeOfRawData: number;
    pointerToRawData: number;
    characteristics: number;
  }>;
  importedDll: string;
  importedFunctions: string[];
  stubByteLength: number;
}

/**
 * Builds the PowerShell one-click bootstrap script run by `installer.exe`.
 * Uses `[IO.File]::Open($exe, 'Open', 'Read', 'ReadWrite')` + `ZipArchive`
 * with canonical path confinement so extracting from the currently executing `.exe`
 * never hits a file sharing lock or directory traversal path.
 */
export function buildOneClickBootstrapScript(
  rootFolderName: string = WINDOWS_INSTALLER_ROOT_DIR
): string {
  const safeRoot = rootFolderName.replace(/[^A-Za-z0-9._ -]/g, '').trim();
  return [
    "$ErrorActionPreference='Stop'",
    '$t=$null',
    'try{',
    'Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem',
    '$x=$env:VEXORA_INSTALLER_EXE',
    "if(!$x -or !(Test-Path -Lit $x)){throw 'Unable to locate setup.exe.'}",
    "$t=Join-Path $env:TEMP ('VEXORA-Setup-'+$PID)",
    '[IO.Directory]::CreateDirectory($t)|Out-Null',
    "$r=([IO.Path]::GetFullPath($t)).TrimEnd('\\')+'\\'",
    "$f=[IO.File]::Open($x,'Open','Read','ReadWrite')",
    'try{',
    "$z=New-Object IO.Compression.ZipArchive($f,'Read')",
    'try{',
    'foreach($e in $z.Entries){',
    'if(!$e.Name){continue}',
    "$d=[IO.Path]::GetFullPath((Join-Path $t ($e.FullName -replace '/','\\')))",
    "if(!$d.StartsWith($r,[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe archive path.'}",
    '$p=Split-Path $d',
    'if($p){[IO.Directory]::CreateDirectory($p)|Out-Null}',
    '[IO.Compression.ZipFileExtensions]::ExtractToFile($e,$d,$true)',
    '}',
    '}finally{$z.Dispose()}',
    '}finally{$f.Dispose()}',
    `$g=Join-Path $t '${safeRoot}\\windows\\setup-gui.ps1'`,
    `$s=Join-Path $t '${safeRoot}\\windows\\install.ps1'`,
    "if(Test-Path -Lit $g){& $g}elseif(Test-Path -Lit $s){& $s -Unattended}else{throw 'Setup script missing.'}",
    '}catch{',
    '$m=$_.Exception.Message',
    "try{Add-Type -AssemblyName System.Windows.Forms;[Windows.Forms.MessageBox]::Show($m,'VEXORA Studio by TRGVC Installer',0,16)|Out-Null}catch{}",
    'exit 1',
    '}finally{',
    'if($t -and (Test-Path -Lit $t)){Remove-Item -Lit $t -Recurse -Force -EA 0}',
    '}',
  ].join(';');
}

/**
 * Encodes the PowerShell command line passed to `CreateProcessW`.
 */
export function buildPowerShellCommandLine(
  rootFolderName: string = WINDOWS_INSTALLER_ROOT_DIR
): string {
  const script = buildOneClickBootstrapScript(rootFolderName);
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`;
}

function buildRdataSection(): {
  buffer: Buffer;
  importDirRva: number;
  importDirSize: number;
  iatRva: number;
  iatSize: number;
  iatSlotRvas: Record<(typeof KERNEL32_IMPORTS)[number], number>;
  envVarNameRva: number;
  virtualSize: number;
} {
  const buf = Buffer.alloc(RDATA_RAW_SIZE, 0);

  // Layout inside .rdata (base RVA = 0x2000):
  // 0x000..0x027: 2x IMAGE_IMPORT_DESCRIPTOR (40 bytes)
  // 0x030..0x067: ILT (7x uint64 = 56 bytes)
  // 0x070..0x0A7: IAT (7x uint64 = 56 bytes)
  // 0x0B0..     : "KERNEL32.dll\0" + Hint/Name entries
  const importDirOffset = 0x000;
  const importDirSize = 40;
  const iltOffset = 0x030;
  const iatOffset = 0x070;
  const iatSize = (KERNEL32_IMPORTS.length + 1) * 8; // 56 bytes

  let cursor = 0x0b0;
  const dllNameOffset = cursor;
  const dllNameBytes = Buffer.from('KERNEL32.dll\0', 'ascii');
  dllNameBytes.copy(buf, dllNameOffset);
  cursor += dllNameBytes.length;
  if (cursor % 2 !== 0) cursor += 1;

  const hintNameRvas: number[] = [];
  for (const fnName of KERNEL32_IMPORTS) {
    const entryOffset = cursor;
    buf.writeUInt16LE(0, entryOffset); // Hint = 0
    const nameBytes = Buffer.from(`${fnName}\0`, 'ascii');
    nameBytes.copy(buf, entryOffset + 2);
    cursor += 2 + nameBytes.length;
    if (cursor % 2 !== 0) cursor += 1;
    hintNameRvas.push(RDATA_RVA + entryOffset);
  }

  // Align to 16-byte boundary for UTF-16LE env var string
  cursor = (cursor + 15) & ~15;
  const envVarNameOffset = cursor;
  const envVarBytes = Buffer.from(`${ENV_VAR_NAME}\0`, 'utf16le');
  envVarBytes.copy(buf, envVarNameOffset);
  cursor += envVarBytes.length;

  if (cursor > RDATA_RAW_SIZE) {
    throw new Error(`.rdata overflow (${cursor} > ${RDATA_RAW_SIZE})`);
  }

  // Write IMAGE_IMPORT_DESCRIPTOR[0]
  buf.writeUInt32LE(RDATA_RVA + iltOffset, importDirOffset + 0); // OriginalFirstThunk
  buf.writeUInt32LE(0, importDirOffset + 4); // TimeDateStamp
  buf.writeUInt32LE(0, importDirOffset + 8); // ForwarderChain
  buf.writeUInt32LE(RDATA_RVA + dllNameOffset, importDirOffset + 12); // Name
  buf.writeUInt32LE(RDATA_RVA + iatOffset, importDirOffset + 16); // FirstThunk

  // Write ILT & IAT entries (64-bit RVAs)
  const iatSlotRvas = {} as Record<(typeof KERNEL32_IMPORTS)[number], number>;
  for (let i = 0; i < KERNEL32_IMPORTS.length; i++) {
    const rva = BigInt(hintNameRvas[i]);
    buf.writeBigUInt64LE(rva, iltOffset + i * 8);
    buf.writeBigUInt64LE(rva, iatOffset + i * 8);
    iatSlotRvas[KERNEL32_IMPORTS[i]] = RDATA_RVA + iatOffset + i * 8;
  }

  return {
    buffer: buf,
    importDirRva: RDATA_RVA + importDirOffset,
    importDirSize,
    iatRva: RDATA_RVA + iatOffset,
    iatSize,
    iatSlotRvas,
    envVarNameRva: RDATA_RVA + envVarNameOffset,
    virtualSize: cursor,
  };
}

/**
 * Emits RIP-relative x64 machine code for the Windows PE32+ entry point.
 * Strictly adheres to the Microsoft x64 ABI (16-byte aligned RSP before every CALL,
 * 32-byte shadow space, args 5..10 on stack for CreateProcessW).
 */
function buildTextSection(
  iat: Record<(typeof KERNEL32_IMPORTS)[number], number>,
  envVarNameRva: number
): { buffer: Buffer; codeLength: number } {
  const bytes: number[] = [];

  const emit = (...opcodes: number[]) => {
    for (const b of opcodes) bytes.push(b & 0xff);
  };

  const emitInt32LE = (val: number) => {
    const tmp = Buffer.allocUnsafe(4);
    tmp.writeInt32LE(val, 0);
    for (let i = 0; i < 4; i++) bytes.push(tmp[i]);
  };

  const currentRva = () => TEXT_RVA + bytes.length;

  const emitLeaRip = (regCode: 'rax' | 'rcx' | 'rdx', targetRva: number) => {
    const modrm = regCode === 'rax' ? 0x05 : regCode === 'rcx' ? 0x0d : 0x15;
    emit(0x48, 0x8d, modrm);
    const nextRva = currentRva() + 4;
    emitInt32LE(targetRva - nextRva);
  };

  const emitCallIat = (iatSlotRva: number) => {
    emit(0xff, 0x15);
    const nextRva = currentRva() + 4;
    emitInt32LE(iatSlotRva - nextRva);
  };

  // Entry: RSP % 16 == 8. Allocate 0x58 bytes (88) => RSP % 16 == 0, space for shadow + 6 stack args.
  emit(0x48, 0x83, 0xec, 0x58); // sub rsp, 0x58

  // 1. GetModuleFileNameW(NULL, exePathBuf, 4096)
  emit(0x31, 0xc9); // xor ecx, ecx
  emitLeaRip('rdx', EXE_PATH_BUF_RVA); // lea rdx, [rip + exePathBuf]
  emit(0x41, 0xb8, 0x00, 0x10, 0x00, 0x00); // mov r8d, 0x1000 (4096)
  emitCallIat(iat.GetModuleFileNameW);

  // 2. SetEnvironmentVariableW(L"VEXORA_INSTALLER_EXE", exePathBuf)
  emitLeaRip('rcx', envVarNameRva); // lea rcx, [rip + envVarName]
  emitLeaRip('rdx', EXE_PATH_BUF_RVA); // lea rdx, [rip + exePathBuf]
  emitCallIat(iat.SetEnvironmentVariableW);

  // 3. startupInfo.cb = 104 (0x68); prepare stack args 5..10 for CreateProcessW
  emitLeaRip('rax', STARTUP_INFO_RVA); // lea rax, [rip + startupInfo]
  emit(0xc7, 0x00, 0x68, 0x00, 0x00, 0x00); // mov dword ptr [rax], 0x68
  emit(0x48, 0x89, 0x44, 0x24, 0x40); // mov [rsp+0x40], rax (arg9: lpStartupInfo)

  emitLeaRip('rax', PROC_INFO_RVA); // lea rax, [rip + procInfo]
  emit(0x48, 0x89, 0x44, 0x24, 0x48); // mov [rsp+0x48], rax (arg10: lpProcessInformation)

  emit(0x31, 0xc0); // xor eax, eax
  emit(0x48, 0x89, 0x44, 0x24, 0x20); // mov [rsp+0x20], rax (arg5: bInheritHandles = FALSE)
  emit(0x48, 0x89, 0x44, 0x24, 0x30); // mov [rsp+0x30], rax (arg7: lpEnvironment = NULL)
  emit(0x48, 0x89, 0x44, 0x24, 0x38); // mov [rsp+0x38], rax (arg8: lpCurrentDirectory = NULL)
  emit(0x48, 0xc7, 0x44, 0x24, 0x28, 0x00, 0x00, 0x00, 0x08); // mov qword ptr [rsp+0x28], 0x08000000 (CREATE_NO_WINDOW)

  // Register args 1..4 for CreateProcessW(NULL, cmdLine, NULL, NULL, ...)
  emit(0x31, 0xc9); // xor ecx, ecx
  emitLeaRip('rdx', CMDLINE_RVA); // lea rdx, [rip + cmdLine]
  emit(0x45, 0x31, 0xc0); // xor r8d, r8d
  emit(0x45, 0x31, 0xc9); // xor r9d, r9d
  emitCallIat(iat.CreateProcessW);

  // if (eax == 0) goto failExit
  emit(0x85, 0xc0); // test eax, eax
  emit(0x74, 0x00); // jz rel8 (patched below)
  const jzPatchIndex = bytes.length - 1;

  // 4. WaitForSingleObject(procInfo.hProcess, INFINITE)
  emitLeaRip('rax', PROC_INFO_RVA);
  emit(0x48, 0x8b, 0x08); // mov rcx, [rax] (hProcess)
  emit(0xba, 0xff, 0xff, 0xff, 0xff); // mov edx, 0xFFFFFFFF (INFINITE)
  emitCallIat(iat.WaitForSingleObject);

  // 5. CloseHandle(procInfo.hProcess)
  emitLeaRip('rax', PROC_INFO_RVA);
  emit(0x48, 0x8b, 0x08); // mov rcx, [rax]
  emitCallIat(iat.CloseHandle);

  // 6. CloseHandle(procInfo.hThread)
  emitLeaRip('rax', PROC_INFO_RVA);
  emit(0x48, 0x8b, 0x48, 0x08); // mov rcx, [rax+8]
  emitCallIat(iat.CloseHandle);

  // 7. ExitProcess(0)
  emit(0x31, 0xc9); // xor ecx, ecx
  emitCallIat(iat.ExitProcess);

  // failExit:
  const failOffset = bytes.length;
  const rel8 = failOffset - (jzPatchIndex + 1);
  if (rel8 < 0 || rel8 > 127) {
    throw new Error(`jz rel8 out of range: ${rel8}`);
  }
  bytes[jzPatchIndex] = rel8;

  // ExitProcess(1)
  emit(0xb9, 0x01, 0x00, 0x00, 0x00); // mov ecx, 1
  emitCallIat(iat.ExitProcess);

  if (bytes.length > TEXT_RAW_SIZE) {
    throw new Error(`.text overflow (${bytes.length} > ${TEXT_RAW_SIZE})`);
  }

  const buf = Buffer.alloc(TEXT_RAW_SIZE, 0);
  Buffer.from(bytes).copy(buf, 0);
  return { buffer: buf, codeLength: bytes.length };
}

function buildDataSection(rootFolderName: string): Buffer {
  const cmdLine = buildPowerShellCommandLine(rootFolderName);
  const utf16 = Buffer.from(`${cmdLine}\0`, 'utf16le');
  if (utf16.length > DATA_RAW_SIZE) {
    throw new Error(`PowerShell command line exceeds .data buffer (${utf16.length} > ${DATA_RAW_SIZE})`);
  }
  const buf = Buffer.alloc(DATA_RAW_SIZE, 0);
  utf16.copy(buf, 0);
  return buf;
}

function writeSectionHeader(
  headers: Buffer,
  offset: number,
  name: string,
  virtualSize: number,
  virtualAddress: number,
  sizeOfRawData: number,
  pointerToRawData: number,
  characteristics: number
) {
  const nameBytes = Buffer.from(name.slice(0, 8), 'ascii');
  nameBytes.copy(headers, offset);
  headers.writeUInt32LE(virtualSize, offset + 8);
  headers.writeUInt32LE(virtualAddress, offset + 12);
  headers.writeUInt32LE(sizeOfRawData, offset + 16);
  headers.writeUInt32LE(pointerToRawData, offset + 20);
  headers.writeUInt32LE(0, offset + 24); // PointerToRelocations
  headers.writeUInt32LE(0, offset + 28); // PointerToLinenumbers
  headers.writeUInt16LE(0, offset + 32); // NumberOfRelocations
  headers.writeUInt16LE(0, offset + 34); // NumberOfLinenumbers
  headers.writeUInt32LE(characteristics >>> 0, offset + 36);
}

/**
 * Generates the standalone PE32+ x64 executable stub (exact length: `PE64_STUB_BYTE_LENGTH`).
 */
export function buildPe64InstallerStub(options?: BuildWindowsExeOptions): Buffer {
  const rootFolderName = options?.rootFolderName ?? WINDOWS_INSTALLER_ROOT_DIR;
  const timestampSec = Math.floor(options?.timestampSec ?? Date.now() / 1000) >>> 0;

  const rdata = buildRdataSection();
  const text = buildTextSection(rdata.iatSlotRvas, rdata.envVarNameRva);
  const dataBuf = buildDataSection(rootFolderName);

  const headers = Buffer.alloc(FILE_ALIGNMENT, 0);

  // 1. DOS Header (0x00..0x3F)
  headers.write('MZ', 0x00, 'ascii');
  headers.writeUInt16LE(0x0090, 0x02); // e_cblp
  headers.writeUInt16LE(0x0003, 0x04); // e_cp
  headers.writeUInt16LE(0x0004, 0x08); // e_cparhdr
  headers.writeUInt16LE(0xffff, 0x0c); // e_maxalloc
  headers.writeUInt16LE(0x00b8, 0x10); // e_sp
  headers.writeUInt16LE(0x0040, 0x18); // e_lfarlc
  headers.writeUInt32LE(0x0080, 0x3c); // e_lfanew -> PE signature at 0x80

  // 2. Standard 16-bit DOS stub (0x40..0x7F)
  const dosStubCode = Buffer.from([
    0x0e, 0x1f, 0xba, 0x0e, 0x00, 0xb4, 0x09, 0xcd, 0x21, 0xb8, 0x01, 0x4c, 0xcd, 0x21,
  ]);
  const dosStubMsg = Buffer.from('This program cannot be run in DOS mode.\r\r\n$', 'ascii');
  dosStubCode.copy(headers, 0x40);
  dosStubMsg.copy(headers, 0x40 + dosStubCode.length);

  // 3. PE Signature + COFF File Header (0x80..0x97)
  headers.write('PE\0\0', 0x80, 'ascii');
  headers.writeUInt16LE(0x8664, 0x84); // Machine = AMD64
  headers.writeUInt16LE(3, 0x86); // NumberOfSections
  headers.writeUInt32LE(timestampSec, 0x88); // TimeDateStamp
  headers.writeUInt32LE(0, 0x8c); // PointerToSymbolTable
  headers.writeUInt32LE(0, 0x90); // NumberOfSymbols
  headers.writeUInt16LE(0x00f0, 0x94); // SizeOfOptionalHeader (240)
  headers.writeUInt16LE(0x0022, 0x96); // EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE

  // 4. Optional Header PE32+ (0x98..0x187)
  const opt = 0x98;
  headers.writeUInt16LE(0x020b, opt + 0); // Magic = PE32+
  headers.writeUInt8(14, opt + 2); // MajorLinkerVersion
  headers.writeUInt8(0, opt + 3); // MinorLinkerVersion
  headers.writeUInt32LE(TEXT_RAW_SIZE, opt + 4); // SizeOfCode
  headers.writeUInt32LE(RDATA_RAW_SIZE + DATA_RAW_SIZE, opt + 8); // SizeOfInitializedData
  headers.writeUInt32LE(0, opt + 12); // SizeOfUninitializedData
  headers.writeUInt32LE(TEXT_RVA, opt + 16); // AddressOfEntryPoint
  headers.writeUInt32LE(TEXT_RVA, opt + 20); // BaseOfCode
  headers.writeBigUInt64LE(IMAGE_BASE, opt + 24); // ImageBase
  headers.writeUInt32LE(SECTION_ALIGNMENT, opt + 32); // SectionAlignment
  headers.writeUInt32LE(FILE_ALIGNMENT, opt + 36); // FileAlignment
  headers.writeUInt16LE(6, opt + 40); // MajorOperatingSystemVersion
  headers.writeUInt16LE(0, opt + 42); // MinorOperatingSystemVersion
  headers.writeUInt16LE(1, opt + 44); // MajorImageVersion
  headers.writeUInt16LE(0, opt + 46); // MinorImageVersion
  headers.writeUInt16LE(6, opt + 48); // MajorSubsystemVersion
  headers.writeUInt16LE(0, opt + 50); // MinorSubsystemVersion
  headers.writeUInt32LE(0, opt + 52); // Win32VersionValue
  headers.writeUInt32LE(SIZE_OF_IMAGE, opt + 56); // SizeOfImage
  headers.writeUInt32LE(FILE_ALIGNMENT, opt + 60); // SizeOfHeaders
  headers.writeUInt32LE(0, opt + 64); // CheckSum
  headers.writeUInt16LE(2, opt + 68); // Subsystem = IMAGE_SUBSYSTEM_WINDOWS_GUI
  headers.writeUInt16LE(0x8160, opt + 70); // HIGH_ENTROPY_VA | DYNAMIC_BASE | NX_COMPAT | TERMINAL_SERVER_AWARE
  headers.writeBigUInt64LE(0x100000n, opt + 72); // SizeOfStackReserve
  headers.writeBigUInt64LE(0x1000n, opt + 80); // SizeOfStackCommit
  headers.writeBigUInt64LE(0x100000n, opt + 88); // SizeOfHeapReserve
  headers.writeBigUInt64LE(0x1000n, opt + 96); // SizeOfHeapCommit
  headers.writeUInt32LE(0, opt + 104); // LoaderFlags
  headers.writeUInt32LE(16, opt + 108); // NumberOfRvaAndSizes

  // Data Directories (starting at opt + 112 = 0x108)
  const dirBase = opt + 112;
  // Directory 1: Import Table
  headers.writeUInt32LE(rdata.importDirRva, dirBase + 1 * 8);
  headers.writeUInt32LE(rdata.importDirSize, dirBase + 1 * 8 + 4);
  // Directory 12: IAT
  headers.writeUInt32LE(rdata.iatRva, dirBase + 12 * 8);
  headers.writeUInt32LE(rdata.iatSize, dirBase + 12 * 8 + 4);

  // 5. Section Headers (0x188..0x1FF)
  const secBase = opt + 240; // 0x188
  writeSectionHeader(
    headers,
    secBase + 0 * 40,
    '.text',
    text.codeLength,
    TEXT_RVA,
    TEXT_RAW_SIZE,
    TEXT_RAW_OFFSET,
    0x60000020 // CNT_CODE | MEM_EXECUTE | MEM_READ
  );
  writeSectionHeader(
    headers,
    secBase + 1 * 40,
    '.rdata',
    rdata.virtualSize,
    RDATA_RVA,
    RDATA_RAW_SIZE,
    RDATA_RAW_OFFSET,
    0x40000040 // CNT_INITIALIZED_DATA | MEM_READ
  );
  writeSectionHeader(
    headers,
    secBase + 2 * 40,
    '.data',
    DATA_VIRTUAL_SIZE,
    DATA_RVA,
    DATA_RAW_SIZE,
    DATA_RAW_OFFSET,
    0xc0000040 // CNT_INITIALIZED_DATA | MEM_READ | MEM_WRITE
  );

  return Buffer.concat([headers, text.buffer, rdata.buffer, dataBuf]);
}

/**
 * Builds a complete, single-file, one-click Windows PE32+ self-extracting `install.exe`
 * containing the embedded ZIP payload of VEXORA by TRGVC Studio.
 */
export function buildWindowsSelfExtractingExe(
  entries: ZipEntryInput[],
  options?: BuildWindowsExeOptions
): Buffer {
  const peStub = buildPe64InstallerStub(options);
  const zipPayload = createZipBuffer(entries, { baseOffset: peStub.length });
  return Buffer.concat([peStub, zipPayload]);
}

function rvaToFileOffset(
  rva: number,
  sections: Pe64HeaderSummary['sections']
): number | null {
  for (const s of sections) {
    if (rva >= s.virtualAddress && rva < s.virtualAddress + Math.max(s.virtualSize, s.sizeOfRawData)) {
      return s.pointerToRawData + (rva - s.virtualAddress);
    }
  }
  return null;
}

function readCString(buf: Buffer, offset: number): string {
  let end = offset;
  while (end < buf.length && buf[end] !== 0) end++;
  return buf.subarray(offset, end).toString('ascii');
}

/**
 * Parses and summarizes a PE32+ executable buffer for integrity verification & testing.
 */
export function parsePe64HeaderSummary(exeBuffer: Buffer): Pe64HeaderSummary {
  const dosMagic = exeBuffer.subarray(0, 2).toString('ascii');
  const eLfanew = exeBuffer.readUInt32LE(0x3c);
  const peSignature = exeBuffer.subarray(eLfanew, eLfanew + 4).toString('ascii');

  const coff = eLfanew + 4;
  const machine = exeBuffer.readUInt16LE(coff + 0);
  const numberOfSections = exeBuffer.readUInt16LE(coff + 2);
  const sizeOfOptionalHeader = exeBuffer.readUInt16LE(coff + 16);

  const opt = coff + 20;
  const optionalMagic = exeBuffer.readUInt16LE(opt + 0);
  const addressOfEntryPoint = exeBuffer.readUInt32LE(opt + 16);
  const imageBase = exeBuffer.readBigUInt64LE(opt + 24);
  const sectionAlignment = exeBuffer.readUInt32LE(opt + 32);
  const fileAlignment = exeBuffer.readUInt32LE(opt + 36);
  const sizeOfImage = exeBuffer.readUInt32LE(opt + 56);
  const sizeOfHeaders = exeBuffer.readUInt32LE(opt + 60);
  const subsystem = exeBuffer.readUInt16LE(opt + 68);
  const dllCharacteristics = exeBuffer.readUInt16LE(opt + 70);

  const dirBase = opt + 112;
  const importDirectoryRva = exeBuffer.readUInt32LE(dirBase + 1 * 8);
  const importDirectorySize = exeBuffer.readUInt32LE(dirBase + 1 * 8 + 4);
  const iatDirectoryRva = exeBuffer.readUInt32LE(dirBase + 12 * 8);
  const iatDirectorySize = exeBuffer.readUInt32LE(dirBase + 12 * 8 + 4);

  const sections: Pe64HeaderSummary['sections'] = [];
  const secBase = opt + sizeOfOptionalHeader;
  let maxRawEnd = sizeOfHeaders;

  for (let i = 0; i < numberOfSections; i++) {
    const off = secBase + i * 40;
    const rawName = exeBuffer.subarray(off, off + 8).toString('ascii').replace(/\0+$/, '');
    const virtualSize = exeBuffer.readUInt32LE(off + 8);
    const virtualAddress = exeBuffer.readUInt32LE(off + 12);
    const sizeOfRawData = exeBuffer.readUInt32LE(off + 16);
    const pointerToRawData = exeBuffer.readUInt32LE(off + 20);
    const characteristics = exeBuffer.readUInt32LE(off + 36);
    sections.push({
      name: rawName,
      virtualSize,
      virtualAddress,
      sizeOfRawData,
      pointerToRawData,
      characteristics,
    });
    maxRawEnd = Math.max(maxRawEnd, pointerToRawData + sizeOfRawData);
  }

  let importedDll = '';
  const importedFunctions: string[] = [];
  const importOff = rvaToFileOffset(importDirectoryRva, sections);
  if (importOff !== null) {
    const iltRva = exeBuffer.readUInt32LE(importOff + 0);
    const nameRva = exeBuffer.readUInt32LE(importOff + 12);
    const nameOff = rvaToFileOffset(nameRva, sections);
    if (nameOff !== null) {
      importedDll = readCString(exeBuffer, nameOff);
    }
    const iltOff = rvaToFileOffset(iltRva, sections);
    if (iltOff !== null) {
      for (let i = 0; i < 64; i++) {
        const entryRva = Number(exeBuffer.readBigUInt64LE(iltOff + i * 8));
        if (entryRva === 0) break;
        const hnOff = rvaToFileOffset(entryRva, sections);
        if (hnOff !== null) {
          importedFunctions.push(readCString(exeBuffer, hnOff + 2));
        }
      }
    }
  }

  return {
    dosMagic,
    eLfanew,
    peSignature,
    machine,
    numberOfSections,
    optionalMagic,
    addressOfEntryPoint,
    imageBase,
    sectionAlignment,
    fileAlignment,
    sizeOfImage,
    sizeOfHeaders,
    subsystem,
    dllCharacteristics,
    importDirectoryRva,
    importDirectorySize,
    iatDirectoryRva,
    iatDirectorySize,
    sections,
    importedDll,
    importedFunctions,
    stubByteLength: maxRawEnd,
  };
}
