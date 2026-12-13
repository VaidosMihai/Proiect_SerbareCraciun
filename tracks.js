"use strict";

/**
 * Extract leading numeric track metadata from an MP3 filename.
 * @param {string} filename
 * @returns {{ number: number | null, isExactNumeric: boolean }}
 */
function parseTrackMeta(filename) {
  const base = String(filename).replace(/\.mp3$/i, "").trim();
  const exactMatch = /^(\d+)$/.exec(base);
  if (exactMatch) {
    return { number: Number(exactMatch[1]), isExactNumeric: true };
  }

  const prefixMatch = /^(\d+)[\s._-]+/.exec(base);
  if (prefixMatch) {
    return { number: Number(prefixMatch[1]), isExactNumeric: false };
  }

  return { number: null, isExactNumeric: false };
}

/**
 * Sort MP3 filenames so numbered tracks come first in numeric order,
 * followed by non-numbered tracks in natural Romanian locale order.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function compareFilenames(a, b) {
  const metaA = parseTrackMeta(a);
  const metaB = parseTrackMeta(b);

  if (metaA.number !== null && metaB.number !== null) {
    if (metaA.number !== metaB.number) {
      return metaA.number - metaB.number;
    }
    if (metaA.isExactNumeric !== metaB.isExactNumeric) {
      return metaA.isExactNumeric ? -1 : 1;
    }
  } else if (metaA.number !== null || metaB.number !== null) {
    return metaA.number !== null ? -1 : 1;
  }

  return a.localeCompare(b, "ro", { numeric: true, sensitivity: "base" });
}

/**
 * Build sorted track objects matched to "Melodia Nr. X" by filename number.
 * @param {string[]} filenames
 * @param {(filename: string) => string} urlBuilder
 * @returns {Array<{ number: number, label: string, filename: string, url: string }>}
 */
function buildTracksFromFilenames(filenames, urlBuilder) {
  const sorted = [...filenames].sort(compareFilenames);
  let maxAssigned = 0;

  return sorted.map((filename) => {
    const meta = parseTrackMeta(filename);
    let trackNumber;
    if (meta.number !== null) {
      trackNumber = meta.number;
      maxAssigned = Math.max(maxAssigned, trackNumber);
    } else {
      maxAssigned += 1;
      trackNumber = maxAssigned;
    }

    return {
      number: trackNumber,
      label: "Melodia Nr. " + trackNumber,
      filename,
      url: urlBuilder(filename),
    };
  });
}

module.exports = {
  parseTrackMeta,
  compareFilenames,
  buildTracksFromFilenames,
};
