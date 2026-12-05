/*
 * The recogniser's worker (src/voice/recogniser.ts, docs/plan-voice.md V1): the keyword spotter on a thread of its
 * own, so that hearing a command never holds the game's drawing. Plain JavaScript, served as it is: the spotter's
 * runtime is two scripts that want to be loaded with importScripts.
 *
 * It is told once what to listen for (`init`: where the files are, the spotter's settings, the silences to try),
 * and then given one utterance at a time, already at the model's 16 kHz. Each is tried on a fresh start of the
 * spotter, once for each silence, until a phrase is heard. It answers every utterance: the phrase's name, or ''.
 */
'use strict';

const RATE = 16000;
let kws = null;
let leads = [0.2];
let tail = 0.8;

function tryWith(sound, lead) {
  const before = Math.round(lead * RATE);
  const all = new Float32Array(before + sound.length + Math.round(tail * RATE));
  all.set(sound, before);
  const stream = kws.createStream();
  try {
    stream.acceptWaveform(RATE, all);
    while (kws.isReady(stream)) {
      kws.decode(stream);
      const keyword = kws.getResult(stream).keyword;
      if (keyword) return keyword;
    }
    return '';
  } finally {
    stream.free();
  }
}

self.onmessage = (ev) => {
  const m = ev.data;
  if (m.type === 'init') {
    leads = m.leads;
    tail = m.tail;
    const failed = (why) => self.postMessage({ type: 'failed', why: String(why) });
    self.Module = {
      locateFile: (file) => m.base + file,
      print: () => undefined,
      printErr: (line) => self.postMessage({ type: 'log', line: String(line) }),
      onAbort: (why) => failed(`the runtime stopped: ${why}`),
      onRuntimeInitialized: () => {
        try {
          kws = self.createKws(self.Module, m.config);
          // what this thread fetched, for the diagnostics row: the page cannot see a worker's downloads
          let fetched = [];
          try {
            fetched = self.performance.getEntriesByType('resource').map((e) => ({ name: e.name, transferSize: e.transferSize, encodedBodySize: e.encodedBodySize, decodedBodySize: e.decodedBodySize }));
          } catch (e) {
            // a browser that lists none: the row says so
          }
          self.postMessage({ type: 'ready', fetched });
        } catch (e) {
          failed(e);
        }
      },
    };
    try {
      // in order: the runtime's script starts the runtime as it loads
      self.importScripts(m.base + 'sherpa-onnx-kws.js', m.base + 'sherpa-onnx-wasm-kws-main.js');
    } catch (e) {
      failed(e);
    }
    return;
  }
  if (m.type === 'utterance') {
    const began = self.performance.now();
    let keyword = '';
    let tries = 0;
    try {
      if (kws) {
        for (const lead of leads) {
          tries++;
          keyword = tryWith(m.sound, lead);
          if (keyword) break;
        }
      }
    } catch (e) {
      self.postMessage({ type: 'log', line: `an utterance could not be tried: ${e}` });
    }
    self.postMessage({ type: 'answer', id: m.id, keyword, tries, ms: self.performance.now() - began });
  }
};
