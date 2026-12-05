import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Client/Server separation & API key security audit', () => {
  it('ensures no client or shared file imports src/server/ or exposes GEMINI_API_KEY / NEXT_PUBLIC_*', () => {
    const rootDir = process.cwd();
    const appUiFiles = collectTsFiles(path.join(rootDir, 'src', 'app')).filter(
      (filePath) => !filePath.includes(`${path.sep}api${path.sep}`),
    );
    const clientAndSharedFiles = [
      ...collectTsFiles(path.join(rootDir, 'src', 'components')),
      ...collectTsFiles(path.join(rootDir, 'src', 'shared')),
      ...appUiFiles,
    ];

    expect(clientAndSharedFiles.length).toBeGreaterThan(0);

    for (const filePath of clientAndSharedFiles) {
      const source = fs.readFileSync(filePath, 'utf8');
      expect(source).not.toMatch(/from\s+['"]@\/server\//);
      expect(source).not.toMatch(/from\s+['"][^'"]*\/server\//);
      expect(source).not.toMatch(/['"][^'"]*referenceSolution['"]/);
      expect(source).not.toContain('BINARY_SEARCH_REFERENCE_SOLUTION');
      expect(source).not.toContain('GEMINI_API_KEY');
      expect(source).not.toContain('NEXT_PUBLIC_');
    }
  });

  it('ensures zero NEXT_PUBLIC_ references or hardcoded cryptographic fallback literals exist in src/ or .env.example', () => {
    const rootDir = process.cwd();
    const allSrcFiles = collectTsFiles(path.join(rootDir, 'src'));
    for (const filePath of allSrcFiles) {
      const source = fs.readFileSync(filePath, 'utf8');
      expect(source).not.toContain('NEXT_PUBLIC_');
      expect(source).not.toContain('dev-fallback-secret');
    }

    const envExample = fs.readFileSync(
      path.join(rootDir, '.env.example'),
      'utf8',
    );
    expect(envExample).not.toContain('NEXT_PUBLIC_');
  });
});
