#!/usr/bin/env node
import fs from "node:fs";

const file = process.argv[2] || "data/players.json";
const expected = { GK: 200, DF: 500, MF: 600, FW: 700 };
const errors = [];
const warnings = [];

const normalize = (s) => String(s || "")
  .normalize("NFKD")
  .replace(/\p{Diacritic}/gu, "")
  .toLocaleLowerCase("en")
  .replace(/[^a-z0-9]/g, "");

let players;
try {
  players = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (e) {
  console.error(`Не удалось прочитать ${file}: ${e.message}`);
  process.exit(2);
}
if (!Array.isArray(players)) {
  console.error("Ожидался JSON-массив игроков.");
  process.exit(2);
}

const ids = new Set();
const identityBuckets = new Map();
const counts = { GK: 0, DF: 0, MF: 0, FW: 0 };
let verified = 0;

for (const [i, p] of players.entries()) {
  const at = `players[${i}]`;
  if (!p || typeof p !== "object") {
    errors.push(`${at}: запись не является объектом`);
    continue;
  }
  if (!p.id || ids.has(p.id)) errors.push(`${at}: отсутствует или повторяется id "${p.id}"`);
  else ids.add(p.id);

  if (!p.name || !p.country) errors.push(`${at}: обязательны name и country`);
  if (!Object.hasOwn(expected, p.position)) errors.push(`${at}: неизвестная позиция "${p.position}"`);
  else counts[p.position]++;

  if (p.activeYears && p.activeYears.from > p.activeYears.to)
    errors.push(`${at}: activeYears.from позже activeYears.to`);
  if (p.peakYears && p.peakYears.from > p.peakYears.to)
    errors.push(`${at}: peakYears.from позже peakYears.to`);

  if (!Number.isInteger(p.rating) || p.rating < 1 || p.rating > 100)
    errors.push(`${at}: rating должен быть целым числом 1–100`);

  const attrs = ["shooting", "defending", "pace", "technique", "passing", "strength"];
  for (const key of attrs) {
    const n = p.attributes?.[key];
    if (!Number.isInteger(n) || n < 1 || n > 100)
      errors.push(`${at}: attributes.${key} должен быть целым числом 1–100`);
  }

  if (!Array.isArray(p.sources) || p.sources.length === 0)
    errors.push(`${at}: отсутствуют источники`);
  if (p.dataStatus === "verified") verified++;
  else warnings.push(`${at}: статус ${p.dataStatus || "не указан"} — не допускать в релиз`);

  const key = `${normalize(p.name)}|${normalize(p.country)}|${p.birthYear ?? "?"}`;
  const bucket = identityBuckets.get(key) || [];
  bucket.push(p.id);
  identityBuckets.set(key, bucket);
}

for (const [key, bucket] of identityBuckets) {
  if (bucket.length > 1) warnings.push(`Возможный дубль (${key}): ${bucket.join(", ")}`);
}

console.log(`Всего записей: ${players.length}`);
console.log(`Проверено (verified): ${verified}`);
console.log("Позиции:", counts);

if (players.length !== 2000) errors.push(`Ожидалось 2000 записей, найдено ${players.length}`);
for (const [pos, target] of Object.entries(expected)) {
  if (counts[pos] !== target) errors.push(`${pos}: ожидалось ${target}, найдено ${counts[pos]}`);
}
if (verified !== 2000) errors.push(`Для релиза нужны 2000 verified, сейчас ${verified}`);

if (warnings.length) {
  console.log(`\nПредупреждения (${warnings.length}):`);
  warnings.slice(0, 40).forEach(x => console.log(`- ${x}`));
  if (warnings.length > 40) console.log(`... ещё ${warnings.length - 40}`);
}
if (errors.length) {
  console.error(`\nОшибки (${errors.length}):`);
  errors.forEach(x => console.error(`- ${x}`));
  process.exit(1);
}
console.log("\nПроверка пройдена: состав и квоты соответствуют требованиям.");
