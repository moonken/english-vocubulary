// Generate reference timings that are scaled to the online audio's duration for spelling and IPA highlights.
// Requires the eSpeak NG development library, a C compiler and Node; no audio assets are exported.
// Usage: node scripts/build-syllable-audio.mjs [output-directory]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const out = process.argv[2] || fileURLToPath(new URL("assets/word-phonics/", root));
const context = vm.createContext({ window: {} });
for (const filename of ["data-extension.js", "data-reviewed.js", "data.js", "app.js"]) vm.runInContext(fs.readFileSync(new URL(filename, root), "utf8"), context);
const words = vm.runInContext("WORDS.filter(w => DATA.phonicsSpellings[w.id]).map(w => [w.id, alignGuideIpa(w, guideFor(w).syllables)])", context);

const phones = {
  "eɪ": "eI", "aɪ": "aI", "aʊ": "aU", "ɔɪ": "OI", "əʊ": "oU",
  "ɪə": "I@", "iə": "i@", "eə": "e@", "ʊə": "U@",
  "ɑː": "A:", "ɔː": "O:", "iː": "i:", "uː": "u:", "ɜː": "3:",
  "dʒ": "dZ", "tʃ": "tS", "ʃ": "S", "ʒ": "Z", "θ": "T", "ð": "D", "ŋ": "N", "ɡ": "g",
  "æ": "a", "ɪ": "I", "ə": "@", "ʌ": "V", "ɒ": "0", "ʊ": "U", r: "r-", "ˈ": "'", "ˌ": ",",
  ...Object.fromEntries([..."bdfghklmnpstvwzjeiu"].map((letter) => [letter, letter]))
};
const keys = Object.keys(phones).sort((a, b) => b.length - a.length);
const canon = (value) => value.replace(/\(r\)/g, "").replace(/[ˈˌ.\s‌‍]/g, "").replace(/[æa]/g, "a").replace(/[gɡ]/g, "g").replace(/[rɹ]/g, "r");
function encodePhones(input) {
  let rest = input.replace(/\(r\)/g, "");
  let encoded = "";
  while (rest) {
    const phone = keys.find((key) => rest.startsWith(key));
    if (!phone) throw new Error(`Unknown IPA at ${rest} in ${input}`);
    encoded += phones[phone];
    rest = rest.slice(phone.length);
  }
  return encoded;
}

// Timestamped phoneme events provide relative boundaries for the visual animation.
const helper = String.raw`
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <espeak-ng/speak_lib.h>
static FILE *pcm;
static int emit(short *audio, int count, espeak_EVENT *event) {
  if (count > 0 && fwrite(audio, sizeof(short), count, pcm) != (size_t)count) return 1;
  for (; event && event->type != espeakEVENT_LIST_TERMINATED; ++event)
    if (event->type == espeakEVENT_PHONEME) printf("%d\t%.8s\n", event->audio_position, event->id.string);
  return 0;
}
int main(int argc, char **argv) {
  if (argc != 3) return 1;
  int rate = espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 0, getenv("ESPEAK_DATA_PATH"),
    espeakINITIALIZE_PHONEME_EVENTS | espeakINITIALIZE_PHONEME_IPA | espeakINITIALIZE_DONT_EXIT);
  if (rate <= 0 || espeak_SetVoiceByName("English (Great Britain)") != EE_OK) return 2;
  if (!(pcm = fopen(argv[1], "wb"))) return 3;
  espeak_SetParameter(espeakRATE, 130, 0);
  espeak_SetSynthCallback(emit);
  printf("%d\n", rate);
  int status = espeak_Synth(argv[2], strlen(argv[2]) + 1, 0, POS_CHARACTER, 0, espeakCHARS_UTF8 | espeakPHONEMES, NULL, NULL);
  fclose(pcm);
  espeak_Terminate();
  return status;
}
`;

function synthesis(binary, rawFile, encoded, separates) {
  const utterance = encoded.map((part, index) => (separates.has(index) ? "_" : "") + part).join("");
  const [rate, ...events] = execFileSync(binary, [rawFile, `[[${utterance}]]`], { encoding: "utf8" }).trimEnd().split("\n");
  const starts = new Map();
  let spoken = "";
  for (const event of events) {
    const [time, phone] = event.split("\t");
    if (!phone?.trim()) continue;
    starts.set(spoken.length, Number(time) / 1000);
    spoken += canon(phone);
  }
  return { rate: Number(rate), starts, spoken, pcm: fs.readFileSync(rawFile) };
}

fs.mkdirSync(out, { recursive: true });
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "vocab-word-phonics-"));
try {
  const source = path.join(scratch, "events.c");
  const binary = path.join(scratch, "events");
  const rawFile = path.join(scratch, "word.pcm");
  fs.writeFileSync(source, helper);
  const headers = process.env.ESPEAK_INCLUDE ? ["-I", process.env.ESPEAK_INCLUDE] : [];
  execFileSync(process.env.CC || "cc", [...headers, source, process.env.ESPEAK_LIBRARY || "-lespeak-ng", "-o", binary]);
  const entries = {};
  for (const [id, chunks] of words) {
    const ipa = chunks.map((chunk) => chunk.ipa);
    // Use linking r inside a compound for the reference timing, without changing its displayed IPA.
    const timedIpa = ipa.map((part, index) => part.replace(/\(r\)/g, (match, position) =>
      index < ipa.length - 1 || position + match.length < part.length ? "r" : ""));
    const expected = timedIpa.map(canon).join("");
    const encoded = timedIpa.map(encodePhones);
    let cursor = 0;
    const offsets = timedIpa.map((part) => { const offset = cursor; cursor += canon(part).length; return offset; });
    let word = synthesis(binary, rawFile, encoded, new Set());
    const separates = new Set(offsets.flatMap((offset, index) => word.starts.has(offset) ? [] : [index]));
    // At a hiatus an engine may merge adjacent vowel symbols into a single diphthong. Keep the intended hiatus.
    if (separates.size) word = synthesis(binary, rawFile, encoded, separates);
    // The engine can assimilate /n/ before /k, g/ to /ŋ/ (conclusion). It is still one
    // phoneme event at the same boundary; leave the book's IPA untouched.
    const timingPhones = (ipa) => ipa.replace(/[nŋ](?=[kg])/g, "ŋ");
    if (timingPhones(word.spoken) !== timingPhones(expected) || offsets.some((offset) => !word.starts.has(offset))) {
      throw new Error(`${id} (${ipa.join(" | ")}): expected ${expected}, got ${word.spoken}; expected offsets ${offsets}; events ${[...word.starts.keys()]}`);
    }
    const { rate, pcm } = word;
    const starts = offsets.map((offset, index) => index ? word.starts.get(offset) : 0);
    const frames = starts.map((time) => Math.round(time * rate));
    if (frames.some((frame, index) => index && frame <= frames[index - 1]) || 2 * frames.at(-1) >= pcm.length) throw new Error(`${id}: invalid word boundaries`);
    entries[id] = { ipa: ipa.join("|"), starts, duration: pcm.length / (2 * rate) };
  }
  fs.writeFileSync(path.join(out, "timings.js"), "// Generated by scripts/build-syllable-audio.mjs. Reference offsets and durations are in seconds.\nwindow.PHONICS_WORD_AUDIO = " + JSON.stringify(entries, null, 0) + ";\n");
  console.log(`Built reference playback timings for ${Object.keys(entries).length} words.`);
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
