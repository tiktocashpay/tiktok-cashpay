import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const directory = 'supabase/migrations';
const files = readdirSync(directory).filter((name) => name.endsWith('.sql')).sort();
const byVersion = new Map();
const invalid = [];

for (const file of files) {
  const match = file.match(/^(\d{3})_.+\.sql$/);
  if (!match) {
    invalid.push(file);
    continue;
  }
  const version = match[1];
  byVersion.set(version, [...(byVersion.get(version) ?? []), file]);
}

const duplicates = [...byVersion.entries()].filter(([, names]) => names.length > 1);
if (invalid.length || duplicates.length) {
  for (const file of invalid) console.error(`Migração com nome inválido: ${file}`);
  for (const [version, names] of duplicates) {
    console.error(`Versão ${version} duplicada: ${names.join(', ')}`);
  }
  process.exit(1);
}

console.log(`${files.length} migrações, ${byVersion.size} versões únicas.`);
